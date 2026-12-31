// middleware/auth.js
import { verifyToken } from '../config/jwt.js';
import Tourist from '../models/Tourist.js';

const unauthorized = (res) =>
  res.status(401).json({ success: false, error: 'Not authorized to access this route' });

const getBearerToken = (req) => {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7).trim();
  return null;
};

const decode = (req) => {
  const token = getBearerToken(req);
  if (!token) return null;
  try {
    return verifyToken(token);
  } catch {
    return null;
  }
};

// Tourist-only routes. Sets req.tourist.
export const protect = async (req, res, next) => {
  const decoded = decode(req);
  if (!decoded || decoded.role === 'admin') return unauthorized(res);

  try {
    req.tourist = await Tourist.findById(decoded.id).select('-password');
  } catch {
    return unauthorized(res);
  }
  if (!req.tourist) return unauthorized(res);
  next();
};

// Admin-only routes. Sets req.admin.
export const protectAdmin = (req, res, next) => {
  const decoded = decode(req);
  if (!decoded) return unauthorized(res);
  if (decoded.role !== 'admin') {
    return res.status(403).json({ success: false, error: 'Admin access required' });
  }
  req.admin = { username: decoded.id };
  next();
};

// Routes usable by either a logged-in tourist or an admin (e.g. reading geofences).
export const protectAny = async (req, res, next) => {
  const decoded = decode(req);
  if (!decoded) return unauthorized(res);
  if (decoded.role === 'admin') {
    req.admin = { username: decoded.id };
    return next();
  }
  return protect(req, res, next);
};
