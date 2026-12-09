const mongoose = require('mongoose');
const AppError = require('../utils/AppError');

/**
 * Validates request body, query, or params against a Joi schema.
 * @param {import('joi').Schema} schema
 * @param {'body'|'query'|'params'} property
 */
const validate = (schema, property = 'body') => (req, _res, next) => {
  const { error, value } = schema.validate(req[property], {
    abortEarly: false,
    stripUnknown: true,
  });

  if (error) {
    const errors = error.details.map((detail) => ({
      field: detail.path.join('.'),
      message: detail.message.replace(/"/g, ''),
    }));
    return next(new AppError('Validation failed', 400, errors));
  }

  if (property === 'query') {
    // Express 5 defines req.query as a getter; mutate existing object properties safely.
    Object.keys(req.query).forEach((key) => {
      if (!(key in value)) {
        delete req.query[key];
      }
    });
    Object.assign(req.query, value);
  } else {
    req[property] = value;
  }

  return next();
};

/**
 * Validates that a route parameter is a valid MongoDB ObjectId.
 * @param {string} paramName
 */
const validateObjectId = (paramName = 'id') => (req, _res, next) => {
  const id = req.params[paramName];
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(
      new AppError('Validation failed', 400, [
        { field: paramName, message: `Invalid ${paramName} format` },
      ])
    );
  }
  return next();
};

module.exports = {
  validate,
  validateObjectId,
};
