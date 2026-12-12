'use strict';

const app = require('./app');
const config = require('./config');
const { pool } = require('./db');

const server = app.listen(config.port, () => {
  console.log(`[api] AFshow API شغال على http://localhost:${config.port} (${config.nodeEnv})`);
});

async function shutdown(signal) {
  console.log(`\n[api] ${signal} - جاري إغلاق السيرفر...`);
  server.close(async () => {
    try {
      await pool.end();
    } finally {
      process.exit(0);
    }
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  console.error('[api] unhandledRejection:', reason);
});
