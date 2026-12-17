'use strict';

require('dotenv').config();

const path = require('path');

function env(name, fallback) {
  const value = process.env[name];
  if (value === undefined || value === '') return fallback;
  return value;
}

const nodeEnv = env('NODE_ENV', 'development');
const isProduction = nodeEnv === 'production';

let jwtSecret = env('JWT_SECRET', null);
if (!jwtSecret) {
  if (isProduction) {
    throw new Error('JWT_SECRET مطلوب في بيئة الإنتاج. انسخ .env.example إلى .env وحدد قيمة طويلة عشوائية.');
  }
  jwtSecret = 'dev-only-secret-change-me';
  console.warn('[config] تحذير: JWT_SECRET غير محدد، بيستخدم سر تطوير مؤقت. حدده في .env قبل النشر.');
}

const databaseUrl = env('DATABASE_URL', null);

const pg = databaseUrl
  ? { connectionString: databaseUrl }
  : {
      host: env('PGHOST', 'localhost'),
      port: Number(env('PGPORT', 5432)),
      user: env('PGUSER', 'afshow'),
      password: env('PGPASSWORD', 'afshow_secret'),
      database: env('PGDATABASE', 'afshow'),
    };

module.exports = {
  nodeEnv,
  isProduction,
  port: Number(env('PORT', 4000)),
  databaseUrl,
  pg,
  jwt: {
    secret: jwtSecret,
    expiresIn: env('JWT_EXPIRES_IN', '30d'),
  },
  timezone: env('APP_TIMEZONE', 'Africa/Cairo'),
  uploadDir: path.resolve(env('UPLOAD_DIR', path.join(__dirname, '..', 'uploads'))),
  uploadMaxMb: Number(env('UPLOAD_MAX_MB', 5)),
  uploadMaxFiles: Number(env('UPLOAD_MAX_FILES', 10)),
  publicBaseUrl: env('PUBLIC_BASE_URL', '').replace(/\/+$/, ''),
  logRequests: env('LOG_REQUESTS', 'true') !== 'false',
  otp: {
    ttlSeconds: Number(env('OTP_TTL_SECONDS', 300)),
    maxAttempts: Number(env('OTP_MAX_ATTEMPTS', 5)),
    length: 6,
    cooldownSeconds: Number(env('OTP_COOLDOWN_SECONDS', 60)),
    maxPerPhonePerHour: Number(env('OTP_MAX_PER_PHONE_HOUR', 5)),
    maxPerIpPerHour: Number(env('OTP_MAX_PER_IP_HOUR', 20)),
    pepper: env('OTP_PEPPER', jwtSecret),
    devShowCode: String(env('DEV_SHOW_OTP', 'false')).toLowerCase() === 'true' && nodeEnv !== 'production',
  },
  google: {
    clientId: env('GOOGLE_CLIENT_ID', 'CHANGE_ME.apps.googleusercontent.com'),
  },
  corsOrigins: (() => {
    const raw = env('CORS_ORIGINS', '');
    const list = raw
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    const base = env('PUBLIC_BASE_URL', '').replace(/\/+$/, '');
    if (base && !list.includes(base)) list.push(base);
    return list;
  })(),
  securityContact: env('SECURITY_CONTACT', 'mailto:security@afshow.app'),
  lockout: {
    maxFailures: Number(env('LOGIN_MAX_FAILURES', 10)),
    windowMinutes: Number(env('LOGIN_FAILURE_WINDOW_MINUTES', 15)),
    lockMinutes: Number(env('LOGIN_LOCK_MINUTES', 15)),
  },
  admin: {
    phone: env('ADMIN_PHONE', '01000000000'),
    password: env('ADMIN_PASSWORD', 'Admin@12345'),
    name: env('ADMIN_NAME', 'مدير التطبيق'),
  },
};
