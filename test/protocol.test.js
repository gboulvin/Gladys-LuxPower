import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MODBUS_FUNCTION,
  buildReadResponse,
  buildRequest,
  crc16,
  extractFrame,
  parseResponse,
} from '../src/luxpower/protocol.js';

test('crc16 is CRC-16/Modbus', () => {
  // Reference check value of CRC-16/MODBUS.
  assert.equal(crc16(Buffer.from('123456789', 'ascii')), 0x4b37);
});

test('a read request has the LuxPower layout', () => {
  const frame = buildRequest({
    dongleSerial: 'BA12345678',
    inverterSerial: '1234567890',
    func: MODBUS_FUNCTION.READ_INPUT,
    register: 0,
    value: 40,
  });
  assert.equal(frame.length, 38);
  assert.deepEqual([...frame.subarray(0, 8)], [0xa1, 0x1a, 0x01, 0x00, 0x20, 0x00, 0x01, 0xc2]);
  assert.equal(frame.subarray(8, 18).toString('ascii'), 'BA12345678');
  assert.equal(frame.readUInt16LE(18), 18); // data frame + CRC
  assert.equal(frame[20], 0x00); // request
  assert.equal(frame[21], 0x04); // read input
  assert.equal(frame.subarray(22, 32).toString('ascii'), '1234567890');
  assert.equal(frame.readUInt16LE(32), 0);
  assert.equal(frame.readUInt16LE(34), 40);
  assert.equal(frame.readUInt16LE(36), crc16(frame.subarray(20, 36)));
});

test('a read response round-trips', () => {
  const frame = buildReadResponse({
    dongleSerial: 'BA12345678',
    inverterSerial: '1234567890',
    func: MODBUS_FUNCTION.READ_HOLDING,
    register: 64,
    values: [100, 100, 50, 90],
  });
  assert.deepEqual(parseResponse(frame), {
    func: MODBUS_FUNCTION.READ_HOLDING,
    inverterSerial: '1234567890',
    register: 64,
    values: [100, 100, 50, 90],
  });
});

test('a corrupted frame is refused', () => {
  const frame = buildReadResponse({
    dongleSerial: 'BA12345678',
    inverterSerial: '1234567890',
    func: MODBUS_FUNCTION.READ_INPUT,
    register: 0,
    values: [1, 2, 3],
  });
  frame[frame.length - 3] ^= 0xff;
  assert.throws(() => parseResponse(frame), /CRC/);
});

test('extractFrame waits for a complete frame and skips junk', () => {
  const frame = buildReadResponse({
    dongleSerial: 'BA12345678',
    inverterSerial: '1234567890',
    func: MODBUS_FUNCTION.READ_INPUT,
    register: 0,
    values: [7],
  });
  const stream = Buffer.concat([Buffer.from([1, 2, 3]), frame, Buffer.from([0xa1])]);
  const partial = extractFrame(stream.subarray(0, 10));
  assert.equal(partial.frame, null);
  const { frame: extracted, rest } = extractFrame(stream);
  assert.deepEqual(extracted, frame);
  assert.deepEqual([...rest], [0xa1]);
});
