const Joi = require('joi');
const {
  PUBLICATION_SLUGS,
  isValidCategoryForPublication,
  normalizeSlug,
} = require('../config/publications');

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

const tagsField = Joi.alternatives()
  .try(
    Joi.array().items(Joi.string().trim().min(1).max(30)).max(15),
    Joi.string().trim().allow('')
  )
  .optional();

const publicationField = Joi.string()
  .trim()
  .lowercase()
  .valid(...PUBLICATION_SLUGS)
  .messages({
    'any.only': `Publication must be one of: ${PUBLICATION_SLUGS.join(', ')}`,
    'any.required': 'Publication is required',
  });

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
  content: Joi.string().trim().min(10).required().messages({
    'string.min': 'Content must be at least 10 characters',
    'any.required': 'Content is required',
  }),
  publication: publicationField.required(),
  category: Joi.string()
    .trim()
    .lowercase()
    .required()
    .custom((value, helpers) => {
      const pub = helpers.state.ancestors[0]?.publication;
      if (pub && !isValidCategoryForPublication(pub, value)) {
        return helpers.message(
          `Category '${normalizeSlug(value)}' is not valid for publication '${normalizeSlug(pub)}'`
        );
      }
      return normalizeSlug(value);
    })
    .messages({
      'any.required': 'Category is required',
    }),
  tags: tagsField,
});

const updateBlogSchema = Joi.object({
  title: Joi.string().trim().min(3).max(200).optional(),
  description: Joi.string().trim().min(10).optional(),
  content: Joi.string().trim().min(10).optional(),
  publication: publicationField.optional(),
  category: Joi.string().trim().lowercase().min(2).max(50).optional(),
  tags: tagsField,
});

const listBlogsQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(50).default(10),
  publication: publicationField.optional(),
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
