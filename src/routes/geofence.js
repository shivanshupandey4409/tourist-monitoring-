import express from 'express';
import { protectAdmin, protectAny } from '../middleware/auth.js';
import { validate, validateGeofence } from '../middleware/validation.js';
import Geofence from '../models/Geofence.js';
import { emitPublic } from '../socket/socket.js';

// Tells every connected app/dashboard to reload geofences (no zone data is sent over the socket)
const notifyChanged = (action, id) => emitPublic('geofences-updated', { action, id: String(id), at: Date.now() });

const router = express.Router();

const toDoc = ({ name, latitude, longitude, radius, dangerLevel }) => ({
    name,
    location: { type: 'Point', coordinates: [longitude, latitude] }, // MongoDB uses [lng, lat]
    radius,
    dangerLevel
});

const handleError = (res, error, action) => {
    if (error.name === 'CastError') return res.status(404).json({ success: false, error: 'Geofence not found' });
    if (error.name === 'ValidationError') {
        return res.status(400).json({ success: false, error: Object.values(error.errors)[0]?.message });
    }
    console.error(`Error ${action} geofence:`, error);
    res.status(500).json({ success: false, error: 'Server Error' });
};

// @desc    Get all Geofence Zones (tourist app + dashboard)
// @route   GET /api/geofences
router.get('/', protectAny, async (req, res) => {
    try {
        const geofences = await Geofence.find().sort({ createdAt: -1 }).lean();
        res.status(200).json({ success: true, data: geofences });
    } catch (error) {
        handleError(res, error, 'fetching');
    }
});

// @desc    Create a new Geofence Zone
// @route   POST /api/geofences
router.post('/', protectAdmin, validate(validateGeofence), async (req, res) => {
    try {
        const geofence = await Geofence.create(toDoc(req.body));
        notifyChanged('created', geofence._id);
        res.status(201).json({ success: true, data: geofence });
    } catch (error) {
        handleError(res, error, 'creating');
    }
});

// @desc    Update a Geofence Zone
// @route   PUT /api/geofences/:id
router.put('/:id', protectAdmin, validate(validateGeofence), async (req, res) => {
    try {
        const geofence = await Geofence.findByIdAndUpdate(req.params.id, toDoc(req.body), {
            new: true,
            runValidators: true
        });
        if (!geofence) return res.status(404).json({ success: false, error: 'Geofence not found' });
        notifyChanged('updated', geofence._id);
        res.status(200).json({ success: true, data: geofence });
    } catch (error) {
        handleError(res, error, 'updating');
    }
});

// @desc    Delete a Geofence Zone
// @route   DELETE /api/geofences/:id
router.delete('/:id', protectAdmin, async (req, res) => {
    try {
        const geofence = await Geofence.findByIdAndDelete(req.params.id);
        if (!geofence) return res.status(404).json({ success: false, error: 'Geofence not found' });
        notifyChanged('deleted', geofence._id);
        res.status(200).json({ success: true, data: {} });
    } catch (error) {
        handleError(res, error, 'deleting');
    }
});

export { router as geofenceRoutes };
