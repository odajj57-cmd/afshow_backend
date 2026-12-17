'use strict';

const MIN_LENGTH = 8;
const MAX_LENGTH = 72;

const BLOCKLIST = [
  '123456',
  '12345678',
  'password',
  'Password1',
  'Admin@12345',
  'admin123',
  'qwerty',
  '111111',
  '123456789',
  'afshow',
  'Aa123456',
];

const RULES = [
  {
    key: 'length',
    message: `كلمة المرور ${MIN_LENGTH} أحرف على الأقل`,
    test: (value) => value.length >= MIN_LENGTH,
  },
  {
    key: 'upper',
    message: 'لازم تحتوي على حرف كبير واحد على الأقل (A-Z)',
    test: (value) => /[A-Z]/.test(value),
  },
  {
    key: 'lower',
    message: 'لازم تحتوي على حرف صغير واحد على الأقل (a-z)',
    test: (value) => /[a-z]/.test(value),
  },
  {
    key: 'digit',
    message: 'لازم تحتوي على رقم واحد على الأقل (0-9)',
    test: (value) => /\d/.test(value),
  },
  {
    key: 'symbol',
    message: 'لازم تحتوي على رمز خاص زي @ # $ !',
    test: (value) => /[^A-Za-z0-9]/.test(value),
  },
];

function lower(value) {
  return String(value === undefined || value === null ? '' : value).trim().toLowerCase();
}

function digitsOnly(value) {
  return String(value === undefined || value === null ? '' : value).replace(/\D/g, '');
}

function stripTail(value) {
  return value.replace(/[!1]+$/, '');
}

function isBlocklisted(value) {
  const base = lower(value);
  const stripped = stripTail(base);
  return BLOCKLIST.some((entry) => {
    const item = lower(entry);
    return base === item || stripped === item;
  });
}

function emailLocalPart(email) {
  const text = lower(email);
  const at = text.indexOf('@');
  return at === -1 ? '' : text.slice(0, at);
}

function checkPassword(password, options) {
  const opts = options || {};
  const value = String(password === undefined || password === null ? '' : password);
  const missing = RULES.filter((rule) => !rule.test(value)).map((rule) => rule.key);

  if (!value) {
    return { ok: false, score: 0, missing: RULES.map((rule) => rule.key), message: 'كلمة المرور مطلوبة' };
  }
  if (value.length > MAX_LENGTH) {
    return {
      ok: false,
      score: 0,
      missing: missing,
      message: `كلمة المرور طويلة جداً (${MAX_LENGTH} حرف كحد أقصى)`,
    };
  }

  const failed = RULES.find((rule) => !rule.test(value));
  if (failed) {
    return { ok: false, score: value.length >= MIN_LENGTH ? 1 : 0, missing: missing, message: failed.message };
  }

  if (isBlocklisted(value)) {
    return {
      ok: false,
      score: 1,
      missing: ['common'],
      message: 'كلمة المرور دي شائعة جداً، اختار واحدة غيرها',
    };
  }

  const phone = digitsOnly(opts.phone);
  if (phone && digitsOnly(value) === phone) {
    return {
      ok: false,
      score: 1,
      missing: ['personal'],
      message: 'مش مسموح تستخدم رقم جوالك ككلمة مرور',
    };
  }

  const local = emailLocalPart(opts.email);
  if (local && (lower(value) === local || stripTail(lower(value)) === local)) {
    return {
      ok: false,
      score: 1,
      missing: ['personal'],
      message: 'مش مسموح تستخدم بريدك الإلكتروني ككلمة مرور',
    };
  }

  const score = value.length >= 12 ? 3 : 2;
  return { ok: true, score: score, missing: [], message: '' };
}

function strengthLabel(score) {
  if (score >= 3) return 'قوي';
  if (score === 2) return 'متوسط';
  return 'ضعيف';
}

module.exports = {
  MIN_LENGTH,
  MAX_LENGTH,
  BLOCKLIST,
  RULES,
  checkPassword,
  strengthLabel,
  isBlocklisted,
};
