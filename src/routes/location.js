import express from 'express';
import { protect } from '../middleware/auth.js';
import { validate, validateLocationUpdate } from '../middleware/validation.js';
import Tourist from '../models/Tourist.js';

const router = express.Router();

// @desc    Update tourist location and/or tracking state
// @route   POST /api/location/update
// @body    { latitude?, longitude?, accuracy?, address?, trackingActive? }
// @access  Private
router.post('/update', protect, validate(validateLocationUpdate), async (req, res) => {
  try {
    const { latitude, longitude, accuracy, address, trackingActive } = req.body;
    const update = { lastActiveAt: new Date() };

    // Only overwrite the stored location when coordinates are actually sent
    if (latitude !== undefined && longitude !== undefined) {
      update.currentLocation = {
        coordinates: { latitude, longitude },
        accuracy: accuracy ?? null,
        address,
        timestamp: new Date()
      };
    }
    if (trackingActive !== undefined) update.trackingActive = trackingActive;

    const tourist = await Tourist.findByIdAndUpdate(req.tourist._id, { $set: update }, { new: true });

    res.json({
      success: true,
      message: 'Location updated successfully',
      data: { location: tourist.currentLocation, trackingActive: tourist.trackingActive }
    });
  } catch (error) {
    console.error('Location update error:', error.message);
    res.status(500).json({ success: false, error: 'Failed to update location' });
  }
});

// @desc    Get location history
// @route   GET /api/location/history
// @access  Private
// NOTE: only the latest location is stored for now, so history has at most one entry.
router.get('/history', protect, (req, res) => {
  const loc = req.tourist.currentLocation;
  const data = loc?.coordinates?.latitude != null ? [loc] : [];
  res.json({ success: true, data });
});

export { router as locationRoutes };
