// -----------------------------------------------------------------------------
// LuxPower local protocol: the frames the WiFi/LAN datalogger ("dongle")
// exchanges on its TCP port 8000.
//
// Every frame is a LuxPower envelope wrapping a Modbus-like "translated data"
// payload:
//
//   0-1   prefix              0xA1 0x1A
//   2-3   protocol version    u16 LE (1)
//   4-5   frame length        u16 LE, bytes after this field (14 + data length)
//   6     address             0x01
//   7     TCP function        0xC1 heartbeat, 0xC2 translated data
//   8-17  datalogger serial   10 ASCII bytes
//   18-19 data length         u16 LE (data frame + CRC)
//   20-   data frame          action, Modbus function, inverter serial (10),
//                             register u16 LE, then count/value(s)
//   last  CRC-16/Modbus       of the data frame, u16 LE
//
// Pure functions only (no socket): the TCP client lives in dongle.js, and the
// tests exercise these against hand-checked frames.
// -----------------------------------------------------------------------------

export const PREFIX = [0xa1, 0x1a];
export const PROTOCOL_VERSION = 1;
export const TCP_FUNCTION = { HEARTBEAT: 0xc1, TRANSLATED: 0xc2 };
export const MODBUS_FUNCTION = {
  READ_HOLDING: 0x03,
  READ_INPUT: 0x04,
  WRITE_SINGLE: 0x06,
};

const HEADER_SIZE = 6;
const SERIAL_SIZE = 10;

/**
 * CRC-16/Modbus (poly 0xA001 reflected, init 0xFFFF).
 * @param {Uint8Array} bytes
 */
export function crc16(bytes) {
  let crc = 0xffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i += 1) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xa001 : crc >>> 1;
    }
  }
  return crc & 0xffff;
}

function serialBytes(serial) {
  const out = Buffer.alloc(SERIAL_SIZE, 0);
  out.write(String(serial ?? '').slice(0, SERIAL_SIZE), 'ascii');
  return out;
}

/**
 * Build a translated-data request frame.
 * @param {object} request
 * @param {string} request.dongleSerial datalogger serial (10 characters)
 * @param {string} request.inverterSerial inverter serial (10 characters)
 * @param {number} request.func MODBUS_FUNCTION value
 * @param {number} request.register first register
 * @param {number} request.value register count (reads) or value (write single)
 * @returns {Buffer}
 */
export function buildRequest({ dongleSerial, inverterSerial, func, register, value }) {
  const data = Buffer.alloc(16);
  data[0] = 0x00; // action: 0 = request to the inverter
  data[1] = func;
  serialBytes(inverterSerial).copy(data, 2);
  data.writeUInt16LE(register, 12);
  data.writeUInt16LE(value & 0xffff, 14);
  const crc = crc16(data);

  const dataLength = data.length + 2;
  const frame = Buffer.alloc(20 + dataLength);
  frame[0] = PREFIX[0];
  frame[1] = PREFIX[1];
  frame.writeUInt16LE(PROTOCOL_VERSION, 2);
  frame.writeUInt16LE(14 + dataLength, 4);
  frame[6] = 0x01;
  frame[7] = TCP_FUNCTION.TRANSLATED;
  serialBytes(dongleSerial).copy(frame, 8);
  frame.writeUInt16LE(dataLength, 18);
  data.copy(frame, 20);
  frame.writeUInt16LE(crc, 20 + data.length);
  return frame;
}

/**
 * Extract the first complete frame of a receive buffer.
 * @param {Buffer} buffer bytes received so far
 * @returns {{ frame: Buffer | null, rest: Buffer }} `frame` null while incomplete
 */
export function extractFrame(buffer) {
  let start = -1;
  for (let i = 0; i < buffer.length - 1; i += 1) {
    if (buffer[i] === PREFIX[0] && buffer[i + 1] === PREFIX[1]) {
      start = i;
      break;
    }
  }
  if (start < 0) {
    // Keep a trailing 0xA1: the prefix may straddle two TCP reads.
    const keep = buffer.length > 0 && buffer[buffer.length - 1] === PREFIX[0] ? 1 : 0;
    return { frame: null, rest: buffer.subarray(buffer.length - keep) };
  }
  const buf = buffer.subarray(start);
  if (buf.length < HEADER_SIZE) {
    return { frame: null, rest: buf };
  }
  const size = HEADER_SIZE + buf.readUInt16LE(4);
  if (buf.length < size) {
    return { frame: null, rest: buf };
  }
  return { frame: buf.subarray(0, size), rest: buf.subarray(size) };
}

/**
 * Decode a translated-data response frame.
 * @param {Buffer} frame a complete frame (see extractFrame)
 * @returns {null | { func: number, inverterSerial: string, register: number, values: number[], error?: number }}
 *   null for a frame that is not translated data (heartbeat...)
 */
export function parseResponse(frame) {
  if (frame.length < 20 || frame[7] !== TCP_FUNCTION.TRANSLATED) {
    return null;
  }
  const dataLength = frame.readUInt16LE(18);
  if (frame.length < 20 + dataLength || dataLength < 16) {
    throw new Error('Truncated LuxPower frame');
  }
  const data = frame.subarray(20, 20 + dataLength - 2);
  const receivedCrc = frame.readUInt16LE(20 + dataLength - 2);
  if (crc16(data) !== receivedCrc) {
    throw new Error('Invalid LuxPower frame CRC');
  }
  const rawFunc = data[1];
  const result = {
    func: rawFunc & 0x7f,
    inverterSerial: data.subarray(2, 12).toString('ascii').replace(/\0+$/, ''),
    register: data.readUInt16LE(12),
    values: [],
  };
  if (rawFunc & 0x80) {
    result.error = data[14] ?? 0;
    return result;
  }
  if (result.func === MODBUS_FUNCTION.WRITE_SINGLE) {
    result.values = [data.readUInt16LE(14)];
    return result;
  }
  const byteCount = data[14];
  for (let i = 0; i + 1 < byteCount && 15 + i + 1 < data.length; i += 2) {
    result.values.push(data.readUInt16LE(15 + i));
  }
  return result;
}

/**
 * Build the frame an inverter sends back for a read (used by the tests and the
 * fake dongle).
 */
export function buildReadResponse({ dongleSerial, inverterSerial, func, register, values }) {
  const data = Buffer.alloc(15 + values.length * 2);
  data[0] = 0x01;
  data[1] = func;
  serialBytes(inverterSerial).copy(data, 2);
  data.writeUInt16LE(register, 12);
  data[14] = values.length * 2;
  values.forEach((v, i) => data.writeUInt16LE(v & 0xffff, 15 + i * 2));
  const dataLength = data.length + 2;
  const frame = Buffer.alloc(20 + dataLength);
  frame[0] = PREFIX[0];
  frame[1] = PREFIX[1];
  frame.writeUInt16LE(PROTOCOL_VERSION, 2);
  frame.writeUInt16LE(14 + dataLength, 4);
  frame[6] = 0x01;
  frame[7] = TCP_FUNCTION.TRANSLATED;
  serialBytes(dongleSerial).copy(frame, 8);
  frame.writeUInt16LE(dataLength, 18);
  data.copy(frame, 20);
  frame.writeUInt16LE(crc16(data), 20 + data.length);
  return frame;
}
