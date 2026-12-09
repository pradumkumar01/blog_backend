const Joi = require('joi');

const commentBodySchema = Joi.object({
  content: Joi.string().trim().min(1).max(1000).required().messages({
    'string.empty': 'Comment content cannot be empty',
    'string.max': 'Comment cannot exceed 1000 characters',
    'any.required': 'Comment content is required',
  }),
});

const listCommentsQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(50).default(20),
});

module.exports = {
  commentBodySchema,
  listCommentsQuerySchema,
};
