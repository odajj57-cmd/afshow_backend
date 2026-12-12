'use strict';

const { badRequest } = require('../errors');

function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || source,
        message: issue.message,
      }));
      return next(badRequest('VALIDATION_ERROR', 'بيانات غير صحيحة', details));
    }
    if (source === 'body') {
      req.body = result.data;
    } else {
      req.valid = req.valid || {};
      req.valid[source] = result.data;
    }
    next();
  };
}

module.exports = { validate };
