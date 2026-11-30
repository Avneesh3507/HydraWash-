const HttpError = require('./httpError');

const STATUSES = ['Created', 'Pending', 'Accepted', 'Reverted', 'Ready', 'Delivered'];

// UI hint only. The real rule lives in the MySQL trigger trg_order_bu.
const NEXT_STATUS = {
  Created: ['Pending', 'Reverted'],
  Pending: ['Accepted', 'Reverted'],
  Accepted: ['Ready', 'Reverted'],
  Ready: ['Delivered'],
  Reverted: [],
  Delivered: []
};

function pageParams(query, maxLimit = 50) {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 10, 1), maxLimit);
  return { page, limit, offset: (page - 1) * limit };
}

function requireFields(body, fields) {
  for (const f of fields) {
    if (body[f] === undefined || body[f] === null || String(body[f]).trim() === '') {
      throw new HttpError(400, `"${f}" is required`);
    }
  }
}

const PERSONAL_EMAIL_DOMAINS = new Set([
  'gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.in',
  'hotmail.com', 'outlook.com', 'live.com', 'icloud.com',
  'me.com', 'aol.com', 'proton.me', 'protonmail.com',
  'rediffmail.com', 'zoho.com', 'yandex.com', 'mail.com',
]);

const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const isUniversityEmail = (s) => {
  if (!isEmail(String(s || '').trim())) return false;
  const domain = String(s).trim().toLowerCase().split('@')[1];
  if (PERSONAL_EMAIL_DOMAINS.has(domain)) return false;
  return /(\.edu(\.[a-z]{2,})?$|\.ac\.[a-z]{2,}$|\.ernet\.[a-z]{2,}$|univ|college|campus|institute|hostel)/i.test(domain);
};
const isPhone = (s) => {
  const trimmed = String(s || '').trim();
  const digits = trimmed.replace(/\D/g, '');
  return /^[0-9+\-().\s]{7,25}$/.test(trimmed) && digits.length >= 7 && digits.length <= 15;
};
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));

module.exports = { STATUSES, NEXT_STATUS, pageParams, requireFields, isEmail, isUniversityEmail, isPhone, isDate };
