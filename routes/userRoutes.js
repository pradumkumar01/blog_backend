const express = require('express');
const {
  getProfile,
  updateProfile,
  changePassword,
  getAllUsers,
  getUserById,
  updateAssignedPublications,
} = require('../controllers/userController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const { validate, validateObjectId } = require('../middleware/validationMiddleware');
const {
  updateProfileSchema,
  changePasswordSchema,
  assignPublicationsSchema,
} = require('../validators/authValidator');

const router = express.Router();

router.get('/profile', protect, getProfile);
router.put('/profile', protect, validate(updateProfileSchema), updateProfile);
router.put('/change-password', protect, validate(changePasswordSchema), changePassword);

// Admin routes
router.get('/', protect, authorizeRoles('admin'), getAllUsers);
router.get('/:id', protect, authorizeRoles('admin'), validateObjectId('id'), getUserById);
router.patch(
  '/:id/publications',
  protect,
  authorizeRoles('admin'),
  validateObjectId('id'),
  validate(assignPublicationsSchema),
  updateAssignedPublications
);

module.exports = router;
