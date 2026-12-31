import express from 'express';
import { signTouristToken } from '../config/jwt.js';
import { protect } from '../middleware/auth.js';
import {
  validate,
  validateLogin,
  validateProfileUpdate,
  validateTouristRegistration
} from '../middleware/validation.js';
import Tourist from '../models/Tourist.js';

const router = express.Router();

const touristSummary = (tourist) => ({
  id: tourist._id,
  digitalId: tourist.digitalId,
  email: tourist.email,
  personalInfo: tourist.personalInfo
});

// @route   GET /api/auth/test
router.get('/test', (req, res) => {
  res.json({ message: 'Auth route is working' });
});

// @desc    Register a tourist
// @route   POST /api/auth/register
// @access  Public
router.post('/register', validate(validateTouristRegistration), async (req, res) => {
  try {
    const {
      email, password, firstName, lastName, dateOfBirth, nationality,
      phoneNumber, documentType, documentNumber, checkInDate, checkOutDate
    } = req.body;

    if (await Tourist.exists({ email })) {
      return res.status(400).json({ success: false, error: 'Tourist with this email already exists' });
    }

    const tourist = await Tourist.create({
      email,
      password,
      personalInfo: {
        firstName,
        lastName,
        dateOfBirth: new Date(dateOfBirth),
        nationality,
        phoneNumber
      },
      kycDetails: { documentType, documentNumber },
      tripDetails: {
        checkInDate: checkInDate ? new Date(checkInDate) : new Date(),
        checkOutDate: checkOutDate ? new Date(checkOutDate) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      }
    });

    res.status(201).json({
      success: true,
      message: 'Tourist registered successfully',
      data: { token: signTouristToken(tourist._id), tourist: touristSummary(tourist) }
    });
  } catch (error) {
    console.error('Register error:', error);

    if (error.name === 'ValidationError') {
      const details = Object.values(error.errors).map((err) => err.message);
      return res.status(400).json({ success: false, error: details[0] || 'Validation Error', details });
    }
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern || {})[0] || 'field';
      return res.status(400).json({ success: false, error: `A tourist with this ${field} already exists` });
    }
    res.status(500).json({
      success: false,
      error: 'Server error during registration',
      message: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// @desc    Login tourist
// @route   POST /api/auth/login
// @access  Public
router.post('/login', validate(validateLogin), async (req, res) => {
  try {
    const { email, password } = req.body;

    const tourist = await Tourist.findOne({ email }).select('+password');
    if (!tourist || !(await tourist.comparePassword(password))) {
      return res.status(401).json({ success: false, error: 'Invalid email or password' });
    }

    tourist.lastActiveAt = new Date();
    await tourist.save({ validateModifiedOnly: true });

    res.json({
      success: true,
      message: 'Login successful',
      data: { token: signTouristToken(tourist._id), tourist: touristSummary(tourist) }
    });
  } catch (error) {
    console.error('Login error:', error.message);
    res.status(500).json({ success: false, error: 'Server error during login' });
  }
});

// @desc    Get logged-in tourist's profile
// @route   GET /api/auth/profile
// @access  Private
router.get('/profile', protect, (req, res) => {
  // protect already loaded the tourist (without password)
  res.status(200).json({ success: true, data: req.tourist });
});

// @desc    Update logged-in tourist's profile (name, phone, emergency contacts, health info)
// @route   PUT /api/auth/profile
// @access  Private
router.put('/profile', protect, validate(validateProfileUpdate), async (req, res) => {
  try {
    const { personalInfo = {}, emergencyContacts, healthInfo } = req.body;
    const update = {};

    // Only whitelisted fields can be changed - email, KYC, status, score etc. are not user-editable.
    for (const key of ['firstName', 'lastName', 'phoneNumber']) {
      if (personalInfo[key] !== undefined) update[`personalInfo.${key}`] = personalInfo[key];
    }
    if (Array.isArray(emergencyContacts)) {
      update.emergencyContacts = emergencyContacts.map(({ name, relationship, phoneNumber }) => ({
        name, relationship, phoneNumber
      }));
    }
    if (healthInfo && typeof healthInfo === 'object') {
      if (healthInfo.hasHealthCondition !== undefined) update['healthInfo.hasHealthCondition'] = !!healthInfo.hasHealthCondition;
      if (typeof healthInfo.description === 'string') update['healthInfo.description'] = healthInfo.description;
      if (typeof healthInfo.bloodGroup === 'string') update['healthInfo.bloodGroup'] = healthInfo.bloodGroup;
      for (const key of ['allergies', 'medications']) {
        if (Array.isArray(healthInfo[key])) update[`healthInfo.${key}`] = healthInfo[key].filter(Boolean);
      }
    }

    const tourist = await Tourist.findByIdAndUpdate(req.tourist._id, { $set: update }, {
      new: true,
      runValidators: true
    });

    res.json({ success: true, message: 'Profile updated', data: tourist });
  } catch (error) {
    if (error.name === 'ValidationError') {
      return res.status(400).json({ success: false, error: Object.values(error.errors)[0]?.message });
    }
    console.error('Profile update error:', error);
    res.status(500).json({ success: false, error: 'Failed to update profile' });
  }
});

export default router;
