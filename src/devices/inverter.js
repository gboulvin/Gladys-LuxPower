// -----------------------------------------------------------------------------
// Device type: LUXPOWER HYBRID INVERTER
//
// One Gladys device per inverter (SNA, LXP-LB, LXP-12K, LXP-3600 ACS...),
// identified by its serial number. It groups:
//   - the solar production (PV power, daily production, production index);
//   - the battery (state of charge, charge/discharge power and indexes,
//     voltage, temperature);
//   - the grid exchange (import/export power and indexes, voltage, presence);
//   - the home side (inverter output, backup/EPS output, house consumption);
//   - three controllable switches: AC charge, forced charge, forced discharge.
//
// Every feature is fed from a SNAPSHOT (src/luxpower/model.js), whatever the
// transport that produced it.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as C,
  DEVICE_FEATURE_TYPES as T,
  DEVICE_FEATURE_UNITS as U,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';

export const DEVICE_TYPE = 'inverter';

const MAX_POWER_W = 30000;
const MAX_INDEX_KWH = 10_000_000;

// Feature key (forever: part of the external_id) -> snapshot field + Gladys
// description. `switchKey` marks a controllable switch (see service.setSwitch).
export const FEATURES = [
  {
    key: 'pv-power',
    field: 'pvPower',
    name: 'Solar production',
    category: C.ENERGY_PRODUCTION_SENSOR,
    type: T.ENERGY_PRODUCTION_SENSOR.POWER,
    unit: U.WATT,
    max: MAX_POWER_W,
  },
  {
    key: 'pv-today',
    field: 'pvToday',
    name: 'Solar production today',
    category: C.ENERGY_PRODUCTION_SENSOR,
    type: T.ENERGY_PRODUCTION_SENSOR.DAILY_PRODUCTION,
    unit: U.KILOWATT_HOUR,
    max: 1000,
  },
  {
    key: 'pv-total',
    field: 'pvTotal',
    name: 'Solar production index',
    category: C.ENERGY_PRODUCTION_SENSOR,
    type: T.ENERGY_PRODUCTION_SENSOR.INDEX,
    unit: U.KILOWATT_HOUR,
    max: MAX_INDEX_KWH,
  },
  {
    key: 'battery-soc',
    field: 'batterySoc',
    name: 'Battery level',
    category: C.BATTERY_STORAGE,
    type: T.BATTERY_STORAGE.BATTERY_LEVEL,
    unit: U.PERCENT,
    max: 100,
  },
  {
    key: 'battery-charge-power',
    field: 'chargePower',
    name: 'Battery charge power',
    category: C.BATTERY_STORAGE,
    type: T.BATTERY_STORAGE.CHARGE_POWER,
    unit: U.WATT,
    max: MAX_POWER_W,
  },
  {
    key: 'battery-discharge-power',
    field: 'dischargePower',
    name: 'Battery discharge power',
    category: C.BATTERY_STORAGE,
    type: T.BATTERY_STORAGE.DISCHARGE_POWER,
    unit: U.WATT,
    max: MAX_POWER_W,
  },
  {
    key: 'battery-charge-total',
    field: 'chargeTotal',
    name: 'Battery charged energy',
    category: C.BATTERY_STORAGE,
    type: T.BATTERY_STORAGE.CHARGE_INDEX,
    unit: U.KILOWATT_HOUR,
    max: MAX_INDEX_KWH,
  },
  {
    key: 'battery-discharge-total',
    field: 'dischargeTotal',
    name: 'Battery discharged energy',
    category: C.BATTERY_STORAGE,
    type: T.BATTERY_STORAGE.DISCHARGE_INDEX,
    unit: U.KILOWATT_HOUR,
    max: MAX_INDEX_KWH,
  },
  {
    key: 'battery-voltage',
    field: 'batteryVoltage',
    name: 'Battery voltage',
    category: C.ENERGY_SENSOR,
    type: T.ENERGY_SENSOR.VOLTAGE,
    unit: U.VOLT,
    max: 1000,
  },
  {
    key: 'battery-temperature',
    field: 'batteryTemperature',
    name: 'Battery temperature',
    category: C.DEVICE_TEMPERATURE_SENSOR,
    type: T.SENSOR.DECIMAL,
    unit: U.CELSIUS,
    min: -40,
    max: 100,
  },
  {
    key: 'inverter-temperature',
    field: 'inverterTemperature',
    name: 'Inverter temperature',
    category: C.DEVICE_TEMPERATURE_SENSOR,
    type: T.SENSOR.DECIMAL,
    unit: U.CELSIUS,
    min: -40,
    max: 150,
  },
  {
    key: 'grid-import-power',
    field: 'gridImportPower',
    name: 'Grid import power',
    category: C.GRID_SENSOR,
    type: T.GRID_SENSOR.INPUT_POWER,
    unit: U.WATT,
    max: MAX_POWER_W,
  },
  {
    key: 'grid-export-power',
    field: 'gridExportPower',
    name: 'Grid export power',
    category: C.GRID_SENSOR,
    type: T.GRID_SENSOR.OUTPUT_POWER,
    unit: U.WATT,
    max: MAX_POWER_W,
  },
  {
    key: 'grid-import-total',
    field: 'importTotal',
    name: 'Grid import index',
    category: C.GRID_SENSOR,
    type: T.GRID_SENSOR.INPUT_INDEX,
    unit: U.KILOWATT_HOUR,
    max: MAX_INDEX_KWH,
  },
  {
    key: 'grid-export-total',
    field: 'exportTotal',
    name: 'Grid export index',
    category: C.GRID_SENSOR,
    type: T.GRID_SENSOR.OUTPUT_INDEX,
    unit: U.KILOWATT_HOUR,
    max: MAX_INDEX_KWH,
  },
  {
    key: 'grid-voltage',
    field: 'gridVoltage',
    name: 'Grid voltage',
    category: C.ENERGY_SENSOR,
    type: T.ENERGY_SENSOR.VOLTAGE,
    unit: U.VOLT,
    max: 500,
  },
  {
    key: 'grid-connected',
    field: 'gridConnected',
    name: 'Grid available',
    category: C.ENERGY_SENSOR,
    type: T.ENERGY_SENSOR.BINARY,
    max: 1,
  },
  {
    key: 'home-output-power',
    field: 'inverterPower',
    name: 'Inverter output power',
    category: C.HOME_OUTPUT_SENSOR,
    type: T.HOME_OUTPUT_SENSOR.POWER,
    unit: U.WATT,
    max: MAX_POWER_W,
  },
  {
    key: 'eps-power',
    field: 'epsPower',
    name: 'Backup (EPS) output power',
    category: C.HOME_OUTPUT_SENSOR,
    type: T.HOME_OUTPUT_SENSOR.OFF_GRID_POWER,
    unit: U.WATT,
    max: MAX_POWER_W,
  },
  {
    key: 'consumption-power',
    field: 'consumptionPower',
    name: 'House consumption',
    category: C.ENERGY_SENSOR,
    type: T.ENERGY_SENSOR.POWER,
    unit: U.WATT,
    max: MAX_POWER_W,
  },
  {
    key: 'ac-charge',
    field: 'acChargeEnabled',
    name: 'AC charge',
    category: C.SWITCH,
    type: T.SWITCH.BINARY,
    max: 1,
    switchKey: 'AC_CHARGE',
  },
  {
    key: 'forced-charge',
    field: 'forcedChargeEnabled',
    name: 'Forced charge',
    category: C.SWITCH,
    type: T.SWITCH.BINARY,
    max: 1,
    switchKey: 'FORCED_CHARGE',
  },
  {
    key: 'forced-discharge',
    field: 'forcedDischargeEnabled',
    name: 'Forced discharge',
    category: C.SWITCH,
    type: T.SWITCH.BINARY,
    max: 1,
    switchKey: 'FORCED_DISCHARGE',
  },
];

// Energy indexes only grow: they are the ones Gladys charts as consumption.
const INDEX_FEATURES = new Set([
  'pv-total',
  'battery-charge-total',
  'battery-discharge-total',
  'grid-import-total',
  'grid-export-total',
]);

export function deviceIds(gladys, serial) {
  return gladys.externalIds(DEVICE_TYPE, serial);
}

/** Serial of an inverter from its device external_id, or null. */
export function serialFromExternalId(gladys, externalId) {
  const prefix = deviceIds(gladys, '').device;
  if (typeof externalId !== 'string' || !externalId.startsWith(prefix)) {
    return null;
  }
  const rest = externalId.slice(prefix.length);
  return rest.includes(':') ? rest.slice(0, rest.indexOf(':')) : rest || null;
}

/** Feature definition from a feature external_id, or undefined. */
export function featureFromExternalId(gladys, serial, externalId) {
  const ids = deviceIds(gladys, serial);
  return FEATURES.find((f) => ids.feature(f.key) === externalId);
}

/** Discovery payload of one inverter (`{ serial, name, model }`). */
export function buildDevice(gladys, inverter) {
  const ids = deviceIds(gladys, inverter.serial);
  return {
    name:
      inverter.name && inverter.name !== inverter.serial
        ? `LuxPower ${inverter.name}`
        : `LuxPower inverter ${inverter.serial}`,
    external_id: ids.device,
    model: inverter.model ?? undefined,
    should_poll: true,
    poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
    params: [{ name: 'serial', value: inverter.serial }],
    features: FEATURES.map((f) => ({
      name: f.name,
      external_id: ids.feature(f.key),
      category: f.category,
      type: f.type,
      ...(f.unit ? { unit: f.unit } : {}),
      min: f.min ?? 0,
      max: f.max,
      read_only: !f.switchKey,
      has_feedback: Boolean(f.switchKey),
      keep_history: true,
    })),
  };
}

/** States to publish for a snapshot (null values are skipped). */
export function statesFromSnapshot(gladys, snapshot) {
  const ids = deviceIds(gladys, snapshot.serial);
  const states = [];
  for (const f of FEATURES) {
    const value = snapshot[f.field];
    if (value === null || value === undefined) continue;
    // A cloud index reads 0 while the portal is computing it: never publish a
    // drop to 0, Gladys would see a reset of the meter.
    if (INDEX_FEATURES.has(f.key) && value === 0) continue;
    states.push({
      device_feature_external_id: ids.feature(f.key),
      state: typeof value === 'boolean' ? (value ? 1 : 0) : value,
    });
  }
  return states;
}
