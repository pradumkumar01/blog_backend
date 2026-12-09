const express = require('express');
const {
  addComment,
  getCommentsByBlog,
  updateComment,
  deleteComment,
} = require('../controllers/commentController');
const { protect } = require('../middleware/authMiddleware');
const { validate, validateObjectId } = require('../middleware/validationMiddleware');
const { commentBodySchema, listCommentsQuerySchema } = require('../validators/commentValidator');

const blogCommentRouter = express.Router({ mergeParams: true });
blogCommentRouter.get(
  '/',
  validateObjectId('blogId'),
  validate(listCommentsQuerySchema, 'query'),
  getCommentsByBlog
);
blogCommentRouter.post(
  '/',
  protect,
  validateObjectId('blogId'),
  validate(commentBodySchema),
  addComment
);

const commentRouter = express.Router();
commentRouter.put(
  '/:id',
  protect,
  validateObjectId('id'),
  validate(commentBodySchema),
  updateComment
);
commentRouter.delete('/:id', protect, validateObjectId('id'), deleteComment);

module.exports = {
  blogCommentRouter,
  commentRouter,
};
