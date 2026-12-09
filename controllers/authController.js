const User = require('../models/userModel');
const TokenBlacklist = require('../models/tokenBlacklistModel');
const AppError = require('../utils/AppError');
const { generateToken } = require('../utils/generateToken');
const { sendSuccess } = require('../utils/apiResponse');

/**
 * POST /api/auth/register
 * Registers a new user and returns a JWT.
 */
const register = async (req, res, next) => {
  try {
    const { name, email, password, bio } = req.body;

    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return next(new AppError('An account with this email already exists', 409));
    }

    const user = await User.create({
      name,
      email,
      password,
      bio: bio || '',
    });

    const token = generateToken({
      id: user._id.toString(),
      role: user.role,
      tokenVersion: user.tokenVersion,
    });

    return sendSuccess(res, 201, 'User registered successfully', {
      user,
      token,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/auth/login
 * Authenticates a user by email and password and returns a JWT.
 */
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
    if (!user) {
      return next(new AppError('Invalid email or password', 401));
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return next(new AppError('Invalid email or password', 401));
    }

    const token = generateToken({
      id: user._id.toString(),
      role: user.role,
      tokenVersion: user.tokenVersion,
    });

    return sendSuccess(res, 200, 'Login successful', {
      user: user.toJSON(),
      token,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/auth/logout
 * Invalidates the current JWT by adding it to the token blacklist.
 */
const logout = async (req, res, next) => {
  try {
    const { token, tokenDecoded } = req;
    const expiresAt = tokenDecoded?.exp
      ? new Date(tokenDecoded.exp * 1000)
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await TokenBlacklist.updateOne(
      { token },
      { $setOnInsert: { token, expiresAt } },
      { upsert: true }
    );

    return sendSuccess(res, 200, 'Logged out successfully');
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  register,
  login,
  logout,
};
