import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildDiscoveredDevices, refreshInverter } from '../src/devices/index.js';
import { deviceIds } from '../src/devices/inverter.js';
import { OVERVIEW_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { SERIAL, cloudRuntime, createService } from './helpers.js';

const overview = WIDGETS[OVERVIEW_WIDGET];

async function setup() {
  const gladys = createFakeGladys();
  const ctx = createService();
  await ctx.service.refreshInventory();
  const get = (settings = {}) =>
    overview.get(gladys, {
      settings,
      language: 'en',
      units: 'metric',
      config: ctx.config,
      service: ctx.service,
    });
  return { gladys, get, ...ctx };
}

test('the content is rendered exactly as sent, before and after a read', async () => {
  const { gladys, get, service, config } = await setup();
  assert.deepEqual(validateWidgetContent(await get()), []);
  await refreshInverter(gladys, service, SERIAL, config);
  assert.deepEqual(validateWidgetContent(await get()), []);
});

test('the grid outage content is valid too', async () => {
  const { gladys, get, service, config, cloud } = await setup();
  cloud.runtime = cloudRuntime({ vacr: 0 });
  await refreshInverter(gladys, service, SERIAL, config);
  const content = await get();
  assert.deepEqual(validateWidgetContent(content), []);
  const status = content.components.find((c) => c.type === 'status');
  assert.ok(status.items.some((item) => item.color === 'danger'));
});

test('without an inverter the widget explains what to do', async () => {
  const gladys = createFakeGladys();
  const { service, config } = createService();
  const content = await overview.get(gladys, { settings: {}, config, service });
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.components[0].type, 'text');
});

test('live tiles reference published features', async () => {
  const { gladys, get, service } = await setup();
  const featureIds = new Set(
    buildDiscoveredDevices(gladys, service).flatMap((d) => d.features.map((f) => f.external_id)),
  );
  const content = await get({ device: deviceIds(gladys, SERIAL).device });
  const bound = content.components.flatMap((c) =>
    c.device_feature ? [c.device_feature] : (c.device_features ?? []),
  );
  assert.ok(bound.length > 0);
  for (const id of bound) assert.ok(featureIds.has(id), id);
});

test('every button action is handled', async () => {
  const { gladys, get, service, config, cloud } = await setup();
  const buttons = (await get()).components.filter((c) => c.type === 'button');
  for (const button of buttons) {
    const toast = await overview.action(gladys, {
      actionKey: button.action.key,
      params: button.action.params,
      settings: {},
      config,
      service,
    });
    assert.ok(toast.en.length <= 200);
  }
  assert.ok(cloud.calls.length > 0);
  await assert.rejects(overview.action(gladys, { actionKey: 'nope', params: {}, config, service }));
});

test('refreshWidgets nudges every widget', () => {
  const gladys = createFakeGladys();
  refreshWidgets(gladys);
  assert.deepEqual(gladys.fake.widgetRefreshes, [OVERVIEW_WIDGET]);
});
