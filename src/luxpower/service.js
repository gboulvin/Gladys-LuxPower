// -----------------------------------------------------------------------------
// LuxPower service: one entry point over the two transports.
//
// - Inventory: the inverters of the cloud account, plus the inverter reached
//   through the local datalogger when one is configured (merged by serial).
// - Reads and commands go through the PREFERRED channel (the reserved
//   GLADYS_PREFER_LOCAL key, when the inverter is reachable both ways) and
//   fall back to the other one. A fallback is reported as a DEGRADED transport,
//   so the badge in Gladys says why the nominal channel is not used.
// -----------------------------------------------------------------------------

import { DEVICE_TRANSPORTS, createLogger } from '@gladysassistant/integration-sdk';
import { CLOUD_SERVERS, LuxPowerCloudClient } from './cloud.js';
import { DongleClient } from './dongle.js';
import {
  CLOUD_FUNCTIONS,
  FUNCTION_BITS,
  SETTINGS,
  snapshotFromCloud,
  snapshotFromRegisters,
} from './model.js';

const logger = createLogger({ name: 'luxpower' });

// Battery operating modes, as exposed to the scenes and the widget: each one
// is a combination of the three function switches.
export const OPERATING_MODES = {
  self_consumption: { AC_CHARGE: false, FORCED_CHARGE: false, FORCED_DISCHARGE: false },
  ac_charge: { AC_CHARGE: true, FORCED_CHARGE: false, FORCED_DISCHARGE: false },
  forced_charge: { FORCED_CHARGE: true, FORCED_DISCHARGE: false },
  forced_discharge: { AC_CHARGE: false, FORCED_CHARGE: false, FORCED_DISCHARGE: true },
};

export function cloudBaseUrl(config) {
  if (config.cloud_server === 'custom') {
    return config.cloud_custom_url;
  }
  return CLOUD_SERVERS[config.cloud_server] ?? CLOUD_SERVERS.eu;
}

export class LuxPowerService {
  /**
   * @param {object} config normalized config (src/config.js)
   * @param {object} [deps] injected in the tests
   * @param {object} [deps.cloud] a LuxPowerCloudClient-like object
   * @param {(serial: string) => object} [deps.dongleFactory] DongleClient-like factory
   */
  constructor(config, { cloud, dongleFactory } = {}) {
    this.config = config;
    this.cloud =
      cloud ??
      (config.username && config.password
        ? new LuxPowerCloudClient({
            baseUrl: cloudBaseUrl(config),
            username: config.username,
            password: config.password,
          })
        : null);
    this.dongleFactory =
      dongleFactory ??
      ((serial) =>
        new DongleClient({
          host: config.dongle_host,
          port: config.dongle_port,
          dongleSerial: config.dongle_serial,
          inverterSerial: serial,
        }));
    this.dongle = null;
    this.inventory = [];
    this.transports = new Map();
    this.lastSnapshots = new Map();
  }

  get hasCloud() {
    return Boolean(this.cloud);
  }

  get hasLocal() {
    return Boolean(
      this.config.dongle_host && this.config.dongle_serial && this.config.inverter_serial,
    );
  }

  isLocal(serial) {
    return this.hasLocal && serial === this.config.inverter_serial;
  }

  localClient() {
    if (!this.dongle) {
      this.dongle = this.dongleFactory(this.config.inverter_serial);
    }
    return this.dongle;
  }

  /** Refresh the list of inverters: `[{ serial, name, model }]`. */
  async refreshInventory() {
    const bySerial = new Map();
    let cloudError = null;
    if (this.hasCloud) {
      try {
        for (const row of await this.cloud.listInverters()) {
          if (!row.serialNum) continue;
          bySerial.set(row.serialNum, {
            serial: row.serialNum,
            name: row.alias || row.serialNum,
            model: row.deviceTypeText || row.modelText || null,
            plant: row.plantName || null,
          });
        }
      } catch (err) {
        cloudError = err;
        logger.warn(`Cloud inventory failed: ${err.message}`);
      }
    }
    if (this.hasLocal && !bySerial.has(this.config.inverter_serial)) {
      bySerial.set(this.config.inverter_serial, {
        serial: this.config.inverter_serial,
        name: this.config.inverter_serial,
        model: null,
        plant: null,
      });
    }
    if (bySerial.size === 0 && cloudError) {
      throw cloudError;
    }
    this.inventory = [...bySerial.values()];
    return this.inventory;
  }

  /** Channels to try for an inverter, preferred first. */
  channels(serial) {
    const local = this.isLocal(serial);
    const cloud = this.hasCloud;
    if (local && cloud) {
      return this.config.GLADYS_PREFER_LOCAL
        ? [DEVICE_TRANSPORTS.LOCAL, DEVICE_TRANSPORTS.CLOUD]
        : [DEVICE_TRANSPORTS.CLOUD, DEVICE_TRANSPORTS.LOCAL];
    }
    if (local) return [DEVICE_TRANSPORTS.LOCAL];
    if (cloud) return [DEVICE_TRANSPORTS.CLOUD];
    return [];
  }

  /**
   * Run `operations[channel]()` on the preferred channel, falling back to the
   * other one, and record the effective transport of the inverter.
   */
  async withChannel(serial, operations) {
    const channels = this.channels(serial);
    if (channels.length === 0) {
      throw new Error('No LuxPower connection configured');
    }
    const errors = [];
    for (const channel of channels) {
      try {
        const result = await operations[channel]();
        const fallback = errors.length > 0;
        this.transports.set(
          serial,
          fallback
            ? {
                transport: channel,
                degraded: true,
                message: {
                  en: `${channels[0]} connection failed, using ${channel}.`,
                  fr: `Connexion ${channels[0] === 'local' ? 'locale' : 'cloud'} en échec, bascule en ${channel === 'local' ? 'local' : 'cloud'}.`,
                  de: `${channels[0] === 'local' ? 'Lokale' : 'Cloud'}-Verbindung fehlgeschlagen, ${channel === 'local' ? 'lokal' : 'Cloud'} wird verwendet.`,
                  es: `Conexión ${channels[0] === 'local' ? 'local' : 'cloud'} fallida, se usa ${channel === 'local' ? 'local' : 'cloud'}.`,
                },
              }
            : { transport: channel },
        );
        return result;
      } catch (err) {
        logger.warn(`[${serial}] ${channel} failed: ${err.message}`);
        errors.push(err);
      }
    }
    this.transports.set(serial, { transport: DEVICE_TRANSPORTS.UNREACHABLE });
    throw errors[errors.length - 1];
  }

  /** Effective transport entry of an inverter (for publishTransports). */
  transport(serial) {
    return this.transports.get(serial) ?? { transport: this.channels(serial)[0] ?? 'unreachable' };
  }

  /** Read a full snapshot (see model.js). */
  async read(serial) {
    const snapshot = await this.withChannel(serial, {
      [DEVICE_TRANSPORTS.LOCAL]: async () =>
        snapshotFromRegisters(serial, await this.localClient().readAll()),
      [DEVICE_TRANSPORTS.CLOUD]: async () => {
        const runtime = await this.cloud.getRuntime(serial);
        const [energy, params] = await Promise.all([
          this.cloud.getEnergy(serial).catch(() => ({})),
          this.cloud.readParameters(serial).catch(() => ({})),
        ]);
        return snapshotFromCloud({ serialNum: serial, ...runtime }, energy, params);
      },
    });
    this.lastSnapshots.set(serial, snapshot);
    return snapshot;
  }

  lastSnapshot(serial) {
    return this.lastSnapshots.get(serial) ?? null;
  }

  /** Toggle one of the function switches (AC_CHARGE, FORCED_CHARGE, FORCED_DISCHARGE). */
  async setSwitch(serial, key, enabled) {
    if (FUNCTION_BITS[key] === undefined) {
      throw new Error(`Unknown switch ${key}`);
    }
    await this.withChannel(serial, {
      [DEVICE_TRANSPORTS.LOCAL]: () =>
        this.localClient().writeHoldingBit(21, FUNCTION_BITS[key], enabled),
      [DEVICE_TRANSPORTS.CLOUD]: () =>
        this.cloud.setFunction(serial, CLOUD_FUNCTIONS[key], enabled),
    });
    logger.info(`[${serial}] ${key} -> ${enabled ? 'on' : 'off'}`);
  }

  /** Write one of the SETTINGS (percentages, SOC limits). */
  async setSetting(serial, key, value) {
    const setting = SETTINGS[key];
    if (!setting) {
      throw new Error(`Unknown setting ${key}`);
    }
    const number = Math.round(Number(value));
    if (!Number.isFinite(number) || number < setting.min || number > setting.max) {
      throw new Error(`${key} must be between ${setting.min} and ${setting.max}`);
    }
    await this.withChannel(serial, {
      [DEVICE_TRANSPORTS.LOCAL]: () => this.localClient().writeHolding(setting.register, number),
      [DEVICE_TRANSPORTS.CLOUD]: () => this.cloud.writeParameter(serial, setting.cloud, number),
    });
    logger.info(`[${serial}] ${key} -> ${number}`);
    return number;
  }

  /** Apply one of the OPERATING_MODES. */
  async setMode(serial, mode) {
    const switches = OPERATING_MODES[mode];
    if (!switches) {
      throw new Error(`Unknown operating mode ${mode}`);
    }
    // Switch off before switching on: forced charge and forced discharge
    // must never be enabled together, even for a moment.
    const entries = Object.entries(switches).sort(([, a], [, b]) => Number(a) - Number(b));
    for (const [key, enabled] of entries) {
      await this.setSwitch(serial, key, enabled);
    }
  }
}
