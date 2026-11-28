// The local transport against a fake datalogger listening on 127.0.0.1.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { DongleClient } from '../src/luxpower/dongle.js';
import {
  MODBUS_FUNCTION,
  buildReadResponse,
  crc16,
  extractFrame,
} from '../src/luxpower/protocol.js';

const DONGLE = 'BA12345678';
const INVERTER = '1234567890';

const input = new Array(80).fill(0).map((_, i) => i);
const holding = new Array(128).fill(0);
holding[21] = 1 << 7;

function writeEcho(request) {
  const echo = Buffer.from(request);
  echo[20] = 0x01;
  echo.writeUInt16LE(crc16(echo.subarray(20, 36)), 36);
  return echo;
}

const server = net.createServer((socket) => {
  let buffer = Buffer.alloc(0);
  // A heartbeat first: the client must skip it.
  const heartbeat = Buffer.from(Array(20).fill(0));
  heartbeat[0] = 0xa1;
  heartbeat[1] = 0x1a;
  heartbeat.writeUInt16LE(14, 4);
  heartbeat[7] = 0xc1;
  socket.write(heartbeat);
  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    const { frame, rest } = extractFrame(buffer);
    buffer = rest;
    if (!frame) return;
    const func = frame[21];
    const register = frame.readUInt16LE(32);
    const value = frame.readUInt16LE(34);
    if (func === MODBUS_FUNCTION.WRITE_SINGLE) {
      holding[register] = value;
      socket.write(writeEcho(frame));
      return;
    }
    const source = func === MODBUS_FUNCTION.READ_INPUT ? input : holding;
    const response = buildReadResponse({
      dongleSerial: DONGLE,
      inverterSerial: INVERTER,
      func,
      register,
      values: source.slice(register, register + value),
    });
    // Split the answer in two TCP writes: the client must reassemble it.
    socket.write(response.subarray(0, 7));
    setTimeout(() => socket.write(response.subarray(7)), 5);
  });
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
after(() => server.close());

const client = new DongleClient({
  host: '127.0.0.1',
  port: server.address().port,
  dongleSerial: DONGLE,
  inverterSerial: INVERTER,
  timeoutMs: 2000,
});

test('reads input registers', async () => {
  assert.deepEqual(await client.readInput(10, 3), [10, 11, 12]);
});

test('readAll collects the runtime and the settings', async () => {
  const { input: regs, holding: hold } = await client.readAll();
  assert.equal(regs[79], 79);
  assert.equal(hold[21], 1 << 7);
});

test('writeHoldingBit sets one bit and keeps the others', async () => {
  await client.writeHoldingBit(21, 11, true);
  assert.equal(holding[21], (1 << 7) | (1 << 11));
  await client.writeHoldingBit(21, 7, false);
  assert.equal(holding[21], 1 << 11);
});

test('an unreachable datalogger rejects', async () => {
  const dead = new DongleClient({
    host: '127.0.0.1',
    port: 1,
    dongleSerial: DONGLE,
    inverterSerial: INVERTER,
    timeoutMs: 1000,
  });
  await assert.rejects(dead.readInput(0, 1));
});
