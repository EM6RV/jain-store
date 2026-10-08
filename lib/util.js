// أدوات مساعدة مشتركة
const crypto = require('node:crypto');

// حماية النصوص قبل وضعها في HTML
const h = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// تنسيق السعر بالدينار الليبي
const money = (n) => {
  const v = Number(n || 0);
  return (Number.isInteger(v) ? v : v.toFixed(2)) + ' د.ل';
};

// رابط لطيف من الاسم (يقبل العربي)
const slugify = (s) => String(s || '').trim().toLowerCase()
  .replace(/[\s_]+/g, '-').replace(/[^\p{L}\p{N}-]+/gu, '').replace(/-+/g, '-').replace(/^-|-$/g, '') || ('p-' + Date.now().toString(36));

const parseImages = (p) => { try { const a = JSON.parse(p.images || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };
// محتويات الباكج: "علبة + كيس هدية + كرت" ← قائمة
const packItems = (s) => String(s || '').split(/[+\n،,]/).map(x => x.trim()).filter(Boolean);
const list = (s) => String(s || '').split(',').map(x => x.trim()).filter(Boolean);

const STATUSES = {
  new: { label: 'جديد', color: '#D14D9B' },
  confirmed: { label: 'مؤكد', color: '#7B61FF' },
  preparing: { label: 'قيد التجهيز', color: '#E08A1E' },
  shipped: { label: 'تم الشحن', color: '#1E88E5' },
  delivered: { label: 'تم التوصيل', color: '#2E9D5B' },
  cancelled: { label: 'ملغي', color: '#8A7F85' }
};

// رقم ليبي: 09XXXXXXXX (يقبل +218 أو 218 ويحوّلها)
function normalizePhone(p) {
  let d = String(p || '').replace(/[^\d]/g, '');
  d = d.replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c));
  if (d.startsWith('00218')) d = '0' + d.slice(5);
  else if (d.startsWith('218')) d = '0' + d.slice(3);
  else if (d.length === 9 && d.startsWith('9')) d = '0' + d;
  return /^09[1-6]\d{7}$/.test(d) ? d : null;
}
// تحويل الأرقام العربية ٠١٢ إلى 012 قبل التحقق
const toLatinDigits = (s) => String(s || '').replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c));

const waNumber = (n) => {
  let d = String(n || '').replace(/[^\d]/g, '');
  if (d.startsWith('0')) d = '218' + d.slice(1);
  return d;
};
const waLink = (number, text) => `https://wa.me/${waNumber(number)}${text ? '?text=' + encodeURIComponent(text) : ''}`;

// التاريخ بتوقيت ليبيا
function fmtDate(s, withTime = true) {
  if (!s) return '';
  const d = new Date(String(s).replace(' ', 'T') + (String(s).endsWith('Z') ? '' : 'Z'));
  return d.toLocaleString('ar-LY', { timeZone: 'Africa/Tripoli', year: 'numeric', month: 'short', day: 'numeric', ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}) });
}

const orderCode = () => 'JN-' + Array.from(crypto.randomBytes(5)).map(b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');

const orderToken = (code) => crypto.createHmac('sha256', process.env.SESSION_SECRET || 'jain-order').update(code).digest('base64url').slice(0, 16);

// رابط الصورة المصغّرة (للبطاقات والقوائم) — الصورة الكبيرة تبقى لصفحة المنتج
const thumb = (u) => (u && /^\/media\/\d+/.test(u) && !u.includes('?')) ? u + '?t=1' : (u || '');

module.exports = { thumb, h, money, slugify, parseImages, packItems, list, STATUSES, normalizePhone, toLatinDigits, waLink, waNumber, fmtDate, orderCode, orderToken };
