import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LuxPowerCloudClient } from '../src/luxpower/cloud.js';

function jsonResponse(body, { status = 200, cookie } = {}) {
  const headers = new Headers({ 'content-type': 'application/json' });
  if (cookie) headers.append('set-cookie', `${cookie}; Path=/WManage; HttpOnly`);
  return new Response(JSON.stringify(body), { status, headers });
}

function createFakePortal() {
  const requests = [];
  let session = 0;
  const fetch = async (url, init) => {
    const path = new URL(url).pathname;
    const form = Object.fromEntries(new URLSearchParams(init.body));
    requests.push({ path, form, cookie: init.headers.cookie });
    if (path === '/WManage/api/login') {
      if (form.password !== 'good') return jsonResponse({ success: false, msg: 'loginError' });
      session += 1;
      return jsonResponse({ success: true }, { cookie: `JSESSIONID=s${session}` });
    }
    if (init.headers.cookie !== `JSESSIONID=s${session}`) {
      return new Response('<html>login</html>', { status: 200 });
    }
    if (path === '/WManage/api/inverterOverview/list') {
      return jsonResponse({ success: true, total: 1, rows: [{ serialNum: '1234567890' }] });
    }
    return jsonResponse({ success: true, path });
  };
  return {
    fetch,
    requests,
    expire: () => {
      session += 1;
    },
  };
}

test('logs in, keeps the session cookie and lists the inverters', async () => {
  const portal = createFakePortal();
  const client = new LuxPowerCloudClient({
    baseUrl: 'https://eu.luxpowertek.com/',
    username: 'me',
    password: 'good',
    fetch: portal.fetch,
  });
  const rows = await client.listInverters();
  assert.deepEqual(rows, [{ serialNum: '1234567890' }]);
  assert.equal(portal.requests[0].form.account, 'me');
  assert.equal(portal.requests[1].cookie, 'JSESSIONID=s1');
});

test('an expired session logs in again once', async () => {
  const portal = createFakePortal();
  const client = new LuxPowerCloudClient({
    baseUrl: 'https://eu.luxpowertek.com',
    username: 'me',
    password: 'good',
    fetch: portal.fetch,
  });
  await client.getRuntime('1234567890');
  portal.expire();
  const body = await client.setFunction('1234567890', 'FUNC_AC_CHARGE', true);
  assert.equal(body.path, '/WManage/web/maintain/remoteSet/functionControl');
  const command = portal.requests.at(-1);
  assert.deepEqual(command.form, {
    inverterSn: '1234567890',
    functionParam: 'FUNC_AC_CHARGE',
    enable: 'true',
    clientType: 'WEB',
    remoteSetType: 'NORMAL',
  });
});

test('wrong credentials are reported', async () => {
  const portal = createFakePortal();
  const client = new LuxPowerCloudClient({
    baseUrl: 'https://eu.luxpowertek.com',
    username: 'me',
    password: 'bad',
    fetch: portal.fetch,
  });
  await assert.rejects(client.listInverters(), /login refused/);
});
