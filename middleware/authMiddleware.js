const User = require('../models/userModel');
const TokenBlacklist = require('../models/tokenBlacklistModel');
const AppError = require('../utils/AppError');
const { verifyToken } = require('../utils/generateToken');

/**
 * Extracts Bearer token from Authorization header.
 */
const extractBearerToken = (req) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.split(' ')[1];
};

/**
 * Verifies JWT, checks blacklist and tokenVersion, and attaches req.user.
 */
const protect = async (req, _res, next) => {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return next(new AppError('Authentication required. Please provide a valid token.', 401));
    }

    const blacklisted = await TokenBlacklist.findOne({ token }).lean();
    if (blacklisted) {
      return next(new AppError('Token has been invalidated. Please log in again.', 401));
    }

    let decoded;
    try {
      decoded = verifyToken(token);
    } catch (_err) {
      return next(new AppError('Invalid or expired token. Please log in again.', 401));
    }

    const user = await User.findById(decoded.id);
    if (!user) {
      return next(new AppError('User associated with this token no longer exists.', 401));
    }

    if (typeof decoded.tokenVersion === 'number' && decoded.tokenVersion !== user.tokenVersion) {
      return next(new AppError('Token is no longer valid. Please log in again.', 401));
    }

    req.user = user;
    req.token = token;
    req.tokenDecoded = decoded;
    return next();
  } catch (error) {
    return next(error);
  }
};

/**
 * Optional authentication: attaches req.user if a valid token is present,
 * without failing when no token is provided.
 */
const optionalAuth = async (req, _res, next) => {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return next();
    }

    const blacklisted = await TokenBlacklist.findOne({ token }).lean();
    if (blacklisted) {
      return next();
    }

    const decoded = verifyToken(token);
    const user = await User.findById(decoded.id);
    if (
      user &&
      (typeof decoded.tokenVersion !== 'number' || decoded.tokenVersion === user.tokenVersion)
    ) {
      req.user = user;
      req.token = token;
      req.tokenDecoded = decoded;
    }
    return next();
  } catch (_err) {
    return next();
  }
};

/**
 * Role-based authorization middleware.
 * @param {...string} roles
 */
const authorizeRoles = (...roles) => (req, _res, next) => {
  if (!req.user) {
    return next(new AppError('Authentication required', 401));
  }
  if (!roles.includes(req.user.role)) {
    return next(new AppError('You do not have permission to perform this action', 403));
  }
  return next();
};

module.exports = {
  protect,
  optionalAuth,
  authorizeRoles,
};
