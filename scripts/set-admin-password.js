'use strict';

const bcrypt = require('bcryptjs');

const config = require('../src/config');
const db = require('../src/db');
const { normalizePhone } = require('../src/utils/phone');
const { checkPassword, MIN_LENGTH, MAX_LENGTH } = require('../src/utils/passwordPolicy');

const BCRYPT_ROUNDS = 10;
const USAGE = 'الاستخدام: node scripts/set-admin-password.js "كلمة السر الجديدة" [رقم موبايل المدير]';

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

async function pickAdmin(phoneArg) {
  if (phoneArg) {
    const phone = normalizePhone(phoneArg);
    const { rows } = await db.query(
      "SELECT id, name, phone FROM users WHERE role = 'admin' AND phone = $1 ORDER BY id",
      [phone]
    );
    if (rows.length) return rows[0];

    const other = await db.query('SELECT role FROM users WHERE phone = $1', [phone]);
    if (other.rows.length) {
      fail('المستخدم ده مش مدير، والسكربت ده بيغيّر كلمة سر حساب المدير بس');
      return null;
    }
    fail('مفيش مستخدم مدير بالرقم ' + phone);
    return null;
  }

  const { rows } = await db.query(
    "SELECT id, name, phone FROM users WHERE role = 'admin' ORDER BY id"
  );

  if (!rows.length) {
    fail('مفيش مستخدم مدير في قاعدة البيانات، اعمل حساب مدير الأول');
    return null;
  }
  if (rows.length === 1) return rows[0];

  const preferred = rows.find((row) => row.phone === config.admin.phone);
  if (preferred) return preferred;

  const phones = rows.map((row) => row.phone).join('، ');
  fail('في ' + rows.length + ' حسابات مدير. حدد رقم الموبايل عشان أعرف أغيّر مين.\n' + USAGE + '\nأرقام المديرين: ' + phones);
  return null;
}

async function main() {
  const password = process.argv[2];
  const phoneArg = process.argv[3];

  if (!password) {
    fail('مفيش كلمة سر. اكتب كلمة السر الجديدة بعد اسم السكربت.\n' + USAGE);
    return;
  }
  const admin = await pickAdmin(phoneArg);
  if (!admin) return;

  const policy = checkPassword(password, { phone: admin.phone });
  if (!policy.ok) {
    fail('كلمة السر مرفوضة: ' + policy.message);
    fail('الشروط: ' + MIN_LENGTH + ' أحرف على الأقل، حرف كبير، حرف صغير، رقم، ورمز خاص، ومن غير كلمات شائعة. الحد الأقصى ' + MAX_LENGTH + ' حرف.');
    return;
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  await db.query('UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2', [
    passwordHash,
    admin.id,
  ]);

  console.log('تم تحديث كلمة سر المدير ' + (admin.name || '') + ' (' + admin.phone + ')');
  console.log('أي جلسة قديمة على الحساب ده هتحتاج تسجيل دخول من جديد بعد انتهاء التوكن.');
}

main()
  .catch((error) => {
    console.error('حصل خطأ وأنا بحدّث كلمة السر: ' + error.message);
    process.exitCode = 1;
  })
  .finally(() => {
    db.pool.end().catch(() => {});
  });
