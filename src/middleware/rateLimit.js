'use strict';

const db = require('../db');
const { ApiError } = require('../errors');
const { normalizePhone } = require('../utils/phone');

function waitMessage(seconds) {
  if (seconds <= 90) return `محاولات كثيرة، حاول تاني بعد ${seconds} ثانية`;
  const minutes = Math.ceil(seconds / 60);
  return `محاولات كثيرة، حاول تاني بعد ${minutes} دقيقة`;
}

function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 20, phoneMax = null, scope = 'auth' } = {}) {
  const memory = new Map();

  function bumpMemory(key) {
    const now = Date.now();
    const entry = memory.get(key);
    if (!entry || entry.resetAt <= now) {
      const fresh = { count: 1, resetAt: now + windowMs };
      memory.set(key, fresh);
      return { hits: 1, resetAt: fresh.resetAt };
    }
    entry.count += 1;
    return { hits: entry.count, resetAt: entry.resetAt };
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
       RETURNING hits, window_start`,
      [key, seconds]
    );
    const row = rows[0];
    return {
      hits: Number(row.hits),
      resetAt: new Date(row.window_start).getTime() + windowMs,
    };
  }

  async function bumpSafe(key) {
    try {
      return await bump(key);
    } catch (error) {
      return bumpMemory(key);
    }
  }

  return async function rateLimiter(req, res, next) {
    const raw = req.body && req.body.phone ? String(req.body.phone) : '';
    const phone = raw ? normalizePhone(raw) : '';
    const ip = req.ip || 'unknown';

    const checks = [];
    if (phoneMax != null) {
      checks.push({ key: `${scope}:ip:${ip}`, max });
      if (phone) checks.push({ key: `${scope}:phone:${phone}`, max: phoneMax });
    } else {
      checks.push({ key: phone ? `${scope}:phone:${phone}` : `${scope}:ip:${ip}`, max });
    }

    prune();

    for (const check of checks) {
      const { hits, resetAt } = await bumpSafe(check.key);
      if (hits > check.max) {
        const seconds = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));
        res.setHeader('Retry-After', String(seconds));
        return next(new ApiError(429, 'TOO_MANY_ATTEMPTS', waitMessage(seconds)));
      }
    }

    next();
  };
}

module.exports = { createRateLimiter, waitMessage };
