import mongoose from "mongoose";

// One reading from a tourist's wearable (smart band / watch / ESP32).
// Readings arrive straight from a Wi-Fi device, or are relayed by the tourist's phone over Bluetooth.
const SensorDataSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Tourist",
    required: true
  },
  deviceId: {
    type: String,
    required: true
  },
  // Not required: some devices only measure blood oxygen
  heartbeat: {
    type: Number,
    // Wide bounds on purpose: abnormal readings are exactly the ones that must be stored
    min: 0,
    max: 300
  },
  // Blood oxygen saturation (SpO2), percent
  spo2: {
    type: Number,
    min: 0,
    max: 100
  },
  battery: {
    type: Number,
    min: 0,
    max: 100
  },
  crash: {
    type: Boolean,
    required: true,
    default: false
  },
  accelerometer: {
    x: Number,
    y: Number,
    z: Number
  },
  gps: {
    latitude: Number,
    longitude: Number,
    accuracy: Number
  },
  // device = sent by the wearable itself, phone = relayed by the app, demo = simulated in the app
  source: {
    type: String,
    enum: ["device", "phone", "demo"],
    default: "device"
  },
  emergencyTriggered: {
    type: Boolean,
    default: false
  },
  timestamp: {
    type: Date,
    default: Date.now
  },
});

SensorDataSchema.pre("validate", function (next) {
  if (this.heartbeat == null && this.spo2 == null && !this.crash) {
    this.invalidate("heartbeat", "A reading needs a heart rate, an oxygen level or a crash flag");
  }
  next();
});

// Index for faster queries
SensorDataSchema.index({ userId: 1, timestamp: -1 });
SensorDataSchema.index({ deviceId: 1, timestamp: -1 });

export default mongoose.model("SensorData", SensorDataSchema);
