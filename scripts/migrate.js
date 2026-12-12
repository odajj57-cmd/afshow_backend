'use strict';

// يشغّل كل ملفات migrations/*.sql بالترتيب اللي لسه ما اتطبقتش

const fs = require('fs');
const path = require('path');

const { pool } = require('../src/db');

const MIGRATIONS_DIR = path.join(__dirname, '..', 'migrations');

async function main() {
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  if (!files.length) {
    console.log('مفيش ملفات migrations.');
    return;
  }

  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name       TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    const applied = new Set(
      (await client.query('SELECT name FROM schema_migrations')).rows.map((row) => row.name)
    );

    for (const file of files) {
      if (applied.has(file)) {
        console.log(`= ${file} (متطبق قبل كده)`);
        continue;
      }

      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
      process.stdout.write(`+ ${file} ... `);
      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
        console.log('تم');
      } catch (err) {
        await client.query('ROLLBACK');
        console.log('فشل');
        throw err;
      }
    }

    console.log('قاعدة البيانات جاهزة.');
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('[migrate] خطأ:', err.message);
  process.exit(1);
});
