import express from "express";
import { protect } from "../middleware/auth.js";
import Incident from "../models/Incident.js";
import { postSystemMessage } from "../services/chatService.js";
import {
  adjustSafetyScore,
  createIncidentForTourist,
  fullName,
  OPEN_INCIDENT_STATUSES,
  parseLocation,
} from "../services/incidentService.js";
import { emitSafe } from "../socket/socket.js";

const router = express.Router();

/**
 * @desc    Trigger emergency panic button
 * @route   POST /api/emergency/panic
 * @body    { reason?, location?: {latitude, longitude} | GeoJSON Point }
 * @access  Private
 */
router.post("/panic", protect, async (req, res) => {
  try {
    const reason =
      typeof req.body.reason === "string" && req.body.reason.trim()
        ? req.body.reason.trim()
        : "Panic button pressed";
    const location = parseLocation(req.body.location);

    // Store the fresh location the phone sent, if any
    const extraSet = { status: "emergency" };
    if (location) {
      extraSet.currentLocation = {
        coordinates: location,
        timestamp: "$$NOW",
        address: null, // old address no longer matches the new coordinates
        accuracy: Number.isFinite(Number(req.body.location?.accuracy))
          ? Number(req.body.location.accuracy)
          : null,
      };
    }

    const tourist = await adjustSafetyScore(req.tourist._id, -30, extraSet);
    if (!tourist) {
      return res.status(404).json({ success: false, error: "Tourist not found" });
    }

    const incident = await createIncidentForTourist(tourist, {
      type: "Panic Button",
      severity: "Critical",
      description: reason,
      location,
    });

    // Starts/continues the tourist's chat with the control room (already "read": they just pressed it)
    await postSystemMessage(
      tourist,
      `🚨 SOS alert sent (${incident.incidentId}). The control room has been alerted and can reply here.`,
      { alreadyRead: true }
    );

    // Kept for backwards compatibility with existing listeners
    emitSafe("emergency-notification", {
      touristId: tourist._id,
      incidentId: incident._id,
      name: fullName(tourist),
      location: tourist.currentLocation,
      phone: tourist.personalInfo.phoneNumber,
      emergencyContacts: tourist.emergencyContacts,
      reason,
      timestamp: new Date(),
    });

    console.log(`🚨 EMERGENCY ALERT: ${fullName(tourist)} activated panic button (${incident.incidentId})`);

    res.status(200).json({
      success: true,
      message: "Emergency alert activated! Help is on the way.",
      data: {
        incidentId: incident.incidentId,
        location: tourist.currentLocation,
        tourist: {
          id: tourist._id,
          name: fullName(tourist),
          phone: tourist.personalInfo.phoneNumber,
        },
        emergencyContacts: tourist.emergencyContacts,
        reason,
      },
    });
  } catch (error) {
    console.error("Emergency panic error:", error);
    res.status(500).json({ success: false, error: "Failed to activate emergency alert" });
  }
});

/**
 * @desc    Tourist marks themselves safe again
 * @route   POST /api/emergency/resolve
 * @access  Private
 */
router.post("/resolve", protect, async (req, res) => {
  try {
    const tourist = await adjustSafetyScore(req.tourist._id, 20, { status: "active" });
    if (!tourist) {
      return res.status(404).json({ success: false, error: "Tourist not found" });
    }

    // Close the tourist's open panic incidents
    await Incident.updateMany(
      { touristId: tourist._id, type: "Panic Button", status: { $in: OPEN_INCIDENT_STATUSES } },
      { $set: { status: "Resolved", resolvedAt: new Date(), resolution: "Marked safe by tourist" } }
    );

    emitSafe("emergency-resolved", {
      touristId: tourist._id,
      name: fullName(tourist),
      timestamp: new Date(),
    });

    res.status(200).json({
      success: true,
      message: "Emergency status resolved",
      data: { status: tourist.status, safetyScore: tourist.safetyScore },
    });
  } catch (error) {
    console.error("Emergency resolve error:", error);
    res.status(500).json({ success: false, error: "Failed to resolve emergency status" });
  }
});

/**
 * @desc    Get emergency status
 * @route   GET /api/emergency/status
 * @access  Private
 */
router.get("/status", protect, (req, res) => {
  const { status, safetyScore, riskLevel, lastActiveAt } = req.tourist;
  res.status(200).json({
    success: true,
    data: { status, safetyScore, riskLevel, lastActive: lastActiveAt },
  });
});

export { router as emergencyRoutes };
