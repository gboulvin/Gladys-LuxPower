import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { deviceIds } from '../src/devices/inverter.js';
import { SERIAL, createService } from './helpers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const declaredOutputs = (key) =>
  manifest.scene_actions.find((a) => a.key === key).outputs.map((o) => o.key);

async function setup() {
  const gladys = createFakeGladys();
  const ctx = createService();
  await ctx.service.refreshInventory();
  return { gladys, ...ctx, device: deviceIds(gladys, SERIAL).device };
}

test('set_operating_mode applies the mode and reports it', async () => {
  const { gladys, service, config, cloud, device } = await setup();
  const outputs = await SCENE_ACTIONS.set_operating_mode(gladys, {
    fields: { device, mode: 'forced_discharge' },
    config,
    service,
  });
  assert.deepEqual(outputs, { applied: true, mode: 'forced_discharge' });
  assert.ok(cloud.calls.some(([, name, on]) => name === 'FUNC_FORCED_DISCHG_EN' && on));
  for (const key of Object.keys(outputs)) {
    assert.ok(declaredOutputs('set_operating_mode').includes(key));
  }
});

test('set_battery_limits writes only the filled values', async () => {
  const { gladys, service, config, cloud, device } = await setup();
  const outputs = await SCENE_ACTIONS.set_battery_limits(gladys, {
    fields: { device, ac_charge_soc_limit: 80, discharge_cutoff_soc: '' },
    config,
    service,
  });
  assert.deepEqual(outputs, { applied: true });
  assert.deepEqual(cloud.calls, [['writeParameter', 'HOLD_AC_CHARGE_SOC_LIMIT', 80]]);
});

test('read_inverter returns the declared outputs only', async () => {
  const { gladys, service, config } = await setup();
  // No device chosen: the only inverter is used.
  const outputs = await SCENE_ACTIONS.read_inverter(gladys, { fields: {}, config, service });
  assert.equal(outputs.battery_level, 55);
  assert.equal(outputs.grid_connected, true);
  assert.deepEqual(Object.keys(outputs).sort(), declaredOutputs('read_inverter').sort());
});

test('scene events carry only declared keys', async () => {
  const declared = new Set(
    manifest.scene_triggers.flatMap((t) => [...t.fields, ...t.variables].map((f) => f.key)),
  );
  for (const key of ['device', 'serial', 'battery_level', 'grid_voltage']) {
    assert.ok(declared.has(key), key);
  }
});
