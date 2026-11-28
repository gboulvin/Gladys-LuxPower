// -----------------------------------------------------------------------------
// One snapshot format for both transports.
//
// The cloud (LuxPower web portal) and the local datalogger describe the same
// inverter in two vocabularies: JSON fields in tenths for the cloud, raw input
// and holding registers locally. Both are normalized here into a SNAPSHOT, the
// only shape the device, scene and widget code ever reads:
//
//   powers in W, energies in kWh, voltages in V, temperatures in °C, SOC in %,
//   switches as booleans, `null` when the source does not report a value.
// -----------------------------------------------------------------------------

// Bits of holding register 21 (function enable).
export const FUNCTION_BITS = {
  AC_CHARGE: 7,
  FORCED_DISCHARGE: 10,
  FORCED_CHARGE: 11,
};

// The same switches, as the cloud names them (remoteSet/functionControl).
export const CLOUD_FUNCTIONS = {
  AC_CHARGE: 'FUNC_AC_CHARGE',
  FORCED_CHARGE: 'FUNC_FORCED_CHG_EN',
  FORCED_DISCHARGE: 'FUNC_FORCED_DISCHG_EN',
};

// Writable settings: holding register (local) and cloud parameter name.
export const SETTINGS = {
  CHARGE_POWER_PERCENT: { register: 64, cloud: 'HOLD_CHG_POWER_PERCENT_CMD', min: 0, max: 100 },
  DISCHARGE_POWER_PERCENT: {
    register: 65,
    cloud: 'HOLD_DISCHG_POWER_PERCENT_CMD',
    min: 0,
    max: 100,
  },
  AC_CHARGE_SOC_LIMIT: { register: 67, cloud: 'HOLD_AC_CHARGE_SOC_LIMIT', min: 0, max: 100 },
  DISCHARGE_CUTOFF_SOC: { register: 105, cloud: 'HOLD_DISCHG_CUT_OFF_SOC_EOD', min: 0, max: 90 },
};

// Below this grid voltage the inverter is considered cut off from the grid.
export const GRID_PRESENT_MIN_VOLTAGE = 100;

const num = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};
const tenth = (value) => {
  const n = num(value);
  return n === null ? null : Math.round(n) / 10;
};
const round1 = (value) => (value === null ? null : Math.round(value * 10) / 10);
const bool = (value) => {
  if (value === true || value === 'true' || value === 1 || value === '1') return true;
  if (value === false || value === 'false' || value === 0 || value === '0') return false;
  return null;
};
const sum = (...values) => {
  const present = values.map(num).filter((v) => v !== null);
  return present.length ? present.reduce((a, b) => a + b, 0) : null;
};
const nonNegative = (value) => (value === null ? null : Math.max(0, value));

/** Derive the computed fields shared by both sources. */
function finalize(snapshot) {
  const gridConnected =
    snapshot.gridVoltage === null ? null : snapshot.gridVoltage >= GRID_PRESENT_MIN_VOLTAGE;
  let mode = 'self_consumption';
  if (snapshot.forcedDischargeEnabled) mode = 'forced_discharge';
  else if (snapshot.forcedChargeEnabled) mode = 'forced_charge';
  else if (snapshot.acChargeEnabled) mode = 'ac_charge';
  const batteryPower =
    snapshot.chargePower === null && snapshot.dischargePower === null
      ? null
      : (snapshot.chargePower ?? 0) - (snapshot.dischargePower ?? 0);
  return { ...snapshot, gridConnected, mode, batteryPower };
}

/**
 * Snapshot from the cloud answers.
 * @param {object} runtime /WManage/api/inverter/getInverterRuntime
 * @param {object} [energy] /WManage/api/inverter/getInverterEnergyInfo
 * @param {object} [params] /WManage/web/maintain/remoteRead/read (registers 0-127)
 */
export function snapshotFromCloud(runtime, energy = {}, params = {}) {
  const pvPower = num(runtime.ppv) ?? sum(runtime.ppv1, runtime.ppv2, runtime.ppv3);
  return finalize({
    serial: runtime.serialNum,
    online: runtime.lost !== true,
    status: runtime.statusText ?? null,
    pvPower: nonNegative(pvPower),
    batterySoc: num(runtime.soc),
    batteryVoltage: tenth(runtime.vBat),
    chargePower: nonNegative(num(runtime.pCharge)),
    dischargePower: nonNegative(num(runtime.pDisCharge)),
    gridVoltage: tenth(runtime.vacr),
    gridImportPower: nonNegative(num(runtime.pToUser)),
    gridExportPower: nonNegative(num(runtime.pToGrid)),
    inverterPower: nonNegative(num(runtime.pinv)),
    epsPower: nonNegative(num(runtime.peps)),
    consumptionPower: nonNegative(num(runtime.consumptionPower)),
    inverterTemperature: num(runtime.tinner),
    batteryTemperature: num(runtime.tBat),
    pvToday: tenth(energy.todayYielding),
    chargeToday: tenth(energy.todayCharging),
    dischargeToday: tenth(energy.todayDischarging),
    importToday: tenth(energy.todayImport),
    exportToday: tenth(energy.todayExport),
    pvTotal: tenth(energy.totalYielding),
    chargeTotal: tenth(energy.totalCharging),
    dischargeTotal: tenth(energy.totalDischarging),
    importTotal: tenth(energy.totalImport),
    exportTotal: tenth(energy.totalExport),
    acChargeEnabled: bool(params[CLOUD_FUNCTIONS.AC_CHARGE]),
    forcedChargeEnabled: bool(params[CLOUD_FUNCTIONS.FORCED_CHARGE]),
    forcedDischargeEnabled: bool(params[CLOUD_FUNCTIONS.FORCED_DISCHARGE]),
    chargePowerPercent: num(params[SETTINGS.CHARGE_POWER_PERCENT.cloud]),
    dischargePowerPercent: num(params[SETTINGS.DISCHARGE_POWER_PERCENT.cloud]),
    acChargeSocLimit: num(params[SETTINGS.AC_CHARGE_SOC_LIMIT.cloud]),
    dischargeCutoffSoc: num(params[SETTINGS.DISCHARGE_CUTOFF_SOC.cloud]),
  });
}

const u32 = (regs, address) => {
  const low = regs[address];
  const high = regs[address + 1];
  if (low === undefined || high === undefined) return null;
  return high * 0x10000 + low;
};
const s16 = (value) => (value === undefined ? null : value > 0x7fff ? value - 0x10000 : value);
const reg = (regs, address) => (regs[address] === undefined ? null : regs[address]);
const bitOf = (value, bit) => (value === null ? null : Boolean(value & (1 << bit)));

/**
 * Snapshot from the local registers (see DongleClient.readAll).
 * @param {string} serial inverter serial
 * @param {{ input: number[], holding: number[] }} registers
 */
export function snapshotFromRegisters(serial, { input, holding }) {
  const pinv = reg(input, 16);
  const prec = reg(input, 17);
  const toGrid = reg(input, 26);
  const toUser = reg(input, 27);
  const consumption =
    pinv === null || toUser === null
      ? null
      : Math.max(0, pinv + toUser - (prec ?? 0) - (toGrid ?? 0));
  const functions = reg(holding, 21);
  const scaledU32 = (...addresses) => {
    const values = addresses.map((a) => u32(input, a));
    return values.some((v) => v === null) ? null : round1(values.reduce((a, b) => a + b, 0) / 10);
  };
  return finalize({
    serial,
    online: true,
    status: null,
    pvPower: sum(reg(input, 7), reg(input, 8), reg(input, 9)),
    batterySoc: input[5] === undefined ? null : input[5] & 0xff,
    batteryVoltage: tenth(reg(input, 4)),
    chargePower: reg(input, 10),
    dischargePower: reg(input, 11),
    gridVoltage: tenth(reg(input, 12)),
    gridImportPower: toUser,
    gridExportPower: toGrid,
    inverterPower: pinv,
    epsPower: reg(input, 24),
    consumptionPower: consumption,
    inverterTemperature: s16(input[64]),
    batteryTemperature: s16(input[67]),
    pvToday: tenth(sum(reg(input, 28), reg(input, 29), reg(input, 30))),
    chargeToday: tenth(reg(input, 33)),
    dischargeToday: tenth(reg(input, 34)),
    importToday: tenth(reg(input, 37)),
    exportToday: tenth(reg(input, 36)),
    pvTotal: scaledU32(40, 42, 44),
    chargeTotal: scaledU32(50),
    dischargeTotal: scaledU32(52),
    importTotal: scaledU32(58),
    exportTotal: scaledU32(56),
    acChargeEnabled: bitOf(functions, FUNCTION_BITS.AC_CHARGE),
    forcedChargeEnabled: bitOf(functions, FUNCTION_BITS.FORCED_CHARGE),
    forcedDischargeEnabled: bitOf(functions, FUNCTION_BITS.FORCED_DISCHARGE),
    chargePowerPercent: reg(holding, SETTINGS.CHARGE_POWER_PERCENT.register),
    dischargePowerPercent: reg(holding, SETTINGS.DISCHARGE_POWER_PERCENT.register),
    acChargeSocLimit: reg(holding, SETTINGS.AC_CHARGE_SOC_LIMIT.register),
    dischargeCutoffSoc: reg(holding, SETTINGS.DISCHARGE_CUTOFF_SOC.register),
  });
}
