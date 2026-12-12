'use strict';

// "9:00" / "09:00" / "09:00:00" -> "09:00:00" (شكل TIME في Postgres)
function normalizeTime(value) {
  if (typeof value !== 'string') return value;
  const parts = value.trim().split(':');
  if (parts.length < 2) return value;
  const hours = parts[0].padStart(2, '0');
  const minutes = parts[1].padStart(2, '0');
  const seconds = (parts[2] || '00').padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}

// "09:00:00" -> "09:00" للعرض في الـ API
function shortTime(value) {
  if (typeof value !== 'string') return value;
  return value.slice(0, 5);
}

module.exports = { normalizeTime, shortTime };
