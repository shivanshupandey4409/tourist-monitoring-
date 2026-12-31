import crypto from 'crypto';
import Incident from '../models/Incident.js';
import SensorData from '../models/SensorData.js';
import Tourist from '../models/Tourist.js';
import { emitSafe, emitToTourist } from '../socket/socket.js';
import { postSystemMessage } from './chatService.js';
import { createIncidentForTourist, fullName, OPEN_INCIDENT_STATUSES } from './incidentService.js';

// Outside these limits the control room is alerted
export const VITAL_LIMITS = { heartRateLow: 50, heartRateHigh: 140, spo2Low: 90 };
const INCIDENT_COOLDOWN_MS = 5 * 60 * 1000;

export const newDeviceKey = () => crypto.randomBytes(16).toString('hex');
export const hashDeviceKey = (key) => crypto.createHash('sha256').update(String(key)).digest('hex');

const safeEqual = (a, b) => {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
};

/**
 * May this request post readings for this tourist's device?
 * - a Wi-Fi device paired in the app must send its own key (x-device-key)
 * - SENSOR_API_KEY (if set) is a shared key accepted for any device
 * - Bluetooth and demo bands send their readings through the phone app (with the tourist's login),
 *   never straight here, so a keyless request for one of them is refused (a band's ID is often
 *   just its MAC address, which anyone nearby can see)
 * - older devices without their own key stay open unless SENSOR_API_KEY is set
 */
export const deviceKeyAccepted = (providedKey, tourist) => {
  const sharedKey = process.env.SENSOR_API_KEY;
  if (sharedKey && providedKey && safeEqual(providedKey, sharedKey)) return true;
  if (tourist.device?.keyHash) return Boolean(providedKey) && safeEqual(hashDeviceKey(providedKey), tourist.device.keyHash);
  if (tourist.device?.type === 'ble' || tourist.device?.type === 'demo') return false;
  return !sharedKey;
};

/** Which readings need attention, grouped into the incident type they raise. */
export const evaluateReading = ({ heartRate, spo2, crash }) => {
  const problems = [];
  if (crash) problems.push({ kind: 'crash', type: 'Medical Emergency', description: 'Possible crash or fall detected by the wearable' });
  if (heartRate != null && (heartRate < VITAL_LIMITS.heartRateLow || heartRate > VITAL_LIMITS.heartRateHigh)) {
    problems.push({ kind: 'heart', type: 'Health Emergency', description: `Abnormal heart rate: ${heartRate} BPM` });
  }
  if (spo2 != null && spo2 < VITAL_LIMITS.spo2Low) {
    problems.push({ kind: 'oxygen', type: 'Health Emergency', description: `Low blood oxygen: ${spo2}%` });
  }
  return problems;
};

// What the tourist reads in their chat (they may not know the device raised an alarm)
const noticeFor = (problems, { heartRate, spo2 }) => {
  const parts = problems.map((p) => {
    if (p.kind === 'crash') return 'a possible crash or fall';
    if (p.kind === 'heart') return `an unusual heart rate (${heartRate} BPM)`;
    return `low blood oxygen (${spo2}%)`;
  });
  return `⚠️ Your wearable reported ${parts.join(' and ')}. The control room has been alerted - reply here if you are OK.`;
};

/**
 * Stores a reading, keeps the tourist's status in sync, opens at most one incident per type
 * every few minutes, and pushes the values to the dashboard and the tourist's app.
 */
export const recordReading = async (tourist, { heartRate = null, spo2 = null, battery = null, crash = false, gps = null, accelerometer, source = 'device' }) => {
  const problems = evaluateReading({ heartRate, spo2, crash });
  const now = new Date();

  const reading = await SensorData.create({
    userId: tourist._id,
    deviceId: tourist.deviceId,
    heartbeat: heartRate ?? undefined,
    spo2: spo2 ?? undefined,
    battery: battery ?? undefined,
    crash,
    accelerometer,
    gps: gps || undefined,
    source,
    emergencyTriggered: problems.length > 0,
    timestamp: now,
  });

  const touristUpdate = { lastActiveAt: now, 'device.lastSeenAt': now };
  if (battery != null) touristUpdate['device.battery'] = battery;
  if (gps) touristUpdate.currentLocation = { coordinates: { latitude: gps.latitude, longitude: gps.longitude }, timestamp: now };

  if (problems.length) {
    touristUpdate.status = 'emergency';
    touristUpdate.riskLevel = 'high';

    // A device streams readings every few seconds; only open one incident per type per episode
    const byType = new Map();
    problems.forEach((p) => byType.set(p.type, [...(byType.get(p.type) || []), p]));
    const newProblems = [];
    for (const [type, list] of byType) {
      const existing = await Incident.exists({
        touristId: tourist._id,
        type,
        status: { $in: OPEN_INCIDENT_STATUSES },
        createdAt: { $gte: new Date(Date.now() - INCIDENT_COOLDOWN_MS) },
      });
      if (existing) continue;
      await createIncidentForTourist(tourist, {
        type,
        severity: 'Critical',
        description: list.map((p) => p.description).join('; '),
        location: gps,
        reportedBy: 'System',
        autoGenerated: true,
      });
      newProblems.push(...list);
    }
    if (newProblems.length) await postSystemMessage(tourist, noticeFor(newProblems, { heartRate, spo2 }));

    emitSafe('emergency-alert', {
      tourist: { id: tourist._id, name: fullName(tourist), digitalId: tourist.digitalId },
      sensorData: reading,
      emergencyType: problems.some((p) => p.kind === 'crash') ? 'crash' : 'health_emergency',
      timestamp: now,
    });
  }

  await Tourist.updateOne({ _id: tourist._id }, { $set: touristUpdate });

  const payload = {
    touristId: String(tourist._id),
    userId: tourist._id, // older listeners use userId
    deviceId: tourist.deviceId,
    heartbeat: reading.heartbeat ?? null,
    spo2: reading.spo2 ?? null,
    battery: reading.battery ?? null,
    crash,
    emergency: problems.length > 0,
    timestamp: now,
  };
  emitSafe('sensor-update', payload);
  emitToTourist(tourist._id, 'vitals-update', payload);

  return { reading, problems };
};

/** Parses vitals from a request body; returns { values } or { error }. */
export const parseVitals = (body = {}) => {
  const toNumber = (v) => (v === undefined || v === null || v === '' ? null : Number(v));
  const heartRate = toNumber(body.heartRate ?? body.heartbeat);
  const spo2 = toNumber(body.spo2 ?? body.oxygen);
  const battery = toNumber(body.battery);
  const crash = body.crash === true || body.crash === 'true';

  if (heartRate !== null && !(Number.isFinite(heartRate) && heartRate >= 0 && heartRate <= 300)) return { error: 'Heart rate must be a number between 0 and 300' };
  if (spo2 !== null && !(Number.isFinite(spo2) && spo2 >= 0 && spo2 <= 100)) return { error: 'Oxygen (spo2) must be a number between 0 and 100' };
  if (battery !== null && !(Number.isFinite(battery) && battery >= 0 && battery <= 100)) return { error: 'Battery must be a number between 0 and 100' };
  if (heartRate === null && spo2 === null && !crash) return { error: 'Send a heart rate and/or an oxygen (spo2) reading' };

  return {
    values: {
      heartRate: heartRate === null ? null : Math.round(heartRate),
      spo2: spo2 === null ? null : Math.round(spo2),
      battery: battery === null ? null : Math.round(battery),
      crash,
    },
  };
};
