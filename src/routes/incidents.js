import express from "express";
import * as incidentController from "../controllers/incidentController.js";
import { protect, protectAdmin } from "../middleware/auth.js";
import { validate, validateIncidentReport } from "../middleware/validation.js";

const router = express.Router();

// Tourist app reports an incident (e.g. geofence breach)
router.post("/", protect, validate(validateIncidentReport), incidentController.reportIncident);

// Admin management
router.get("/", protectAdmin, incidentController.getIncidents);
router.get("/:id", protectAdmin, incidentController.getIncidentById);
router.delete("/:id", protectAdmin, incidentController.deleteIncident);

export default router;
