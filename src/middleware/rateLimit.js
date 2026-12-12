'use strict';

const { ApiError } = require('../errors');

function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 20 } = {}) {
  const hits = new Map();

  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) {
      if (entry.resetAt <= now) hits.delete(key);
    }
  }, windowMs);
  if (cleanup.unref) cleanup.unref();

  return function rateLimiter(req, res, next) {
    const key = `${req.ip}|${req.body?.phone || ''}`;
    const now = Date.now();
    const entry = hits.get(key);

    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    entry.count += 1;
    if (entry.count > max) {
      const minutes = Math.ceil((entry.resetAt - now) / 60000);
      return next(
        new ApiError(429, 'TOO_MANY_ATTEMPTS', `محاولات كثيرة، حاول تاني بعد ${minutes} دقيقة`)
      );
    }
    next();
  };
}

module.exports = { createRateLimiter };
