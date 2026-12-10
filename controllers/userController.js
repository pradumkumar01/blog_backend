const User = require('../models/userModel');
const AppError = require('../utils/AppError');
const { generateToken } = require('../utils/generateToken');
const { sendSuccess } = require('../utils/apiResponse');

/**
 * GET /api/users/profile
 * Returns the authenticated user's profile.
 */
const getProfile = async (req, res, next) => {
  try {
    return sendSuccess(res, 200, 'Profile fetched successfully', req.user);
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT /api/users/profile
 * Updates the authenticated user's profile fields (name, bio, avatar).
 */
const updateProfile = async (req, res, next) => {
  try {
    const allowedFields = ['name', 'bio', 'avatar'];
    const updates = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    const updatedUser = await User.findByIdAndUpdate(req.user._id, updates, {
      returnDocument: 'after',
      runValidators: true,
    });

    return sendSuccess(res, 200, 'Profile updated successfully', updatedUser);
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT /api/users/change-password
 * Changes the authenticated user's password and rotates tokenVersion to invalidate old tokens.
 */
const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      return next(new AppError('User not found', 404));
    }

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return next(new AppError('Current password is incorrect', 401));
    }

    user.password = newPassword;
    user.tokenVersion += 1;
    await user.save();

    const newToken = generateToken({
      id: user._id.toString(),
      role: user.role,
      tokenVersion: user.tokenVersion,
    });

    return sendSuccess(res, 200, 'Password changed successfully', {
      token: newToken,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/users
 * Admin-only: lists users with pagination.
 */
const getAllUsers = async (req, res, next) => {
  try {
    const pageNum = Math.max(1, Number(req.query.page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const skip = (pageNum - 1) * limitNum;

    const [users, totalUsers] = await Promise.all([
      User.find().select('-__v').sort({ createdAt: -1 }).skip(skip).limit(limitNum).lean(),
      User.countDocuments(),
    ]);

    const totalPages = Math.ceil(totalUsers / limitNum) || 0;

    return sendSuccess(res, 200, 'Users fetched successfully', users, {
      totalUsers,
      currentPage: pageNum,
      totalPages,
      limit: limitNum,
      hasNextPage: pageNum < totalPages,
      hasPreviousPage: pageNum > 1,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/users/:id
 * Admin-only: fetches a single user by ID.
 */
const getUserById = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return next(new AppError('User not found', 404));
    }
    return sendSuccess(res, 200, 'User fetched successfully', user);
  } catch (error) {
    return next(error);
  }
};

/**
 * PATCH /api/users/:id/publications
 * Admin-only: assigns allowed publications for an author (empty array = all publications allowed).
 */
const updateAssignedPublications = async (req, res, next) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { assignedPublications: req.body.assignedPublications },
      { returnDocument: 'after', runValidators: true }
    );
    if (!user) {
      return next(new AppError('User not found', 404));
    }
    return sendSuccess(res, 200, 'Assigned publications updated successfully', user);
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getProfile,
  updateProfile,
  changePassword,
  getAllUsers,
  getUserById,
  updateAssignedPublications,
};
