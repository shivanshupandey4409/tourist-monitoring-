// src/routes/devices.js - the tourist's own health device (smart band / watch), used by the app
import crypto from 'crypto';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { protect } from '../middleware/auth.js';
import SensorData from '../models/SensorData.js';
import Tourist from '../models/Tourist.js';
import { hashDeviceKey, newDeviceKey, parseVitals, recordReading } from '../services/sensorService.js';

const router = express.Router();
router.use(protect);

const DEVICE_TYPES = ['ble', 'wifi', 'demo'];
const DEFAULT_NAMES = { ble: 'Smart band', wifi: 'Wi-Fi band', demo: 'Demo band' };
const DEVICE_ID_PATTERN = /^[A-Za-z0-9:_.-]{3,100}$/; // MAC addresses, UUIDs, serial numbers
const READING_FIELDS = 'heartbeat spo2 battery crash emergencyTriggered source timestamp';

const publicDevice = (t) => (t?.deviceId
  ? {
      deviceId: t.deviceId,
      name: t.device?.name || DEFAULT_NAMES[t.device?.type] || 'Wearable',
      // Devices linked before app pairing existed (e.g. seeded ESP32 bands) post their own readings
      type: t.device?.type || 'wifi',
      pairedAt: t.device?.pairedAt || null,
      lastSeenAt: t.device?.lastSeenAt || null,
      battery: t.device?.battery ?? null,
    }
  : null);

// Phones relay a reading every few seconds; this is generous but stops runaway loops
const readingsLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  keyGenerator: (req) => String(req.tourist._id),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, error: 'Too many readings. Send at most one every few seconds.' },
});

// @route GET /api/devices  - the paired device and its latest reading
router.get('/', async (req, res) => {
  try {
    const t = req.tourist;
    const latest = t.deviceId
      ? await SensorData.findOne({ userId: t._id, deviceId: t.deviceId }).sort({ timestamp: -1 }).select(READING_FIELDS).lean()
      : null;
    res.json({ success: true, data: { device: publicDevice(t), latest } });
  } catch (error) {
    console.error('Get device error:', error);
    res.status(500).json({ success: false, error: 'Failed to load device' });
  }
});

// @route POST /api/devices  { type: 'ble'|'wifi'|'demo', deviceId?, name? }  - pair (replaces any previous device)
router.post('/', async (req, res) => {
  try {
    const { type } = req.body || {};
    if (!DEVICE_TYPES.includes(type)) {
      return res.status(400).json({ success: false, error: `type must be one of: ${DEVICE_TYPES.join(', ')}` });
    }
    const name = typeof req.body.name === 'string' && req.body.name.trim() ? req.body.name.trim().slice(0, 60) : DEFAULT_NAMES[type];

    let deviceId;
    if (type === 'demo') {
      deviceId = `DEMO-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    } else {
      deviceId = typeof req.body.deviceId === 'string' ? req.body.deviceId.trim() : '';
      if (!DEVICE_ID_PATTERN.test(deviceId)) {
        return res.status(400).json({ success: false, error: 'Enter a valid device ID (3-100 letters, numbers, ":", "-", "_" or ".")' });
      }
      if (await Tourist.exists({ deviceId, _id: { $ne: req.tourist._id } })) {
        return res.status(409).json({ success: false, error: 'This device is already linked to another account.' });
      }
    }

    // Only Wi-Fi devices post readings themselves, so only they get a secret key (shown once)
    const deviceKey = type === 'wifi' ? newDeviceKey() : null;
    const device = { name, type, pairedAt: new Date() };
    if (deviceKey) device.keyHash = hashDeviceKey(deviceKey);

    const tourist = await Tourist.findByIdAndUpdate(
      req.tourist._id,
      { $set: { deviceId, device } },
      { new: true, runValidators: true }
    ).select('-password');

    res.status(201).json({
      success: true,
      data: {
        device: publicDevice(tourist),
        ...(deviceKey ? { deviceKey, endpoint: '/api/sensor/sensor-data' } : {}),
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, error: 'This device is already linked to another account.' });
    }
    console.error('Pair device error:', error);
    res.status(500).json({ success: false, error: 'Failed to pair device' });
  }
});

// @route DELETE /api/devices  - unpair (past readings are kept)
router.delete('/', async (req, res) => {
  try {
    await Tourist.updateOne({ _id: req.tourist._id }, { $unset: { deviceId: 1, device: 1 } });
    res.json({ success: true, data: { device: null } });
  } catch (error) {
    console.error('Unpair device error:', error);
    res.status(500).json({ success: false, error: 'Failed to remove device' });
  }
});

// @route POST /api/devices/readings  { heartRate?, spo2?, battery?, crash? }  - relayed by the phone
router.post('/readings', readingsLimiter, async (req, res) => {
  try {
    const t = req.tourist;
    if (!t.deviceId) return res.status(409).json({ success: false, error: 'Pair a device first.' });
    const { values, error } = parseVitals(req.body);
    if (error) return res.status(400).json({ success: false, error });

    const { reading, problems } = await recordReading(t, { ...values, source: t.device?.type === 'demo' ? 'demo' : 'phone' });
    res.status(201).json({
      success: true,
      data: {
        reading: { heartbeat: reading.heartbeat ?? null, spo2: reading.spo2 ?? null, battery: reading.battery ?? null, timestamp: reading.timestamp },
        alerts: problems.map((p) => p.kind),
      },
    });
  } catch (error) {
    console.error('Save reading error:', error);
    res.status(500).json({ success: false, error: 'Failed to save reading' });
  }
});

// @route GET /api/devices/readings?limit=  - newest first
router.get('/readings', async (req, res) => {
  try {
    const t = req.tourist;
    if (!t.deviceId) return res.json({ success: true, data: [] });
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 30, 1), 200);
    const data = await SensorData.find({ userId: t._id, deviceId: t.deviceId })
      .sort({ timestamp: -1 })
      .limit(limit)
      .select(READING_FIELDS)
      .lean();
    res.json({ success: true, data });
  } catch (error) {
    console.error('Get readings error:', error);
    res.status(500).json({ success: false, error: 'Failed to load readings' });
  }
});

export { router as deviceRoutes };
