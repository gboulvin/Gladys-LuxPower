// Shared fakes: a LuxPower cloud account and a service built on it. No test
// touches the network (the dongle tests use a TCP server on 127.0.0.1).

import { LuxPowerService } from '../src/luxpower/service.js';
import { normalizeConfig } from '../src/config.js';

export const SERIAL = '1234567890';

export function cloudRuntime(overrides = {}) {
  return {
    success: true,
    serialNum: SERIAL,
    lost: false,
    statusText: 'normal',
    ppv: 3200,
    ppv1: 1600,
    ppv2: 1600,
    soc: 55,
    vBat: 530,
    pCharge: 1200,
    pDisCharge: 0,
    vacr: 2312,
    pToUser: 0,
    pToGrid: 400,
    pinv: 1800,
    peps: 0,
    consumptionPower: 1600,
    tinner: 38,
    tBat: 24,
    ...overrides,
  };
}

/** A fake cloud client recording every command. */
export function createFakeCloud({ runtime = cloudRuntime(), failing = false } = {}) {
  const params = {
    FUNC_AC_CHARGE: false,
    FUNC_FORCED_CHG_EN: false,
    FUNC_FORCED_DISCHG_EN: false,
    HOLD_AC_CHARGE_SOC_LIMIT: '90',
    HOLD_DISCHG_CUT_OFF_SOC_EOD: '10',
  };
  const fake = {
    calls: [],
    runtime,
    params,
    failing,
    async listInverters() {
      if (fake.failing) throw new Error('cloud down');
      return [{ serialNum: SERIAL, alias: 'Garage', deviceTypeText: 'SNA 6K' }];
    },
    async getRuntime() {
      if (fake.failing) throw new Error('cloud down');
      return fake.runtime;
    },
    async getEnergy() {
      return { success: true, todayYielding: 123, totalYielding: 45678, totalImport: 1000 };
    },
    async readParameters() {
      return { success: true, ...fake.params };
    },
    async setFunction(serial, name, enable) {
      if (fake.failing) throw new Error('cloud down');
      fake.calls.push(['setFunction', name, enable]);
      fake.params[name] = enable;
      return { success: true };
    },
    async writeParameter(serial, name, value) {
      if (fake.failing) throw new Error('cloud down');
      fake.calls.push(['writeParameter', name, value]);
      fake.params[name] = String(value);
      return { success: true };
    },
  };
  return fake;
}

export function createService(rawConfig = {}, deps = {}) {
  const config = normalizeConfig({ username: 'me', password: 'secret', ...rawConfig });
  const cloud = 'cloud' in deps ? deps.cloud : createFakeCloud();
  const service = new LuxPowerService(config, { cloud, ...deps });
  return { config, cloud, service };
}
