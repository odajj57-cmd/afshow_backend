'use strict';

// multipart/form-data بيبعت كل القيم كنصوص، فبنساعد zod يفهمها

// "a,b,c" أو '["a","b"]' أو مصفوفة -> مصفوفة
function arrayLike(value) {
  if (value === undefined || value === null || value === '') return undefined;
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed : [String(parsed)];
      } catch {
        return [trimmed];
      }
    }
    return trimmed
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return value;
}

// '[{...}]' -> كائن جاهز لـ zod، ولو مش JSON يرجعه زي ما هو عشان zod يرمي خطأ واضح
function jsonLike(value) {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch {
      return value;
    }
  }
  return value;
}

// 'true' / 'false' / '1' / '0' -> boolean
function booleanLike(value) {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'boolean') return value;
  const text = String(value).trim().toLowerCase();
  if (['true', '1', 'yes'].includes(text)) return true;
  if (['false', '0', 'no'].includes(text)) return false;
  return value;
}

// '123' -> 123
function numberLike(value) {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'number') return value;
  const parsed = Number(String(value).trim());
  return Number.isNaN(parsed) ? value : parsed;
}

module.exports = { arrayLike, jsonLike, booleanLike, numberLike };
