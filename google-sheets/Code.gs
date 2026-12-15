/**
 * Google Apps Script لربط بطاقة المحل الذكية بجدول Google Sheets مباشرة.
 *
 * خطوات التفعيل (دقيقتان فقط):
 * 1. افتح جدول Google Sheets جديد.
 * 2. من القائمة العلوية اختر: Extensions (الإضافات) > Apps Script.
 * 3. امسح الكود الموجود والصق هذا الكود بالكامل، ثم احفظ (Ctrl+S).
 * 4. اضغط Deploy (نشر) > New deployment (نشر جديد).
 * 5. اختر النوع: Web app (تطبيق ويب).
 * 6. Execute as: Me (أنا)
 *    Who has access: Anyone (أي شخص)
 * 7. اضغط Deploy وانسخ رابط Web app URL وضعه في ملف .env أمام GOOGLE_SHEETS_WEBHOOK_URL.
 */

const SHEET_NAME = 'الزبائن';
// اختياري: ضع كلمة سر مطابقة لـ GOOGLE_SHEETS_SECRET في .env لحماية الرابط
const SECRET_TOKEN = '';

function getOrCreateSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }

  if (sheet.getLastRow() === 0) {
    sheet.appendRow([
      'تاريخ التسجيل',
      'رقم العضوية',
      'الاسم الكامل',
      'رقم الهاتف',
      'نوع الجهاز',
      'المصدر',
      'حالة الاشتراك'
    ]);
    sheet.getRange(1, 1, 1, 7).setFontWeight('bold').setBackground('#0F172A').setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
  }

  return sheet;
}

function normalizePhone(rawPhone) {
  let digits = String(rawPhone || '').replace(/[^\d+]/g, '');
  if (digits.startsWith('00')) {
    digits = '+' + digits.slice(2);
  }
  return digits;
}

function findExistingMember(sheet, normalizedPhone) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return null;

  const data = sheet.getRange(2, 1, lastRow - 1, 4).getValues();
  for (let i = 0; i < data.length; i++) {
    const rowPhone = normalizePhone(String(data[i][3]).replace(/^'/, ''));
    if (rowPhone === normalizedPhone) {
      return {
        row: i + 2,
        memberId: String(data[i][1]),
        name: String(data[i][2])
      };
    }
  }
  return null;
}

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  return jsonResponse({
    ok: true,
    service: 'Smart Loyalty Card Google Sheets Webhook',
    sheet: SHEET_NAME
  });
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    if (SECRET_TOKEN && body.secret !== SECRET_TOKEN) {
      return jsonResponse({ ok: false, error: 'Unauthorized' });
    }

    const name = String(body.name || '').trim();
    const phone = normalizePhone(body.phone);
    const device = String(body.device || 'unknown').trim();
    const source = String(body.source || 'cashier').trim();
    const memberId = String(body.memberId || ('VIP-' + Date.now().toString().slice(-6)));

    if (!name || !phone) {
      return jsonResponse({ ok: false, error: 'الاسم ورقم الهاتف مطلوبان' });
    }

    const sheet = getOrCreateSheet();
    const existing = findExistingMember(sheet, phone);

    if (existing) {
      return jsonResponse({
        ok: true,
        existing: true,
        memberId: existing.memberId,
        name: existing.name,
        phone: phone
      });
    }

    const timestamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
    // نضع علامة ' قبل الرقم ليحتفظ Google Sheets بالصفر الأول مثل 0550...
    sheet.appendRow([
      timestamp,
      memberId,
      name,
      "'" + phone,
      device,
      source,
      'نشط'
    ]);

    return jsonResponse({
      ok: true,
      existing: false,
      memberId: memberId,
      name: name,
      phone: phone
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  }
}
