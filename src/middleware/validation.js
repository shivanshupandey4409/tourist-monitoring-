import { body, validationResult } from 'express-validator';

// Runs the given validation chains and responds with 400 if any fail.
export const validate = (validations) => async (req, res, next) => {
    await Promise.all(validations.map((validation) => validation.run(req)));

    const errors = validationResult(req);
    if (errors.isEmpty()) return next();

    return res.status(400).json({
        success: false,
        error: errors.array()[0].msg,
        errors: errors.array()
    });
};

const email = () =>
    body('email')
        .isString().withMessage('Please provide a valid email')
        .trim()
        .toLowerCase()
        .isEmail().withMessage('Please provide a valid email');

// Must match the enum in models/Tourist.js
export const DOCUMENT_TYPES = ['passport', 'aadhaar', 'driving_license'];

export const validateTouristRegistration = [
    email(),
    body('password')
        .isString().isLength({ min: 6 })
        .withMessage('Password must be at least 6 characters long'),
    body('firstName').isString().trim().notEmpty().withMessage('First name is required'),
    body('lastName').isString().trim().notEmpty().withMessage('Last name is required'),
    body('dateOfBirth').isISO8601().withMessage('Please provide a valid date of birth'),
    body('nationality').isString().trim().notEmpty().withMessage('Nationality is required'),
    body('phoneNumber')
        .isString()
        .customSanitizer((v) => v.replace(/[\s-]/g, ''))
        .matches(/^\+?[1-9]\d{6,14}$/)
        .withMessage('Please provide a valid phone number'),
    body('documentType')
        .isString().trim().toLowerCase()
        .isIn(DOCUMENT_TYPES)
        .withMessage(`Document type must be one of: ${DOCUMENT_TYPES.join(', ')}`),
    body('documentNumber').isString().trim().notEmpty().withMessage('Document number is required'),
    body('checkInDate').optional().isISO8601().withMessage('Invalid check-in date'),
    body('checkOutDate').optional().isISO8601().withMessage('Invalid check-out date')
];

export const validateLogin = [
    email(),
    body('password').isString().notEmpty().withMessage('Password is required')
];

// Must match the enum in models/Tourist.js ('' = not provided)
export const BLOOD_GROUPS = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

const PHONE_PATTERN = /^\+?[1-9]\d{6,14}$/;
const stripPhone = (v) => (typeof v === 'string' ? v.replace(/[\s-]/g, '') : v);

export const validateProfileUpdate = [
    body('personalInfo.firstName').optional().isString().trim().notEmpty().withMessage('First name cannot be empty'),
    body('personalInfo.lastName').optional().isString().trim().notEmpty().withMessage('Last name cannot be empty'),
    body('personalInfo.phoneNumber')
        .optional()
        .isString()
        .customSanitizer(stripPhone)
        .matches(PHONE_PATTERN)
        .withMessage('Please provide a valid phone number'),
    body('emergencyContacts').optional().isArray({ max: 5 }).withMessage('Up to 5 emergency contacts allowed'),
    // Wildcards only match when emergencyContacts is sent, so these don't make the list mandatory
    body('emergencyContacts.*.name')
        .isString().trim().notEmpty().withMessage('Each emergency contact needs a name')
        .isLength({ max: 100 }).withMessage('Contact name is too long'),
    body('emergencyContacts.*.relationship').optional().isString().trim().isLength({ max: 50 }),
    body('emergencyContacts.*.phoneNumber')
        .isString().withMessage('Each emergency contact needs a phone number')
        .customSanitizer(stripPhone)
        .matches(PHONE_PATTERN)
        .withMessage('Emergency contact phone number is not valid'),
    body('healthInfo.bloodGroup')
        .optional()
        .isIn(BLOOD_GROUPS)
        .withMessage(`Blood group must be one of: ${BLOOD_GROUPS.filter(Boolean).join(', ')}`),
    body(['healthInfo.allergies', 'healthInfo.medications'])
        .optional()
        .isArray({ max: 20 }).withMessage('Up to 20 allergies / medications allowed'),
    body(['healthInfo.allergies.*', 'healthInfo.medications.*']).isString().trim().isLength({ max: 60 }),
    body('healthInfo.description').optional().isString().trim()
        .isLength({ max: 500 }).withMessage('Health notes can be at most 500 characters')
];

// Chat message from the tourist app or the dashboard: text and/or a shared location
export const validateChatMessage = [
    body('text')
        .optional({ values: 'null' })
        .isString().withMessage('Message must be text')
        .trim()
        .isLength({ max: 2000 }).withMessage('Message is too long (max 2000 characters)'),
    body('location').optional({ values: 'null' }).isObject().withMessage('Invalid location'),
    body('location.latitude')
        .if(body('location').exists({ values: 'null' }))
        .isFloat({ min: -90, max: 90 }).withMessage('Invalid latitude')
        .toFloat(),
    body('location.longitude')
        .if(body('location').exists({ values: 'null' }))
        .isFloat({ min: -180, max: 180 }).withMessage('Invalid longitude')
        .toFloat(),
    body().custom((value) => {
        const hasText = typeof value?.text === 'string' && value.text.trim().length > 0;
        if (!hasText && value?.location == null) throw new Error('Message cannot be empty');
        return true;
    })
];

// Location update validation. Coordinates are optional so a client can send a
// heartbeat (e.g. "tracking paused") without overwriting the stored location.
export const validateLocationUpdate = [
    body('latitude').optional().isFloat({ min: -90, max: 90 }).withMessage('Invalid latitude').toFloat(),
    body('longitude').optional().isFloat({ min: -180, max: 180 }).withMessage('Invalid longitude').toFloat(),
    body('accuracy').optional({ values: 'null' }).isFloat({ min: 0 }).withMessage('Invalid accuracy value').toFloat(),
    body('address').optional().isString().trim(),
    body('trackingActive').optional().isBoolean().toBoolean(),
    body().custom((value) => {
        const hasLat = value?.latitude !== undefined;
        const hasLng = value?.longitude !== undefined;
        if (hasLat !== hasLng) throw new Error('latitude and longitude must be provided together');
        return true;
    })
];

export const GEOFENCE_LEVELS = ['safe', 'caution', 'danger'];

export const validateGeofence = [
    body('name').isString().trim().notEmpty().withMessage('Zone name is required'),
    body('latitude').isFloat({ min: -90, max: 90 }).withMessage('Invalid latitude').toFloat(),
    body('longitude').isFloat({ min: -180, max: 180 }).withMessage('Invalid longitude').toFloat(),
    body('radius').isFloat({ min: 1, max: 100000 }).withMessage('Radius must be between 1 and 100000 meters').toFloat(),
    body('dangerLevel').isIn(GEOFENCE_LEVELS).withMessage(`Danger level must be one of: ${GEOFENCE_LEVELS.join(', ')}`)
];

export const validateIncidentReport = [
    body('type').isString().trim().notEmpty().withMessage('Incident type is required'),
    body('latitude').isFloat({ min: -90, max: 90 }).withMessage('Invalid latitude').toFloat(),
    body('longitude').isFloat({ min: -180, max: 180 }).withMessage('Invalid longitude').toFloat(),
    body('description').optional().isString().trim().isLength({ max: 500 }),
    body('fenceId').optional().isMongoId().withMessage('Invalid geofence id')
];

export const validateReview = [
    body('attractionId').isMongoId().withMessage('Invalid attraction ID'),
    body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
    body('title').isString().trim().notEmpty().withMessage('Review title is required'),
    body('content').isString().trim().isLength({ min: 10 }).withMessage('Review content must be at least 10 characters long'),
    body('visitDate').isISO8601().withMessage('Please provide a valid date')
];
