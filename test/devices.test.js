import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  buildDiscoveredDevices,
  buildTransportEntries,
  createPoller,
  refreshInverter,
  setFeatureValue,
} from '../src/devices/index.js';
import { FEATURES, deviceIds, serialFromExternalId } from '../src/devices/inverter.js';
import { detectEvents } from '../src/devices/events.js';
import { SERIAL, cloudRuntime, createService } from './helpers.js';

async function setup(rawConfig) {
  const gladys = createFakeGladys();
  const ctx = createService(rawConfig);
  await ctx.service.refreshInventory();
  return { gladys, ...ctx };
}

test('Gladys accepts the discovery payload', async () => {
  const { gladys, service } = await setup();
  const devices = buildDiscoveredDevices(gladys, service);
  await gladys.publishDiscoveredDevices(devices);
  assert.equal(gladys.fake.discoveredDevices.length, 1);
  assert.equal(devices[0].name, 'LuxPower Garage');
  assert.equal(devices[0].features.length, FEATURES.length);
});

test('every feature carries the columns Gladys needs to create it', async () => {
  const { gladys, service } = await setup();
  for (const device of buildDiscoveredDevices(gladys, service)) {
    for (const feature of device.features) {
      for (const column of ['name', 'min', 'max', 'read_only', 'has_feedback']) {
        assert.notEqual(feature[column], undefined, `${feature.external_id}: ${column}`);
      }
      assert.ok(feature.min <= feature.max, `${feature.external_id}: min <= max`);
    }
  }
});

test('feature keys are unique and the serial round-trips', async () => {
  const keys = FEATURES.map((f) => f.key);
  assert.equal(new Set(keys).size, keys.length);
  const gladys = createFakeGladys();
  assert.equal(serialFromExternalId(gladys, deviceIds(gladys, SERIAL).device), SERIAL);
  assert.equal(serialFromExternalId(gladys, 'ext:other:thing'), null);
});

test('a poll publishes the states Gladys accepts, at the configured pace', async () => {
  const { gladys, service, config } = await setup();
  const [device] = buildDiscoveredDevices(gladys, service);
  const poll = createPoller();
  assert.equal(await poll(gladys, service, device, config), true);
  assert.equal(await poll(gladys, service, device, config), false);
  const ids = deviceIds(gladys, SERIAL);
  assert.equal(gladys.fake.lastState(ids.feature('battery-soc')), 55);
  assert.equal(gladys.fake.lastState(ids.feature('pv-power')), 3200);
  assert.equal(gladys.fake.lastState(ids.feature('grid-connected')), 1);
  assert.equal(gladys.fake.lastState(ids.feature('ac-charge')), 0);
});

test('transitions fire the scene triggers once', async () => {
  const { gladys, service, config, cloud } = await setup();
  await refreshInverter(gladys, service, SERIAL, config); // reference only
  assert.equal(gladys.fake.sceneEvents.length, 0);

  cloud.runtime = cloudRuntime({ vacr: 0, soc: 15 });
  await refreshInverter(gladys, service, SERIAL, config);
  await refreshInverter(gladys, service, SERIAL, config); // no new transition
  const keys = gladys.fake.sceneEvents.map((e) => e.key);
  assert.deepEqual(keys.sort(), ['battery_low', 'grid_outage']);
  const event = gladys.fake.sceneEvents[0];
  assert.equal(event.data.device, deviceIds(gladys, SERIAL).device);
  assert.equal(event.data.battery_level, 15);
});

test('detectEvents: grid restored and battery full', () => {
  const config = { low_battery_threshold: 20 };
  const events = detectEvents(
    { gridConnected: false, batterySoc: 99 },
    { gridConnected: true, batterySoc: 100, gridVoltage: 230 },
    config,
  );
  assert.deepEqual(
    events.map((e) => e.key),
    ['grid_restored', 'battery_full'],
  );
  assert.deepEqual(detectEvents(null, { gridConnected: false }, config), []);
});

test('a switch command reaches the inverter and the confirmed state is published', async () => {
  const { gladys, service, cloud } = await setup();
  const [device] = buildDiscoveredDevices(gladys, service);
  const feature = device.features.find((f) => f.external_id.endsWith(':forced-charge'));
  await setFeatureValue(gladys, service, { device, feature, value: 1 });
  assert.deepEqual(cloud.calls, [['setFunction', 'FUNC_FORCED_CHG_EN', true]]);
  assert.equal(gladys.fake.lastState(feature.external_id), 1);

  const sensor = device.features.find((f) => f.external_id.endsWith(':pv-power'));
  await assert.rejects(setFeatureValue(gladys, service, { device, feature: sensor, value: 1 }));
});

test('the transport badge follows the channel used', async () => {
  const { gladys, service, config } = await setup();
  await refreshInverter(gladys, service, SERIAL, config);
  const entries = buildTransportEntries(gladys, service);
  assert.deepEqual(entries, [
    { external_id: deviceIds(gladys, SERIAL).device, transport: 'cloud' },
  ]);
  await gladys.publishTransports(entries);
});
