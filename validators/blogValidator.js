const Joi = require('joi');
const { PUBLICATION_SLUGS } = require('../config/publications');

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

const recipeObjectSchema = Joi.object({
  preparationTime: Joi.number().integer().min(0).max(1440).optional(),
  cookingTime: Joi.number().integer().min(0).max(1440).optional(),
  totalTime: Joi.number().integer().min(0).max(2880).optional(),
  servings: Joi.number().integer().min(1).max(100).optional(),
  difficulty: Joi.string().trim().lowercase().valid('easy', 'medium', 'hard').optional(),
  ingredients: Joi.array()
    .items(
      Joi.object({
        name: Joi.string().trim().min(1).max(150).required(),
        quantity: Joi.string().trim().max(80).allow('').optional(),
      })
    )
    .max(100)
    .optional(),
  instructions: Joi.array()
    .items(
      Joi.object({
        step: Joi.number().integer().min(1).optional(),
        description: Joi.string().trim().min(1).max(2000).required(),
      })
    )
    .max(100)
    .optional(),
});

const recipeField = Joi.alternatives()
  .try(
    recipeObjectSchema,
    Joi.string()
      .trim()
      .allow('')
      .custom((value, helpers) => {
        if (!value) return undefined;
        let parsed;
        try {
          parsed = JSON.parse(value);
        } catch {
          return helpers.message('Recipe must be a valid JSON object');
        }
        if (parsed === null) return null;
        const { error, value: validated } = recipeObjectSchema.validate(parsed, {
          abortEarly: false,
          stripUnknown: true,
        });
        if (error) {
          return helpers.message(error.details.map((d) => d.message).join(', '));
        }
        return validated;
      }),
    Joi.valid(null)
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
  content: Joi.string().trim().min(10).required().messages({
    'string.min': 'Content must be at least 10 characters',
    'any.required': 'Content is required',
  }),
  publication: publicationField.required(),
  category: Joi.string()
    .trim()
    .lowercase()
    .min(2)
    .max(60)
    .required()
    .messages({
      'any.required': 'Category is required',
      'string.min': 'Category must be at least 2 characters',
    }),
  tags: tagsField,
  recipe: recipeField,
});

const updateBlogSchema = Joi.object({
  title: Joi.string().trim().min(3).max(200).optional(),
  description: Joi.string().trim().min(10).optional(),
  content: Joi.string().trim().min(10).optional(),
  publication: publicationField.optional(),
  category: Joi.string().trim().lowercase().min(2).max(50).optional(),
  tags: tagsField,
  recipe: recipeField,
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
