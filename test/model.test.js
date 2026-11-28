import { test } from 'node:test';
import assert from 'node:assert/strict';
import { snapshotFromCloud, snapshotFromRegisters } from '../src/luxpower/model.js';
import { cloudRuntime } from './helpers.js';

test('cloud values are scaled to W, V, kWh and booleans', () => {
  const s = snapshotFromCloud(
    cloudRuntime(),
    { todayYielding: 184, totalYielding: 12345, totalImport: 0 },
    { FUNC_AC_CHARGE: 'true', FUNC_FORCED_CHG_EN: false, HOLD_AC_CHARGE_SOC_LIMIT: '90' },
  );
  assert.equal(s.pvPower, 3200);
  assert.equal(s.batteryVoltage, 53);
  assert.equal(s.gridVoltage, 231.2);
  assert.equal(s.gridConnected, true);
  assert.equal(s.pvToday, 18.4);
  assert.equal(s.pvTotal, 1234.5);
  assert.equal(s.acChargeEnabled, true);
  assert.equal(s.forcedChargeEnabled, false);
  assert.equal(s.forcedDischargeEnabled, null);
  assert.equal(s.acChargeSocLimit, 90);
  assert.equal(s.mode, 'ac_charge');
  assert.equal(s.batteryPower, 1200);
});

test('a cloud runtime without ppv sums the strings, and an outage is detected', () => {
  const s = snapshotFromCloud(cloudRuntime({ ppv: undefined, vacr: 0 }));
  assert.equal(s.pvPower, 3200);
  assert.equal(s.gridConnected, false);
});

test('local registers are decoded', () => {
  const input = new Array(80).fill(0);
  input[4] = 528; // 52.8 V
  input[5] = (98 << 8) | 76; // SOH 98, SOC 76
  input[7] = 1000;
  input[8] = 1500;
  input[10] = 0;
  input[11] = 700;
  input[12] = 2305;
  input[16] = 2000;
  input[17] = 0;
  input[26] = 0;
  input[27] = 300;
  input[28] = 50;
  input[29] = 60;
  input[40] = 0x0010;
  input[41] = 0x0001; // 65552 -> 6555.2 kWh
  input[64] = 0xfffb; // -5 °C
  const holding = [];
  holding[21] = (1 << 10) | (1 << 7);
  holding[67] = 95;
  holding[105] = 15;
  const s = snapshotFromRegisters('1234567890', { input, holding });
  assert.equal(s.batterySoc, 76);
  assert.equal(s.batteryVoltage, 52.8);
  assert.equal(s.pvPower, 2500);
  assert.equal(s.dischargePower, 700);
  assert.equal(s.gridVoltage, 230.5);
  assert.equal(s.consumptionPower, 2300);
  assert.equal(s.pvToday, 11);
  assert.equal(s.pvTotal, 6555.2);
  assert.equal(s.inverterTemperature, -5);
  assert.equal(s.acChargeEnabled, true);
  assert.equal(s.forcedDischargeEnabled, true);
  assert.equal(s.forcedChargeEnabled, false);
  assert.equal(s.mode, 'forced_discharge');
  assert.equal(s.acChargeSocLimit, 95);
  assert.equal(s.dischargeCutoffSoc, 15);
  assert.equal(s.batteryPower, -700);
});
