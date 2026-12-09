const rateLimit = require('express-rate-limit');
const xss = require('xss');

/**
 * Recursively strips MongoDB operators ($...) and dotted keys from objects/arrays in-place.
 */
const stripMongoOperators = (target) => {
  if (!target || typeof target !== 'object') return target;

  if (Array.isArray(target)) {
    for (let i = 0; i < target.length; i += 1) {
      target[i] = stripMongoOperators(target[i]);
    }
    return target;
  }

  for (const key of Object.keys(target)) {
    if (key.startsWith('$') || key.includes('.')) {
      delete target[key];
    } else {
      target[key] = stripMongoOperators(target[key]);
    }
  }
  return target;
};

const SENSITIVE_PASSWORD_KEYS = new Set(['password', 'currentPassword', 'newPassword']);

/**
 * Recursively sanitizes string values against XSS payloads in-place,
 * skipping password fields so special characters are not altered before hashing.
 */
const sanitizeStrings = (target, currentKey = '') => {
  if (typeof target === 'string') {
    return SENSITIVE_PASSWORD_KEYS.has(currentKey) ? target : xss(target);
  }
  if (!target || typeof target !== 'object') return target;

  if (Array.isArray(target)) {
    for (let i = 0; i < target.length; i += 1) {
      target[i] = sanitizeStrings(target[i], currentKey);
    }
    return target;
  }

  for (const key of Object.keys(target)) {
    target[key] = sanitizeStrings(target[key], key);
  }
  return target;
};

/**
 * Express-5-safe middleware to sanitize req.body, req.params, and req.query
 * against NoSQL injection and XSS payloads.
 */
const sanitizeInput = (req, _res, next) => {
  if (req.body && typeof req.body === 'object') {
    stripMongoOperators(req.body);
    sanitizeStrings(req.body);
  }
  if (req.params && typeof req.params === 'object') {
    stripMongoOperators(req.params);
    sanitizeStrings(req.params);
  }
  if (req.query && typeof req.query === 'object') {
    stripMongoOperators(req.query);
    sanitizeStrings(req.query);
  }
  next();
};

const isTestEnv = () => process.env.NODE_ENV === 'test';

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  skip: isTestEnv,
  message: {
    success: false,
    message: 'Too many requests from this IP, please try again later.',
  },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  skip: isTestEnv,
  message: {
    success: false,
    message: 'Too many authentication attempts, please try again later.',
  },
});

module.exports = {
  sanitizeInput,
  apiLimiter,
  authLimiter,
};
