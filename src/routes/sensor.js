// src/routes/sensor.js - readings sent by the wearable itself (e.g. an ESP32 band with Wi-Fi)
import express from "express";
import { protectAdmin } from "../middleware/auth.js";
import { parseLocation } from "../services/incidentService.js";
import SensorData from "../models/SensorData.js";
import Tourist from "../models/Tourist.js";
import { deviceKeyAccepted, parseVitals, recordReading } from "../services/sensorService.js";

const router = express.Router();

// @route POST /api/sensor/sensor-data
// @body  { deviceId, heartbeat|heartRate?, spo2?, battery?, crash?, gps?, accelerometer? }
// @auth  x-device-key header: the device's own key (shown when it was paired in the app) or SENSOR_API_KEY
router.post("/sensor-data", async (req, res) => {
  try {
    const { deviceId, accelerometer } = req.body;
    if (typeof deviceId !== "string" || !deviceId) {
      return res.status(400).json({ success: false, error: "deviceId is required" });
    }
    const { values, error } = parseVitals(req.body);
    if (error) return res.status(400).json({ success: false, error });

    const tourist = await Tourist.findOne({ deviceId }).select("+device.keyHash");
    if (!tourist) {
      return res.status(404).json({ success: false, error: "Tourist not found for this device ID" });
    }
    if (!deviceKeyAccepted(req.get("x-device-key"), tourist)) {
      return res.status(401).json({ success: false, error: "Invalid device key" });
    }

    const { problems } = await recordReading(tourist, {
      ...values,
      gps: parseLocation(req.body.gps),
      accelerometer,
      source: "device",
    });

    res.status(200).json({
      success: true,
      message: "Data processed successfully",
      emergencyTriggered: problems.length > 0,
      touristId: tourist._id,
    });
  } catch (err) {
    console.error("Sensor Route Error:", err.message);
    res.status(500).json({ success: false, error: "Internal Server Error" });
  }
});

// @route GET /api/sensor/tourist/:touristId?limit=
router.get("/tourist/:touristId", protectAdmin, async (req, res) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 500);
    const data = await SensorData.find({ userId: req.params.touristId }).sort({ timestamp: -1 }).limit(limit).lean();
    res.json({ success: true, data });
  } catch (err) {
    if (err.name === "CastError") return res.status(400).json({ success: false, error: "Invalid tourist id" });
    console.error("Get sensor data error:", err.message);
    res.status(500).json({ success: false, error: "Internal Server Error" });
  }
});

// @route GET /api/sensor/device/:deviceId/latest
router.get("/device/:deviceId/latest", protectAdmin, async (req, res) => {
  try {
    const data = await SensorData.findOne({ deviceId: req.params.deviceId }).sort({ timestamp: -1 }).lean();
    if (!data) return res.status(404).json({ success: false, error: "No data found" });
    res.json({ success: true, data });
  } catch (err) {
    console.error("Get latest data error:", err.message);
    res.status(500).json({ success: false, error: "Internal Server Error" });
  }
});

router.get("/test", (req, res) => {
  res.json({ success: true, message: "Sensor route is working!", timestamp: new Date().toISOString() });
});

export default router;
