'use strict';

// يزرع فئات الخدمة الأساسية + حساب الأدمن (شغّله أكتر من مرة عادي، آمن)

const bcrypt = require('bcryptjs');

const config = require('../src/config');
const { pool } = require('../src/db');
const { normalizePhone } = require('../src/utils/phone');

const CATEGORIES = [
  'حلاقة رجالي',
  'صالون نسائي',
  'خياطة وتعديلات',
  'عناية بالبشرة',
  'مكياج',
  'سبا ومساج',
];

async function main() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    for (const name of CATEGORIES) {
      await client.query(
        `INSERT INTO categories (name) VALUES ($1) ON CONFLICT DO NOTHING`,
        [name]
      );
    }
    console.log(`تم تجهيز ${CATEGORIES.length} فئات خدمة`);

    const phone = normalizePhone(config.admin.phone);
    const existing = await client.query('SELECT id FROM users WHERE phone = $1', [phone]);

    if (existing.rowCount) {
      console.log(`حساب الأدمن موجود بالفعل (${phone}) - مغيرناش كلمة المرور`);
    } else {
      const passwordHash = await bcrypt.hash(config.admin.password, 10);
      await client.query(
        `INSERT INTO users (role, name, phone, password_hash)
         VALUES ('admin', $1, $2, $3)`,
        [config.admin.name, phone, passwordHash]
      );
      console.log('تم إنشاء حساب الأدمن:');
      console.log(`  رقم الهاتف: ${phone}`);
      console.log(`  كلمة المرور: ${config.admin.password}`);
      console.log('  غيّر كلمة المرور دي في السيرفر الحقيقي');
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('[seed] خطأ:', err.message);
  process.exit(1);
});
