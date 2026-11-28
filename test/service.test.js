import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cloudBaseUrl } from '../src/luxpower/service.js';
import { normalizeConfig } from '../src/config.js';
import { SERIAL, createFakeCloud, createService } from './helpers.js';

const LOCAL = { dongle_host: '192.168.1.50', dongle_serial: 'ba12345678', inverter_serial: SERIAL };

function fakeDongle({ failing = false } = {}) {
  const holding = [];
  holding[21] = 0;
  return {
    failing,
    holding,
    async readAll() {
      if (this.failing) throw new Error('dongle timeout');
      const input = new Array(80).fill(0);
      input[5] = 42;
      input[12] = 2300;
      return { input, holding };
    },
    async writeHoldingBit(register, bit, enabled) {
      if (this.failing) throw new Error('dongle timeout');
      holding[register] = enabled
        ? holding[register] | (1 << bit)
        : holding[register] & ~(1 << bit);
    },
    async writeHolding(register, value) {
      holding[register] = value;
    },
  };
}

test('the cloud server follows the region, or the custom URL', () => {
  assert.equal(cloudBaseUrl(normalizeConfig({ cloud_server: 'us' })), 'https://us.luxpowertek.com');
  assert.equal(
    cloudBaseUrl(normalizeConfig({ cloud_server: 'custom', cloud_custom_url: 'https://x.test' })),
    'https://x.test',
  );
});

test('the inventory merges the cloud account and the local inverter', async () => {
  const { service } = createService({ ...LOCAL, inverter_serial: '9999999999' });
  const inventory = await service.refreshInventory();
  assert.deepEqual(
    inventory.map((i) => i.serial),
    [SERIAL, '9999999999'],
  );
  assert.equal(inventory[0].name, 'Garage');
});

test('local only: the inventory is the configured inverter', async () => {
  const { service } = createService({ username: '', password: '', ...LOCAL }, { cloud: null });
  assert.equal(service.hasCloud, false);
  assert.deepEqual(
    (await service.refreshInventory()).map((i) => i.serial),
    [SERIAL],
  );
});

test('local is preferred, and the cloud takes over (degraded) when it fails', async () => {
  const dongle = fakeDongle();
  const { service } = createService(LOCAL, { dongleFactory: () => dongle });
  const local = await service.read(SERIAL);
  assert.equal(local.batterySoc, 42);
  assert.deepEqual(service.transport(SERIAL), { transport: 'local' });

  dongle.failing = true;
  const cloud = await service.read(SERIAL);
  assert.equal(cloud.batterySoc, 55);
  const entry = service.transport(SERIAL);
  assert.equal(entry.transport, 'cloud');
  assert.equal(entry.degraded, true);
  assert.ok(entry.message.en.length <= 200);
});

test('with the preference off, the cloud is used first', async () => {
  const { service } = createService(
    { ...LOCAL, GLADYS_PREFER_LOCAL: false },
    { dongleFactory: () => fakeDongle() },
  );
  await service.read(SERIAL);
  assert.deepEqual(service.transport(SERIAL), { transport: 'cloud' });
});

test('every channel down: unreachable', async () => {
  const cloud = createFakeCloud({ failing: true });
  const { service } = createService(LOCAL, {
    cloud,
    dongleFactory: () => fakeDongle({ failing: true }),
  });
  await assert.rejects(service.read(SERIAL));
  assert.deepEqual(service.transport(SERIAL), { transport: 'unreachable' });
});

test('setMode switches off before switching on', async () => {
  const { service, cloud } = createService();
  await service.setMode(SERIAL, 'forced_charge');
  assert.deepEqual(cloud.calls, [
    ['setFunction', 'FUNC_FORCED_DISCHG_EN', false],
    ['setFunction', 'FUNC_FORCED_CHG_EN', true],
  ]);
  await assert.rejects(service.setMode(SERIAL, 'turbo'), /Unknown operating mode/);
});

test('local switches and settings write the holding registers', async () => {
  const dongle = fakeDongle();
  const { service } = createService(LOCAL, { dongleFactory: () => dongle });
  await service.setMode(SERIAL, 'ac_charge');
  assert.equal(dongle.holding[21], 1 << 7);
  await service.setSetting(SERIAL, 'AC_CHARGE_SOC_LIMIT', 80);
  assert.equal(dongle.holding[67], 80);
  await assert.rejects(service.setSetting(SERIAL, 'DISCHARGE_CUTOFF_SOC', 95), /between/);
});
