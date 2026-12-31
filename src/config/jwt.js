import jwt from 'jsonwebtoken';

const DEV_FALLBACK_SECRET = 'dev_only_insecure_secret';
let warned = false;

// Single source of truth for the JWT secret. In production a missing secret is fatal;
// in development we fall back to a fixed value (with a one-time warning) so the app still runs.
export const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set in production');
  }
  if (!warned) {
    console.warn('⚠️  JWT_SECRET is not set - using an insecure development secret');
    warned = true;
  }
  return DEV_FALLBACK_SECRET;
};

export const signTouristToken = (touristId) =>
  jwt.sign({ id: touristId, role: 'tourist' }, getJwtSecret(), {
    expiresIn: process.env.JWT_EXPIRE || '7d',
  });

export const signAdminToken = (username) =>
  jwt.sign({ id: username, role: 'admin' }, getJwtSecret(), { expiresIn: '8h' });

export const verifyToken = (token) => jwt.verify(token, getJwtSecret());
