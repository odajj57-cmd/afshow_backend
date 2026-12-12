'use strict';

class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    if (details !== undefined) this.details = details;
  }
}

const badRequest = (code, message, details) => new ApiError(400, code, message, details);
const unauthorized = (message = 'يجب تسجيل الدخول أولاً', code = 'UNAUTHORIZED') =>
  new ApiError(401, code, message);
const forbidden = (message = 'ليس لديك صلاحية لهذا الإجراء', code = 'FORBIDDEN') =>
  new ApiError(403, code, message);
const notFound = (message = 'العنصر غير موجود', code = 'NOT_FOUND') => new ApiError(404, code, message);
const conflict = (code, message, details) => new ApiError(409, code, message, details);

module.exports = { ApiError, badRequest, unauthorized, forbidden, notFound, conflict };
