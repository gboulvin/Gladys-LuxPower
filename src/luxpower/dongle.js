// -----------------------------------------------------------------------------
// Local transport: TCP client of the LuxPower WiFi/LAN datalogger (port 8000).
//
// The dongle accepts few simultaneous clients and drops idle ones, so every
// transaction opens a short-lived connection, sends ONE request and waits for
// the matching answer; transactions are serialized per dongle. Unsolicited
// frames (heartbeats, the inverter's own periodic pushes) are skipped until the
// expected answer shows up.
// -----------------------------------------------------------------------------

import net from 'node:net';
import { createLogger } from '@gladysassistant/integration-sdk';
import { MODBUS_FUNCTION, buildRequest, extractFrame, parseResponse } from './protocol.js';

const logger = createLogger({ name: 'dongle' });

export const DEFAULT_DONGLE_PORT = 8000;
const DEFAULT_TIMEOUT_MS = 8000;

// Input registers 0-39 hold the live runtime, 40-79 the lifetime counters and
// temperatures; holding register 21 packs the function enable bits.
export const INPUT_BLOCKS = [
  { start: 0, count: 40 },
  { start: 40, count: 40 },
];
// Function enable bits (21), charge/discharge/AC charge power and AC charge SOC
// limit (64-67), on-grid discharge cut-off SOC (105).
export const HOLDING_BLOCKS = [
  { start: 21, count: 1 },
  { start: 64, count: 4 },
  { start: 105, count: 1 },
];

export class DongleClient {
  /**
   * @param {object} options
   * @param {string} options.host IP address or hostname of the datalogger
   * @param {number} [options.port] TCP port (8000)
   * @param {string} options.dongleSerial datalogger serial (10 characters)
   * @param {string} options.inverterSerial inverter serial (10 characters)
   * @param {number} [options.timeoutMs]
   */
  constructor({ host, port = DEFAULT_DONGLE_PORT, dongleSerial, inverterSerial, timeoutMs }) {
    this.host = host;
    this.port = Number(port) || DEFAULT_DONGLE_PORT;
    this.dongleSerial = dongleSerial;
    this.inverterSerial = inverterSerial;
    this.timeoutMs = timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.queue = Promise.resolve();
  }

  /** Read `count` input registers from `start`. */
  readInput(start, count) {
    return this.transaction(MODBUS_FUNCTION.READ_INPUT, start, count);
  }

  /** Read `count` holding registers from `start`. */
  readHolding(start, count) {
    return this.transaction(MODBUS_FUNCTION.READ_HOLDING, start, count);
  }

  /** Write one holding register. Resolves the value the inverter echoed. */
  async writeHolding(register, value) {
    const [echoed] = await this.transaction(MODBUS_FUNCTION.WRITE_SINGLE, register, value);
    return echoed;
  }

  /** Set or clear one bit of a holding register (read-modify-write). */
  async writeHoldingBit(register, bit, enabled) {
    const [current] = await this.readHolding(register, 1);
    const next = enabled ? current | (1 << bit) : current & ~(1 << bit);
    if (next === current) {
      return current;
    }
    return this.writeHolding(register, next);
  }

  /** Read the runtime (input blocks) and the settings the integration uses. */
  async readAll() {
    const input = [];
    for (const block of INPUT_BLOCKS) {
      const values = await this.readInput(block.start, block.count);
      values.forEach((value, i) => {
        input[block.start + i] = value;
      });
    }
    const holding = [];
    for (const block of HOLDING_BLOCKS) {
      const values = await this.readHolding(block.start, block.count);
      values.forEach((value, i) => {
        holding[block.start + i] = value;
      });
    }
    return { input, holding };
  }

  transaction(func, register, value) {
    const run = () => this.exchange(func, register, value);
    const result = this.queue.then(run, run);
    this.queue = result.catch(() => {});
    return result;
  }

  exchange(func, register, value) {
    const request = buildRequest({
      dongleSerial: this.dongleSerial,
      inverterSerial: this.inverterSerial,
      func,
      register,
      value,
    });
    return new Promise((resolve, reject) => {
      let buffer = Buffer.alloc(0);
      let settled = false;
      const socket = net.createConnection({ host: this.host, port: this.port });
      const finish = (err, values) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        socket.destroy();
        if (err) reject(err);
        else resolve(values);
      };
      const timer = setTimeout(
        () => finish(new Error(`Datalogger ${this.host}:${this.port} did not answer in time`)),
        this.timeoutMs,
      );
      socket.on('connect', () => socket.write(request));
      socket.on('error', (err) => finish(err));
      socket.on('close', () => finish(new Error('Datalogger closed the connection')));
      socket.on('data', (chunk) => {
        buffer = Buffer.concat([buffer, chunk]);
        for (;;) {
          const { frame, rest } = extractFrame(buffer);
          buffer = rest;
          if (!frame) return;
          let response;
          try {
            response = parseResponse(frame);
          } catch (err) {
            logger.debug(`Skipping an invalid frame: ${err.message}`);
            continue;
          }
          if (!response || response.func !== func || response.register !== register) {
            continue; // heartbeat or an unsolicited push
          }
          if (response.error !== undefined) {
            finish(new Error(`Inverter refused the request (Modbus error ${response.error})`));
            return;
          }
          finish(null, response.values);
          return;
        }
      });
    });
  }
}
