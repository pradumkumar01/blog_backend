const Blog = require('../models/blogModel');
const Comment = require('../models/commentModel');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/apiResponse');

const AUTHOR_FIELDS = 'name bio avatar role';

/**
 * POST /api/blogs/:blogId/comments
 * Adds a comment to a blog by the authenticated user.
 */
const addComment = async (req, res, next) => {
  try {
    const { blogId } = req.params;
    const blogExists = await Blog.exists({ _id: blogId });
    if (!blogExists) {
      return next(new AppError('Blog not found', 404));
    }

    const comment = await Comment.create({
      content: req.body.content,
      blog: blogId,
      author: req.user._id,
    });

    await comment.populate('author', AUTHOR_FIELDS);

    return sendSuccess(res, 201, 'Comment added successfully', comment);
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/blogs/:blogId/comments
 * Lists paginated comments for a blog with populated author info.
 */
const getCommentsByBlog = async (req, res, next) => {
  try {
    const { blogId } = req.params;
    const blogExists = await Blog.exists({ _id: blogId });
    if (!blogExists) {
      return next(new AppError('Blog not found', 404));
    }

    const pageNum = Number(req.query.page || 1);
    const limitNum = Number(req.query.limit || 20);
    const skip = (pageNum - 1) * limitNum;

    const [comments, totalComments] = await Promise.all([
      Comment.find({ blog: blogId })
        .populate('author', AUTHOR_FIELDS)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum),
      Comment.countDocuments({ blog: blogId }),
    ]);

    const totalPages = Math.ceil(totalComments / limitNum) || 0;

    return sendSuccess(res, 200, 'Comments fetched successfully', comments, {
      totalComments,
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
 * PUT /api/comments/:id
 * Updates a comment (author or admin only).
 */
const updateComment = async (req, res, next) => {
  try {
    const comment = await Comment.findById(req.params.id);
    if (!comment) {
      return next(new AppError('Comment not found', 404));
    }

    const isOwner = comment.author.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return next(new AppError('You do not have permission to update this comment', 403));
    }

    comment.content = req.body.content;
    await comment.save();
    await comment.populate('author', AUTHOR_FIELDS);

    return sendSuccess(res, 200, 'Comment updated successfully', comment);
  } catch (error) {
    return next(error);
  }
};

/**
 * DELETE /api/comments/:id
 * Deletes a comment (author or admin only).
 */
const deleteComment = async (req, res, next) => {
  try {
    const comment = await Comment.findById(req.params.id);
    if (!comment) {
      return next(new AppError('Comment not found', 404));
    }

    const isOwner = comment.author.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return next(new AppError('You do not have permission to delete this comment', 403));
    }

    await comment.deleteOne();
    return sendSuccess(res, 200, 'Comment deleted successfully');
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  addComment,
  getCommentsByBlog,
  updateComment,
  deleteComment,
};
