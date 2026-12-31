import crypto from 'crypto';
import express from 'express';
import { signAdminToken } from '../config/jwt.js';
import { protectAdmin } from '../middleware/auth.js';
import Incident from '../models/Incident.js';
import KYCVerification from '../models/KYCVerification.js';
import SensorData from '../models/SensorData.js';
import Tourist from '../models/Tourist.js';
import { countUnread, isObjectId, postSystemMessage, TOURIST_CHAT_FIELDS } from '../services/chatService.js';
import { OPEN_INCIDENT_STATUSES } from '../services/incidentService.js';
import { emitSafe } from '../socket/socket.js';
import { adminChatRoutes } from './chat.js';

const router = express.Router();
const DAY_MS = 24 * 60 * 60 * 1000;

// Only the last 4 characters of an ID document number ever leave the server
const maskDocumentNumber = (value) => {
    const str = String(value || '');
    return str.length > 4 ? `${'•'.repeat(str.length - 4)}${str.slice(-4)}` : str;
};

// What the tourist sees in their chat when the control room changes an incident's status
const STATUS_NOTICES = {
    'Acknowledged': (type) => `The control room has seen your ${type} alert.`,
    'In Progress': (type) => `The control room is working on your ${type} alert.`,
    'Resolved': (type) => `Your ${type} alert has been marked as resolved.`,
    'Closed': (type) => `Your ${type} alert has been closed.`,
    'False Alarm': (type) => `Your ${type} alert was closed as a false alarm. Reply here if you still need help.`
};

const safeEqual = (a, b) => {
    const bufA = Buffer.from(String(a));
    const bufB = Buffer.from(String(b));
    return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
};

const getAdminCredentials = () => {
    const username = process.env.ADMIN_USERNAME;
    const password = process.env.ADMIN_PASSWORD;
    if (username && password) return { username, password };
    if (process.env.NODE_ENV === 'production') return null; // no default admin in production
    return { username: 'admin', password: 'admin123' };
};

// @route POST /api/admin/login
router.post('/login', (req, res) => {
    const { username, password } = req.body || {};
    const creds = getAdminCredentials();

    if (!creds) {
        return res.status(503).json({ success: false, error: 'Admin login is not configured' });
    }
    if (typeof username !== 'string' || typeof password !== 'string' ||
        !safeEqual(username, creds.username) || !safeEqual(password, creds.password)) {
        return res.status(401).json({ success: false, error: 'Invalid credentials' });
    }

    res.json({ success: true, data: { token: signAdminToken(creds.username) } });
});

// Everything below requires an admin token
router.use(protectAdmin);

// @route GET /api/admin/dashboard/stats
router.get('/dashboard/stats', async (req, res) => {
    try {
        const since = new Date(Date.now() - DAY_MS);
        const [totalTourists, activeTourists, openIncidents, touristsInEmergency, highRiskTourists, recentAlerts] =
            await Promise.all([
                Tourist.estimatedDocumentCount(),
                Tourist.countDocuments({ lastActiveAt: { $gte: since } }),
                Incident.countDocuments({ status: { $in: OPEN_INCIDENT_STATUSES } }),
                Tourist.countDocuments({ status: 'emergency' }),
                Tourist.countDocuments({ riskLevel: 'high' }),
                Incident.find({ createdAt: { $gte: since } })
                    .populate('touristId', 'personalInfo.firstName personalInfo.lastName')
                    .sort({ createdAt: -1 })
                    .limit(10)
                    .lean()
            ]);

        res.json({
            success: true,
            data: {
                totalTourists,
                activeTourists,
                emergencyAlerts: openIncidents,
                touristsInEmergency,
                highRiskAreas: highRiskTourists,
                recentAlerts
            }
        });
    } catch (error) {
        console.error('Stats error:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch stats' });
    }
});

// @route GET /api/admin/tourists?page=&limit=&status=&riskLevel=
router.get('/tourists', async (req, res) => {
    try {
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 500, 1), 1000);
        const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
        const filter = {};
        if (typeof req.query.status === 'string') filter.status = req.query.status;
        if (typeof req.query.riskLevel === 'string') filter.riskLevel = req.query.riskLevel.toLowerCase();

        const [tourists, total] = await Promise.all([
            Tourist.find(filter, 'digitalId email personalInfo status safetyScore lastActiveAt riskLevel currentLocation trackingActive')
                .sort({ lastActiveAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),
            Tourist.countDocuments(filter)
        ]);

        res.json({ success: true, data: tourists, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
    } catch (error) {
        console.error('Tourists error:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch tourists' });
    }
});

// @route GET /api/admin/tourists/:id  - full profile for the tourist detail page
router.get('/tourists/:id', async (req, res) => {
    try {
        if (!isObjectId(req.params.id)) return res.status(404).json({ success: false, error: 'Tourist not found' });

        const tourist = await Tourist.findById(req.params.id).select('-password').lean();
        if (!tourist) return res.status(404).json({ success: false, error: 'Tourist not found' });

        const [incidents, incidentTotal, openIncidents, kyc, sensorHistory, unreadMessages] = await Promise.all([
            Incident.find({ touristId: tourist._id })
                .select('incidentId type severity status description createdAt resolvedAt assignedTo resolution location')
                .sort({ createdAt: -1 })
                .limit(20)
                .lean(),
            Incident.countDocuments({ touristId: tourist._id }),
            Incident.countDocuments({ touristId: tourist._id, status: { $in: OPEN_INCIDENT_STATUSES } }),
            KYCVerification.findOne({ touristId: tourist._id }, 'overallStatus riskScore blockchainRecord.transactionHash updatedAt').lean(),
            // Recent wearable readings (current device) for the vitals card and its trend lines
            tourist.deviceId
                ? SensorData.find({ userId: tourist._id, deviceId: tourist.deviceId })
                    .select('heartbeat spo2 battery crash emergencyTriggered timestamp')
                    .sort({ timestamp: -1 })
                    .limit(30)
                    .lean()
                : [],
            countUnread(tourist._id, 'admin')
        ]);

        tourist.kycDetails = { ...tourist.kycDetails, documentNumber: maskDocumentNumber(tourist.kycDetails?.documentNumber) };
        sensorHistory.reverse(); // oldest first, for drawing
        const latestSensor = sensorHistory[sensorHistory.length - 1] || null;

        res.json({
            success: true,
            data: { tourist, incidents, incidentTotal, openIncidents, kyc, latestSensor, sensorHistory, unreadMessages }
        });
    } catch (error) {
        console.error('Tourist profile error:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch tourist profile' });
    }
});

// Chat with tourists: /api/admin/chats...
router.use('/chats', adminChatRoutes);

// @route GET /api/admin/incidents?status=open|all|<status>&limit=
router.get('/incidents', async (req, res) => {
    try {
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 200);
        const status = typeof req.query.status === 'string' ? req.query.status : 'open';
        const filter = {};
        if (status === 'open') filter.status = { $in: OPEN_INCIDENT_STATUSES };
        else if (status !== 'all') filter.status = status;

        const incidents = await Incident.find(filter)
            .populate('touristId', 'personalInfo.firstName personalInfo.lastName personalInfo.phoneNumber digitalId')
            .sort({ priority: 1, createdAt: -1 })
            .limit(limit)
            .lean();

        res.json({ success: true, data: incidents });
    } catch (error) {
        console.error('Incidents error:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch incidents' });
    }
});

// @route PATCH /api/admin/incidents/:id  { status, resolution?, assignedTo? }
router.patch('/incidents/:id', async (req, res) => {
    try {
        const allowed = Incident.schema.path('status').enumValues;
        const { status, resolution, assignedTo } = req.body || {};
        if (status !== undefined && !allowed.includes(status)) {
            return res.status(400).json({ success: false, error: `Status must be one of: ${allowed.join(', ')}` });
        }

        const incident = await Incident.findById(req.params.id);
        if (!incident) return res.status(404).json({ success: false, error: 'Incident not found' });

        const statusChanged = Boolean(status) && status !== incident.status;
        if (status) {
            if (incident.status === 'New' && status !== 'New' && incident.responseTime == null) {
                incident.responseTime = Math.round((Date.now() - incident.createdAt.getTime()) / 60000);
            }
            incident.status = status;
            if (['Resolved', 'Closed', 'False Alarm'].includes(status)) incident.resolvedAt = new Date();
        }
        if (typeof resolution === 'string') incident.resolution = resolution;
        if (typeof assignedTo === 'string') incident.assignedTo = assignedTo;
        await incident.save();

        // Once a tourist has no open incidents left, take them out of emergency status
        if (status && !OPEN_INCIDENT_STATUSES.includes(status)) {
            const stillOpen = await Incident.exists({ touristId: incident.touristId, status: { $in: OPEN_INCIDENT_STATUSES } });
            if (!stillOpen) {
                await Tourist.updateOne({ _id: incident.touristId, status: 'emergency' }, { $set: { status: 'active' } });
            }
        }

        // Let the tourist know in their chat that someone is handling their alert
        if (statusChanged && STATUS_NOTICES[status]) {
            const tourist = await Tourist.findById(incident.touristId, TOURIST_CHAT_FIELDS).lean();
            if (tourist) await postSystemMessage(tourist, STATUS_NOTICES[status](incident.type));
        }

        emitSafe('incident-updated', { incident });
        res.json({ success: true, data: incident });
    } catch (error) {
        if (error.name === 'CastError') return res.status(404).json({ success: false, error: 'Incident not found' });
        console.error('Incident update error:', error);
        res.status(500).json({ success: false, error: 'Failed to update incident' });
    }
});

// @route GET /api/admin/analytics  - data for the Analytics page charts
router.get('/analytics', async (req, res) => {
    try {
        const days = 14;
        // Everything in UTC so the keys match $dateToString (which is UTC)
        const start = new Date();
        start.setUTCHours(0, 0, 0, 0);
        start.setUTCDate(start.getUTCDate() - (days - 1));

        const [perDay, riskDistribution, byType] = await Promise.all([
            Incident.aggregate([
                { $match: { createdAt: { $gte: start } } },
                { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } }
            ]),
            Tourist.aggregate([{ $group: { _id: '$riskLevel', count: { $sum: 1 } } }]),
            Incident.aggregate([
                { $match: { createdAt: { $gte: start } } },
                { $group: { _id: '$type', count: { $sum: 1 } } },
                { $sort: { count: -1 } }
            ])
        ]);

        // Fill days with no incidents so the chart has a continuous x-axis
        const counts = Object.fromEntries(perDay.map((d) => [d._id, d.count]));
        const trend = [];
        for (let i = 0; i < days; i++) {
            const d = new Date(start.getTime() + i * DAY_MS);
            const key = d.toISOString().slice(0, 10);
            trend.push({ date: key, count: counts[key] || 0 });
        }

        const risk = { low: 0, medium: 0, high: 0 };
        riskDistribution.forEach((r) => { if (r._id in risk) risk[r._id] = r.count; });

        res.json({
            success: true,
            data: {
                incidentTrend: trend,
                riskDistribution: risk,
                incidentsByType: byType.map((t) => ({ type: t._id, count: t.count }))
            }
        });
    } catch (error) {
        console.error('Analytics error:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch analytics' });
    }
});

export { router as adminRoutes };
