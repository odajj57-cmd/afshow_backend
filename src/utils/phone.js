'use strict';

// توحيد شكل رقم الهاتف: يشيل المسافات والشرطات ويحول الأرقام العربية للإنجليزية
function normalizePhone(input) {
  if (typeof input !== 'string') return '';
  const eastern = '٠١٢٣٤٥٦٧٨٩';
  const western = '0123456789';
  let value = '';
  for (const char of input.trim()) {
    const index = eastern.indexOf(char);
    value += index === -1 ? char : western[index];
  }
  return value.replace(/[\s\-()]/g, '');
}

const PHONE_PATTERN = /^\+?\d{8,15}$/;

function isValidPhone(phone) {
  return PHONE_PATTERN.test(normalizePhone(phone));
}

module.exports = { normalizePhone, isValidPhone };
