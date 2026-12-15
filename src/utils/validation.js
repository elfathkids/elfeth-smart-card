const crypto = require('crypto');

/**
 * Normalizes phone numbers (including converting Arabic-Indic digits and 00 prefixes).
 */
function normalizePhone(input) {
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  const western = String(input || '').replace(/[٠-٩]/g, (d) => String(arabicDigits.indexOf(d)));
  let cleaned = western.replace(/[\s\-().]/g, '');
  if (cleaned.startsWith('00')) {
    cleaned = '+' + cleaned.slice(2);
  }
  cleaned = cleaned.replace(/[^\d+]/g, '');
  return cleaned;
}

/**
 * Validates customer name and phone number.
 */
function validateRegistration({ name, phone }) {
  const cleanName = String(name || '').trim().replace(/\s+/g, ' ');
  const cleanPhone = normalizePhone(phone);

  if (cleanName.length < 2 || cleanName.length > 80) {
    return { valid: false, error: 'يرجى إدخال الاسم الكامل بشكل صحيح (حرفان على الأقل).' };
  }

  const digitsOnly = cleanPhone.replace(/\D/g, '');
  if (digitsOnly.length < 8 || digitsOnly.length > 15) {
    return { valid: false, error: 'يرجى إدخال رقم هاتف صحيح (من 8 إلى 15 رقماً).' };
  }

  return {
    valid: true,
    name: cleanName,
    phone: cleanPhone
  };
}

/**
 * Generates a deterministic yet readable member ID from phone number.
 */
function generateMemberId(phone) {
  const hash = crypto.createHash('sha256').update(String(phone)).digest('hex').slice(0, 6).toUpperCase();
  return `VIP-${hash}`;
}

/**
 * Detects device family from User-Agent.
 */
function detectDevice(userAgent = '') {
  const ua = String(userAgent).toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return 'iPhone / iOS';
  if (/android/.test(ua)) return 'Android';
  return 'Web / Desktop';
}

module.exports = {
  normalizePhone,
  validateRegistration,
  generateMemberId,
  detectDevice
};
