const Joi = require('joi');

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

const tagsField = Joi.alternatives()
  .try(
    Joi.array().items(Joi.string().trim().min(1).max(30)).max(15),
    Joi.string().trim().allow('')
  )
  .optional();

const createBlogSchema = Joi.object({
  title: Joi.string().trim().min(3).max(200).required().messages({
    'string.min': 'Title must be at least 3 characters',
    'string.max': 'Title cannot exceed 200 characters',
    'any.required': 'Title is required',
  }),
  description: Joi.string().trim().min(10).required().messages({
    'string.min': 'Description must be at least 10 characters',
    'any.required': 'Description is required',
  }),
  category: Joi.string().trim().lowercase().min(2).max(50).default('general'),
  tags: tagsField,
});

const updateBlogSchema = Joi.object({
  title: Joi.string().trim().min(3).max(200).optional(),
  description: Joi.string().trim().min(10).optional(),
  category: Joi.string().trim().lowercase().min(2).max(50).optional(),
  tags: tagsField,
});

const listBlogsQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(50).default(10),
  search: Joi.string().trim().max(100).allow('').optional(),
  category: Joi.string().trim().lowercase().max(50).allow('').optional(),
  author: Joi.string().pattern(objectIdPattern).optional().messages({
    'string.pattern.base': 'Invalid author ID format',
  }),
  tags: Joi.string().trim().max(200).allow('').optional(),
  sort: Joi.string()
    .valid('newest', 'oldest', 'popular', 'popularity')
    .default('newest'),
});

module.exports = {
  createBlogSchema,
  updateBlogSchema,
  listBlogsQuerySchema,
};
