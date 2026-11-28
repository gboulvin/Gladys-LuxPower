// -----------------------------------------------------------------------------
// Device registry: the inverters found by the LuxPower service, their polling,
// their commands and the scene events they fire.
//
// Unlike the template's fixed demo devices, the device list is DYNAMIC: it is
// the inventory of the configured cloud account and/or local datalogger
// (service.refreshInventory()), one Gladys device per inverter serial.
// -----------------------------------------------------------------------------

import { DEVICE_POLL_FREQUENCIES, createLogger } from '@gladysassistant/integration-sdk';
import {
  buildDevice,
  deviceIds,
  featureFromExternalId,
  serialFromExternalId,
  statesFromSnapshot,
} from './inverter.js';
import { SCENE_TRIGGER_KEYS, detectEvents } from './events.js';

export { SCENE_TRIGGER_KEYS };

const logger = createLogger({ name: 'devices' });

// An unchanged value is re-sent every 30 minutes, so it stays recently dated.
const STATE_HEARTBEAT_MS = 30 * 60 * 1000;

// Gladys' poll ticks drift by a few milliseconds: a read due within the next
// half-minute runs now, so a 300 s interval does not slip to 360 s.
const POLL_TOLERANCE_MS = DEVICE_POLL_FREQUENCIES.EVERY_MINUTES / 2;

/** Discovery payload: one device per inverter of the inventory. */
export function buildDiscoveredDevices(gladys, service) {
  return service.inventory.map((inverter) => buildDevice(gladys, inverter));
}

/** `publishTransports` payload: the effective channel of every inverter. */
export function buildTransportEntries(gladys, service) {
  return service.inventory.map((inverter) => ({
    external_id: deviceIds(gladys, inverter.serial).device,
    ...service.transport(inverter.serial),
  }));
}

/**
 * Read one inverter, publish its states and fire the scene events of the
 * transitions since the previous read.
 * @returns {Promise<object>} the snapshot
 */
export async function refreshInverter(gladys, service, serial, config) {
  const previous = service.lastSnapshot(serial);
  const snapshot = await service.read(serial);
  const states = statesFromSnapshot(gladys, snapshot);
  if (states.length > 0) {
    await gladys.publishChangedStates(states, { heartbeat: STATE_HEARTBEAT_MS });
  }
  const device = deviceIds(gladys, serial).device;
  for (const event of detectEvents(previous, snapshot, config)) {
    logger.info(`[${serial}] scene event ${event.key}`);
    await gladys.publishSceneEvent(event.key, { device, serial, ...event.data });
  }
  return snapshot;
}

/**
 * Create the `onPoll` dispatcher: read the inverter at the refresh interval
 * of the config (`poll_frequency`, seconds) by skipping the polls in between.
 * Resolves `true` when the inverter was read.
 */
export function createPoller() {
  const lastReads = new Map();
  return async function pollDevice(gladys, service, device, config) {
    const serial = serialFromExternalId(gladys, device.external_id);
    if (!serial) return false;
    const now = Date.now();
    const lastRead = lastReads.get(serial);
    if (
      lastRead !== undefined &&
      now - lastRead < config.poll_frequency * 1000 - POLL_TOLERANCE_MS
    ) {
      return false;
    }
    await refreshInverter(gladys, service, serial, config);
    lastReads.set(serial, now);
    return true;
  };
}

/** Run a user command on a controllable feature (the three switches). */
export async function setFeatureValue(gladys, service, { device, feature, value }) {
  const serial = serialFromExternalId(gladys, device.external_id);
  const definition = serial && featureFromExternalId(gladys, serial, feature.external_id);
  if (!definition?.switchKey) {
    throw new Error(`Feature ${feature.external_id} is not controllable`);
  }
  const enabled = Number(value) === 1;
  await service.setSwitch(serial, definition.switchKey, enabled);
  // has_feedback: publish what the inverter now reports, not what was asked.
  try {
    const snapshot = await service.read(serial);
    const confirmed = snapshot[definition.field];
    await gladys.publishState(
      feature.external_id,
      confirmed === null ? (enabled ? 1 : 0) : confirmed ? 1 : 0,
    );
  } catch (err) {
    logger.warn(`[${serial}] could not confirm ${definition.key}: ${err.message}`);
    await gladys.publishState(feature.external_id, enabled ? 1 : 0);
  }
}

/** Serial of the inverter behind a `"source": "devices"` field value. */
export function serialOf(gladys, service, externalId) {
  const serial = serialFromExternalId(gladys, externalId);
  if (serial) return serial;
  // No device chosen: fall back to the only inverter, when there is one.
  if (!externalId && service.inventory.length === 1) {
    return service.inventory[0].serial;
  }
  throw new Error('Choose a LuxPower inverter');
}
