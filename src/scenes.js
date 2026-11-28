// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`, Gladys 5.1+).
//
// Each handler receives the RESOLVED `fields` (a `"source": "devices"` field is
// the chosen inverter's external_id) and returns the declared `outputs`.
// Throwing fails THIS action only: the scene logs it and continues.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { refreshInverter, serialOf } from './devices/index.js';
import { OPERATING_MODES } from './luxpower/service.js';

const logger = createLogger({ name: 'scenes' });

// Scene action field key -> service setting.
const LIMIT_FIELDS = {
  ac_charge_soc_limit: 'AC_CHARGE_SOC_LIMIT',
  discharge_cutoff_soc: 'DISCHARGE_CUTOFF_SOC',
  charge_power_percent: 'CHARGE_POWER_PERCENT',
  discharge_power_percent: 'DISCHARGE_POWER_PERCENT',
};

const isSet = (value) => value !== undefined && value !== null && value !== '';

export const SCENE_ACTIONS = {
  async set_operating_mode(gladys, { fields, config, service }) {
    const serial = serialOf(gladys, service, fields.device);
    const mode = fields.mode;
    if (!OPERATING_MODES[mode]) {
      throw new Error(`Unknown operating mode ${mode}`);
    }
    logger.info(`Scene action set_operating_mode <- ${serial} ${mode}`);
    await service.setMode(serial, mode);
    const snapshot = await refreshInverter(gladys, service, serial, config).catch(() => null);
    return { applied: snapshot ? snapshot.mode === mode : true, mode: snapshot?.mode ?? mode };
  },

  async set_battery_limits(gladys, { fields, service }) {
    const serial = serialOf(gladys, service, fields.device);
    const written = Object.entries(LIMIT_FIELDS).filter(([field]) => isSet(fields[field]));
    if (written.length === 0) {
      return { applied: false };
    }
    for (const [field, setting] of written) {
      await service.setSetting(serial, setting, fields[field]);
    }
    logger.info(`Scene action set_battery_limits <- ${serial} (${written.length} value(s))`);
    return { applied: true };
  },

  async read_inverter(gladys, { fields, config, service }) {
    const serial = serialOf(gladys, service, fields.device);
    const s = await refreshInverter(gladys, service, serial, config);
    return {
      battery_level: s.batterySoc ?? 0,
      pv_power: s.pvPower ?? 0,
      consumption_power: s.consumptionPower ?? 0,
      grid_import_power: s.gridImportPower ?? 0,
      grid_export_power: s.gridExportPower ?? 0,
      battery_power: s.batteryPower ?? 0,
      grid_connected: s.gridConnected !== false,
      mode: s.mode,
    };
  },
};
