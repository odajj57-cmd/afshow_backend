'use strict';

const config = require('../config');

function buildCorsOptions() {
  const allowlist = config.corsOrigins;

  return {
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (allowlist.includes(origin)) return callback(null, true);
      return callback(null, false);
    },
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept-Language'],
    exposedHeaders: ['Content-Length'],
    credentials: false,
    maxAge: 86400,
    optionsSuccessStatus: 204,
  };
}

module.exports = { buildCorsOptions };
