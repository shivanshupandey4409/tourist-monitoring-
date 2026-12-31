import express from 'express';
import { protectAdmin } from '../middleware/auth.js';
import Tourist from '../models/Tourist.js';

const router = express.Router();

// Tourist records contain personal and KYC data - admin only.
router.use(protectAdmin);

// Fields safe to return in a list (no password, no KYC document numbers)
const LIST_FIELDS = 'digitalId email personalInfo status safetyScore riskLevel lastActiveAt currentLocation trackingActive createdAt';

// @route GET /api/tourists/count
router.get('/count', async (req, res) => {
  try {
    const count = await Tourist.estimatedDocumentCount();
    res.json({ success: true, count });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to fetch count' });
  }
});

// @route GET /api/tourists?page=&limit=
router.get('/', async (req, res) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 500);
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const [tourists, total] = await Promise.all([
      Tourist.find({}, LIST_FIELDS).sort({ lastActiveAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Tourist.estimatedDocumentCount()
    ]);
    res.json({ success: true, data: tourists, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to fetch tourists' });
  }
});

export default router;
