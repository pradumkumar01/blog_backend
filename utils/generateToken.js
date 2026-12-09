const jwt = require('jsonwebtoken');

/**
 * Generates a signed JWT for an authenticated user.
 * @param {{ id: string, role: string, tokenVersion?: number }} payload
 * @returns {string}
 */
const generateToken = (payload) => {
  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
};

/**
 * Verifies a JWT and returns its decoded payload.
 * @param {string} token
 * @returns {object}
 */
const verifyToken = (token) => {
  return jwt.verify(token, process.env.JWT_SECRET);
};

module.exports = {
  generateToken,
  verifyToken,
};
