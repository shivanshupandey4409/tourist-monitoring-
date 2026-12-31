// Decoders for the standard Bluetooth health profiles (no React Native imports, so they can be unit-tested).
//  - Heart Rate Measurement 0x2A37 (Heart Rate service 0x180D): flags byte, then UINT8 or UINT16 BPM
//  - PLX Spot-check 0x2A5E / Continuous 0x2A5F (Pulse Oximeter service 0x1822): flags, SpO2 (SFLOAT), pulse rate (SFLOAT)
//  - Battery Level 0x2A19: UINT8 percent

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** react-native-ble-plx gives characteristic values as base64 strings. */
export function base64ToBytes(input) {
  const clean = String(input || "").replace(/=+$/, "").replace(/[^A-Za-z0-9+/]/g, "");
  const bytes = [];
  let buffer = 0;
  let bits = 0;
  for (const ch of clean) {
    buffer = ((buffer << 6) | B64.indexOf(ch)) & 0xffffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return bytes;
}

export function parseHeartRate(bytes) {
  if (!bytes || bytes.length < 2) return null;
  const sixteenBit = (bytes[0] & 0x01) === 0x01;
  if (sixteenBit && bytes.length < 3) return null;
  const bpm = sixteenBit ? bytes[1] | (bytes[2] << 8) : bytes[1];
  return bpm > 0 && bpm < 300 ? bpm : null;
}

// IEEE-11073 16-bit SFLOAT: 4-bit signed exponent, 12-bit signed mantissa
const SFLOAT_SPECIAL = new Set([0x07ff, 0x0800, 0x07fe, 0x0802, 0x0801]); // NaN, NRes, +INF, -INF, reserved
export function parseSfloat(low, high) {
  const raw = (low & 0xff) | ((high & 0xff) << 8);
  if (SFLOAT_SPECIAL.has(raw)) return null;
  let mantissa = raw & 0x0fff;
  let exponent = raw >> 12;
  if (mantissa >= 0x0800) mantissa -= 0x1000;
  if (exponent >= 0x08) exponent -= 0x10;
  return mantissa * 10 ** exponent;
}

/** Both PLX characteristics start with flags, SpO2 and pulse rate. */
export function parsePlx(bytes) {
  if (!bytes || bytes.length < 5) return null;
  const spo2 = parseSfloat(bytes[1], bytes[2]);
  const pulse = parseSfloat(bytes[3], bytes[4]);
  const result = {
    spo2: spo2 !== null && spo2 >= 50 && spo2 <= 100 ? Math.round(spo2) : null,
    pulse: pulse !== null && pulse > 20 && pulse < 300 ? Math.round(pulse) : null,
  };
  return result.spo2 === null && result.pulse === null ? null : result;
}

export function parseBattery(bytes) {
  return bytes && bytes.length ? Math.min(100, bytes[0]) : null;
}
