import cors from 'cors';
import 'dotenv/config';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'path';
import { fileURLToPath } from 'url';

import { initializeServer } from './config/initialize.js';
import errorHandler from './middleware/error.js';

// Route imports
import { adminRoutes } from './routes/admin.js';
import attractionRoutes from './routes/attraction.js';
import authRoutes from './routes/auth.js';
import { touristChatRoutes } from './routes/chat.js';
import { deviceRoutes } from './routes/devices.js';
import { emergencyRoutes } from './routes/emergency.js';
import { geofenceRoutes } from './routes/geofence.js';
import incidentRoutes from './routes/incidents.js';
import { kycRoutes } from './routes/kyc.js';
import { locationRoutes } from './routes/location.js';
import sensorRoutes from './routes/sensor.js';
import touristRoutes from './routes/tourist.js';

const app = express();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isProd = process.env.NODE_ENV === 'production';

// Behind ngrok / a reverse proxy, trust X-Forwarded-For so rate limiting sees real client IPs
app.set('trust proxy', 1);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cors(process.env.FRONTEND_URL ? { origin: process.env.FRONTEND_URL.split(',') } : undefined));

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        // unpkg.com serves Leaflet's marker icons
        "img-src": ["'self'", "data:", "*.tile.openstreetmap.org", "unpkg.com"],
        "script-src": ["'self'", "unpkg.com", "cdn.jsdelivr.net"],
        "style-src": ["'self'", "'unsafe-inline'", "unpkg.com", "cdnjs.cloudflare.com"],
        "font-src": ["'self'", "data:", "cdnjs.cloudflare.com"],
        // 'self' covers same-origin websocket for Socket.IO; jsdelivr serves Chart.js source maps
        "connect-src": ["'self'", "cdn.jsdelivr.net"],
      },
    },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  })
);

app.use(morgan(isProd ? 'combined' : 'dev'));

// Serve frontend static files
app.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: isProd ? '1h' : 0 }));

// Brute-force protection for login/registration
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isProd ? 20 : 200,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, error: 'Too many attempts, please try again later.' },
});
app.use(['/api/auth/login', '/api/auth/register', '/api/admin/login'], authLimiter);

// Health check (both paths, some clients/tests use /api/health)
const health = (req, res) => res.status(200).json({ success: true, message: 'Server is healthy' });
app.get('/health', health);
app.get('/api/health', health);

// Mount API routes
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/emergency', emergencyRoutes);
app.use('/api/location', locationRoutes);
app.use('/api/kyc', kycRoutes);
app.use('/api/tourists', touristRoutes);
app.use('/api/attractions', attractionRoutes);
app.use('/api/geofences', geofenceRoutes);
app.use('/api/incidents', incidentRoutes);
app.use('/api/sensor', sensorRoutes);
app.use('/api/chat', touristChatRoutes);
app.use('/api/devices', deviceRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, error: 'Route not found' });
});

app.use(errorHandler);

if (process.env.NODE_ENV !== 'test') {
  initializeServer(app).catch((error) => {
    console.error('Failed to start server:', error);
    process.exit(1);
  });
}

export default app;
