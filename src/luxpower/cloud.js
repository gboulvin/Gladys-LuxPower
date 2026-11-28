// -----------------------------------------------------------------------------
// Cloud transport: the LuxPower web portal (the "LuxPower View" / WManage
// back-end the mobile app uses).
//
// Session-based API: POST /WManage/api/login with the account and password of
// the LuxPower app sets a JSESSIONID cookie, every following call is a form
// POST carrying it. The session expires after ~2 hours of inactivity: a call
// answered by a login page or `success: false` with an auth message logs in
// again once and retries.
//
// The portal is split by region; the user picks theirs in the configuration.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'cloud' });

export const CLOUD_SERVERS = {
  eu: 'https://eu.luxpowertek.com',
  us: 'https://us.luxpowertek.com',
  na: 'https://na.luxpowertek.com',
  sea: 'https://sea.luxpowertek.com',
  af: 'https://af.luxpowertek.com',
  cn: 'https://server.luxpowertek.com',
};

const REQUEST_TIMEOUT_MS = 20_000;

export class CloudAuthError extends Error {}

export class LuxPowerCloudClient {
  /**
   * @param {object} options
   * @param {string} options.baseUrl portal URL (see CLOUD_SERVERS)
   * @param {string} options.username account of the LuxPower app
   * @param {string} options.password password of the LuxPower app
   * @param {typeof fetch} [options.fetch] injected in the tests
   */
  constructor({ baseUrl, username, password, fetch: fetchImpl }) {
    this.baseUrl = String(baseUrl).replace(/\/+$/, '');
    this.username = username;
    this.password = password;
    this.fetch = fetchImpl ?? globalThis.fetch;
    this.cookie = null;
    this.loginPromise = null;
  }

  get configured() {
    return Boolean(this.baseUrl && this.username && this.password);
  }

  async login() {
    if (!this.loginPromise) {
      this.loginPromise = this.doLogin().finally(() => {
        this.loginPromise = null;
      });
    }
    return this.loginPromise;
  }

  async doLogin() {
    this.cookie = null;
    const response = await this.rawPost(
      '/WManage/api/login',
      {
        account: this.username,
        password: this.password,
        language: 'ENGLISH',
      },
      { authenticated: false },
    );
    const body = await parseJson(response);
    if (!body || body.success !== true) {
      throw new CloudAuthError(
        body?.msg ? `LuxPower login refused: ${body.msg}` : 'LuxPower login refused',
      );
    }
    const setCookie = response.headers.getSetCookie?.() ?? [
      response.headers.get('set-cookie') ?? '',
    ];
    const cookies = setCookie
      .map((c) => c.split(';')[0].trim())
      .filter((c) => c.includes('='))
      .join('; ');
    if (!cookies) {
      throw new CloudAuthError('LuxPower login did not return a session');
    }
    this.cookie = cookies;
    logger.info('Logged in to the LuxPower portal');
    return body;
  }

  async rawPost(path, form, { authenticated = true } = {}) {
    const headers = {
      'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
      accept: 'application/json',
    };
    if (authenticated && this.cookie) {
      headers.cookie = this.cookie;
    }
    const body = new URLSearchParams();
    for (const [key, value] of Object.entries(form)) {
      body.set(key, String(value));
    }
    return this.fetch(`${this.baseUrl}${path}`, {
      method: 'POST',
      headers,
      body: body.toString(),
      redirect: 'manual',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  }

  /** Authenticated form POST, resolving the JSON body. Re-logs once if needed. */
  async post(path, form = {}) {
    if (!this.cookie) {
      await this.login();
    }
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const response = await this.rawPost(path, form);
      const body = await parseJson(response);
      if (body === null || isSessionExpired(response, body)) {
        if (attempt === 0) {
          logger.debug(`Session expired on ${path}, logging in again`);
          await this.login();
          continue;
        }
        throw new Error(`LuxPower portal answered ${response.status} on ${path}`);
      }
      if (body.success === false) {
        throw new Error(
          body.msg ? `LuxPower portal: ${body.msg}` : `LuxPower portal refused ${path}`,
        );
      }
      return body;
    }
    throw new Error(`LuxPower portal unreachable on ${path}`);
  }

  /** Every inverter of the account: `[{ serialNum, alias, deviceTypeText, plantName, lost }]`. */
  async listInverters() {
    const rows = [];
    for (let page = 1; page <= 10; page += 1) {
      const body = await this.post('/WManage/api/inverterOverview/list', {
        page,
        rows: 30,
        plantId: -1,
        searchText: '',
        statusText: 'all',
      });
      rows.push(...(body.rows ?? []));
      if (rows.length >= Number(body.total ?? 0) || (body.rows ?? []).length === 0) break;
    }
    return rows;
  }

  getRuntime(serial) {
    return this.post('/WManage/api/inverter/getInverterRuntime', { serialNum: serial });
  }

  getEnergy(serial) {
    return this.post('/WManage/api/inverter/getInverterEnergyInfo', { serialNum: serial });
  }

  /** Settings registers 0-126, keyed by their cloud names (FUNC_..., HOLD_...). */
  readParameters(serial) {
    return this.post('/WManage/web/maintain/remoteRead/read', {
      inverterSn: serial,
      startRegister: 0,
      pointNumber: 127,
    });
  }

  /** Toggle a FUNC_... switch. */
  setFunction(serial, functionParam, enable) {
    return this.post('/WManage/web/maintain/remoteSet/functionControl', {
      inverterSn: serial,
      functionParam,
      enable: enable ? 'true' : 'false',
      clientType: 'WEB',
      remoteSetType: 'NORMAL',
    });
  }

  /** Write a HOLD_... parameter. */
  writeParameter(serial, holdParam, value) {
    return this.post('/WManage/web/maintain/remoteSet/write', {
      inverterSn: serial,
      holdParam,
      valueText: String(value),
      clientType: 'WEB',
      remoteSetType: 'NORMAL',
    });
  }
}

async function parseJson(response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    return null; // the HTML login page of an expired session
  }
}

function isSessionExpired(response, body) {
  if (response.status === 401 || response.status === 403 || response.status === 302) {
    return true;
  }
  const msg = String(body?.msg ?? '').toLowerCase();
  return body?.success === false && (msg.includes('login') || msg.includes('session'));
}
