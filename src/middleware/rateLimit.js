'use strict';

const db = require('../db');
const { ApiError } = require('../errors');
const { normalizePhone } = require('../utils/phone');

function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 20, scope = 'auth' } = {}) {
  const memory = new Map();

  function bumpMemory(key) {
    const now = Date.now();
    const entry = memory.get(key);
    if (!entry || entry.resetAt <= now) {
      memory.set(key, { count: 1, resetAt: now + windowMs });
      return 1;
    }
    entry.count += 1;
    return entry.count;
  }

  async function prune() {
    if (Math.random() > 0.02) return;
    try {
      await db.query("DELETE FROM auth_throttle WHERE window_start < now() - interval '1 day'");
    } catch {

    }
  }

  async function bump(key) {
    const seconds = Math.ceil(windowMs / 1000);
    const { rows } = await db.query(
      `INSERT INTO auth_throttle (key, hits, window_start)
       VALUES ($1, 1, now())
       ON CONFLICT (key) DO UPDATE
          SET hits = CASE
                       WHEN auth_throttle.window_start < now() - ($2 * interval '1 second') THEN 1
                       ELSE auth_throttle.hits + 1
                     END,
              window_start = CASE
                       WHEN auth_throttle.window_start < now() - ($2 * interval '1 second') THEN now()
                       ELSE auth_throttle.window_start
                     END
       RETURNING hits`,
      [key, seconds]
    );
    return Number(rows[0].hits);
  }

  return async function rateLimiter(req, res, next) {
    const raw = req.body && req.body.phone ? String(req.body.phone) : '';
    const phone = raw ? normalizePhone(raw) : '';
    const ip = req.ip || 'unknown';
    const key = phone ? `${scope}:phone:${phone}` : `${scope}:ip:${ip}`;

    prune();

    let hits;
    try {
      hits = await bump(key);
    } catch (error) {
      hits = bumpMemory(key);
    }

    if (hits > max) {
      const minutes = Math.max(1, Math.ceil(windowMs / 60000));
      return next(
        new ApiError(429, 'TOO_MANY_ATTEMPTS', `محاولات كثيرة، حاول تاني بعد ${minutes} دقيقة`)
      );
    }

    next();
  };
}

module.exports = { createRateLimiter };
