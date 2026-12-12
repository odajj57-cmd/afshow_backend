'use strict';

const { Pool, types } = require('pg');
const config = require('./config');

// NUMERIC -> رقم عادي في JSON بدل نص
types.setTypeParser(1700, (value) => (value === null ? null : Number.parseFloat(value)));
// BIGINT (ids, count(*)) -> رقم
types.setTypeParser(20, (value) => (value === null ? null : Number.parseInt(value, 10)));

const pool = new Pool({
  ...config.pg,
  max: Number(process.env.PG_POOL_MAX || 10),
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

pool.on('error', (err) => {
  console.error('[db] خطأ في اتصال قاعدة البيانات:', err.message);
});

async function query(text, params) {
  return pool.query(text, params);
}

async function withTransaction(handler) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await handler(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('[db] فشل rollback:', rollbackError.message);
    }
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, query, withTransaction };
