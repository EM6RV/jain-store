// ===============================================
// أدوات HTTP: الراوتر، الكوكيز، الجلسات، قراءة النماذج ورفع الملفات، الملفات الثابتة
// مكتوبة بدون أي مكتبة خارجية حتى يعمل المشروع بدون مشاكل تثبيت
// ===============================================
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');

// ---------- الراوتر ----------
class Router {
  constructor() { this.routes = []; }
  add(method, pattern, ...handlers) {
    const keys = [];
    const rx = new RegExp('^' + pattern.replace(/\/:([a-zA-Z_]+)/g, (_, k) => { keys.push(k); return '/([^/]+)'; }) + '/?$');
    this.routes.push({ method, rx, keys, handlers });
  }
  get(p, ...h) { this.add('GET', p, ...h); }
  post(p, ...h) { this.add('POST', p, ...h); }
  match(method, pathname) {
    for (const r of this.routes) {
      if (r.method !== method) continue;
      const m = pathname.match(r.rx);
      if (m) {
        const params = {};
        r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
        return { route: r, params };
      }
    }
    return null;
  }
}

// ---------- الكوكيز والجلسة الموقّعة ----------
function parseCookies(header) {
  const out = {};
  (header || '').split(';').forEach(p => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}

const SESSION_COOKIE = 'jain_s';
function sessionSecret() {
  return process.env.SESSION_SECRET || ('jain-local-secret-' + (process.env.ADMIN_PASSWORD || 'jain2026'));
}
function sign(value) {
  return crypto.createHmac('sha256', sessionSecret()).update(value).digest('base64url');
}
function readSession(req) {
  const raw = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  if (!raw) return {};
  const [data, sig] = raw.split('.');
  if (!data || !sig) return {};
  const expected = sign(data);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return {};
  try {
    const s = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (s.exp && s.exp < Date.now()) return {};
    return s;
  } catch { return {}; }
}
function writeSession(res, session, secure) {
  const s = { ...session, exp: Date.now() + 1000 * 60 * 60 * 24 * 7 }; // أسبوع
  const data = Buffer.from(JSON.stringify(s)).toString('base64url');
  const cookie = `${SESSION_COOKIE}=${data}.${sign(data)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 7}${secure ? '; Secure' : ''}`;
  res.setHeader('Set-Cookie', cookie);
}

// ---------- قراءة جسم الطلب ----------
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', c => {
      size += c.length;
      if (size > limit) { reject(Object.assign(new Error('الملف أو الطلب كبير جداً'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

// يجمع الحقول المتكررة في مصفوفة (مثل checkbox متعدد)
function addField(obj, key, val) {
  if (key in obj) obj[key] = [].concat(obj[key], val);
  else obj[key] = val;
}

function parseMultipart(buf, boundary) {
  const fields = {}; const files = [];
  const delim = Buffer.from('--' + boundary);
  let pos = buf.indexOf(delim);
  while (pos !== -1) {
    pos += delim.length;
    if (buf[pos] === 45 && buf[pos + 1] === 45) break; // "--" نهاية
    pos += 2; // \r\n
    const headEnd = buf.indexOf('\r\n\r\n', pos);
    if (headEnd === -1) break;
    const head = buf.slice(pos, headEnd).toString('utf8');
    const next = buf.indexOf(delim, headEnd + 4);
    if (next === -1) break;
    const content = buf.slice(headEnd + 4, next - 2);
    const name = (head.match(/name="([^"]*)"/) || [])[1];
    const filename = (head.match(/filename="([^"]*)"/) || [])[1];
    const type = (head.match(/Content-Type:\s*([^\r\n]+)/i) || [])[1] || 'application/octet-stream';
    if (name) {
      if (filename !== undefined) { if (filename && content.length) files.push({ field: name, filename, type, data: content }); }
      else addField(fields, name, content.toString('utf8'));
    }
    pos = next;
  }
  return { fields, files };
}

// لوحة التحكم ترسل مع كل صورة نسخة مصغّرة اسمها يبدأ بـ __thumb__ مباشرة بعدها
// نربطها بالصورة الأصلية ونشيلها من القائمة حتى تبقى بقية الكود كما هي
function pairThumbs(files) {
  const out = [];
  for (const f of files) {
    if (f.filename.startsWith('__thumb__')) {
      const prev = out[out.length - 1];
      if (prev && prev.field === f.field && !prev.thumb) prev.thumb = f;
      continue;
    }
    out.push(f);
  }
  return out;
}

async function parseBody(req) {
  const type = req.headers['content-type'] || '';
  if (type.startsWith('multipart/form-data')) {
    const boundary = (type.match(/boundary=(?:"([^"]+)"|([^;]+))/) || []).slice(1).find(Boolean);
    const buf = await readBody(req, 40 * 1024 * 1024);
    const { fields, files } = parseMultipart(buf, boundary);
    req.body = fields; req.files = pairThumbs(files);
  } else if (type.startsWith('application/json')) {
    const buf = await readBody(req, 1024 * 1024);
    try { req.body = JSON.parse(buf.toString('utf8') || '{}'); } catch { req.body = {}; }
  } else if (type.startsWith('application/x-www-form-urlencoded')) {
    const buf = await readBody(req, 2 * 1024 * 1024);
    req.body = {};
    for (const [k, v] of new URLSearchParams(buf.toString('utf8'))) addField(req.body, k, v);
  } else {
    req.body = {};
  }
  req.files = req.files || [];
}

// ---------- الملفات الثابتة ----------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8'
};
function serveStatic(root, req, res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return false; }
  const file = path.normalize(path.join(root, rel));
  if (!file.startsWith(root)) return false;
  let stat;
  try { stat = fs.statSync(file); } catch { return false; }
  if (!stat.isFile()) return false;
  const ext = path.extname(file).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  const etag = `"${stat.size.toString(16)}-${stat.mtimeMs.toString(16)}"`;
  if (req.headers['if-none-match'] === etag) { res.writeHead(304); res.end(); return true; }
  const headers = { 'Content-Type': type, ETag: etag, 'Cache-Control': /\/(images|uploads)\//.test(pathname) ? 'public, max-age=604800' : 'public, max-age=3600' };
  const gz = /text|javascript|svg|json/.test(type) && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  if (gz) {
    headers['Content-Encoding'] = 'gzip'; headers['Vary'] = 'Accept-Encoding';
    res.writeHead(200, headers);
    fs.createReadStream(file).pipe(zlib.createGzip()).pipe(res);
  } else {
    headers['Content-Length'] = stat.size;
    res.writeHead(200, headers);
    fs.createReadStream(file).pipe(res);
  }
  return true;
}

// ---------- أدوات الرد ----------
function decorate(req, res) {
  res.html = (body, status = 200) => {
    const buf = Buffer.from(body, 'utf8');
    const headers = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' };
    if (/\bgzip\b/.test(req.headers['accept-encoding'] || '') && buf.length > 1024) {
      headers['Content-Encoding'] = 'gzip'; headers['Vary'] = 'Accept-Encoding';
      const z = zlib.gzipSync(buf); headers['Content-Length'] = z.length;
      res.writeHead(status, headers); res.end(z);
    } else {
      headers['Content-Length'] = buf.length;
      res.writeHead(status, headers); res.end(buf);
    }
  };
  res.json = (obj, status = 200) => {
    const body = JSON.stringify(obj);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(body);
  };
  res.redirect = (to) => { res.writeHead(303, { Location: to }); res.end(); };
}

module.exports = { Router, readSession, writeSession, parseBody, serveStatic, decorate, parseCookies };
