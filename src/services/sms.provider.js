'use strict';

const config = require('../config');

function mask(phone) {
  const text = String(phone || '');
  if (text.length <= 4) return '****';
  return '*'.repeat(text.length - 4) + text.slice(-4);
}

function activeProvider() {
  return String(process.env.SMS_PROVIDER || 'console').trim().toLowerCase();
}

async function consoleSend(phone, code) {
  const line = `[sms:dry-run] to=${mask(phone)} length=${String(code).length} at=${new Date().toISOString()}`;
  console.log(line);
  return { ok: true, provider: 'console' };
}

async function send(phone, code) {
  const provider = activeProvider();
  if (provider === 'console' || provider === 'dry-run') return consoleSend(phone, code);
  throw new Error(`SMS provider "${provider}" غير مهيأ. فعّل التنفيذ في src/services/sms.provider.js`);
}

module.exports = { send, mask, activeProvider, devShowCode: config.otp.devShowCode };
