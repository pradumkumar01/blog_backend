/**
 * Standardized API success response helper.
 */
const sendSuccess = (
  res,
  statusCode = 200,
  message = 'Success',
  data = null,
  meta = null,
  pagination = null
) => {
  const payload = {
    success: true,
    message,
  };

  if (data !== null && data !== undefined) {
    payload.data = data;
  }

  if (meta !== null && meta !== undefined) {
    payload.meta = meta;
  }

  if (pagination !== null && pagination !== undefined) {
    payload.pagination = pagination;
  }

  return res.status(statusCode).json(payload);
};

/**
 * Standardized API error response helper.
 */
const sendError = (res, statusCode = 500, message = 'Internal server error', errors = []) => {
  const payload = {
    success: false,
    message,
  };

  if (Array.isArray(errors) && errors.length > 0) {
    payload.errors = errors;
  }

  return res.status(statusCode).json(payload);
};

module.exports = {
  sendSuccess,
  sendError,
};
