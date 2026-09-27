// ===============================================
// رفع الصور
// - إذا وضعت مفاتيح Cloudinary: الصور تُرفع هناك (مهم على Render لأن ملفاته تُمسح عند إعادة التشغيل)
// - بدونها: تُحفظ في public/uploads على جهازك
// ===============================================
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const UPLOAD_DIR = path.join(__dirname, '..', 'public', 'uploads');
const ALLOWED = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'video/mp4': '.mp4', 'video/webm': '.webm', 'video/quicktime': '.mov' };

const hasCloudinary = () => !!(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);

async function uploadToCloudinary(file) {
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = 'jain-store';
  const toSign = `folder=${folder}&timestamp=${timestamp}${process.env.CLOUDINARY_API_SECRET}`;
  const signature = crypto.createHash('sha1').update(toSign).digest('hex');
  const form = new FormData();
  form.append('file', new Blob([file.data], { type: file.type }), file.filename);
  form.append('api_key', process.env.CLOUDINARY_API_KEY);
  form.append('timestamp', String(timestamp));
  form.append('folder', folder);
  form.append('signature', signature);
  const r = await fetch(`https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/auto/upload`, { method: 'POST', body: form });
  const data = await r.json();
  if (!r.ok) throw new Error('Cloudinary: ' + (data.error && data.error.message || r.status));
  // ضغط تلقائي وصيغة مناسبة لكل متصفح
  return data.resource_type === 'image'
    ? data.secure_url.replace('/upload/', '/upload/f_auto,q_auto,w_1400/')
    : data.secure_url.replace('/upload/', '/upload/q_auto/');
}

function saveLocal(file) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const name = Date.now().toString(36) + '-' + crypto.randomBytes(4).toString('hex') + ALLOWED[file.type];
  fs.writeFileSync(path.join(UPLOAD_DIR, name), file.data);
  return '/uploads/' + name;
}

// يرفع ملفاً واحداً ويرجع رابطه
async function upload(file) {
  if (!ALLOWED[file.type]) throw new Error('نوع الملف غير مدعوم: ' + file.filename);
  const max = file.type.startsWith('video/') ? 40 : 10;
  if (file.data.length > max * 1024 * 1024) throw new Error(`الملف ${file.filename} أكبر من ${max} ميغا`);
  return hasCloudinary() ? uploadToCloudinary(file) : saveLocal(file);
}

async function uploadMany(files, field) {
  const out = [];
  for (const f of files.filter(f => !field || f.field === field)) out.push(await upload(f));
  return out;
}

module.exports = { upload, uploadMany, hasCloudinary };
