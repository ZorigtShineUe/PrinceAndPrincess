// Shine UE School — Шинэ жилийн ханхүү, гүнж сонгох сервер (компьютер дээр ажиллуулах).
// Нэмэлт сан шаардлагагүй (зөвхөн GSAP-ийг node_modules-оос үйлчилнэ).
// API нь lib/app.js-д байгаа — Vercel дээр api/index.js мөн түүнийг ашиглана.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { handle, siteUrl, ADMIN_PASSWORD } = require('./lib/app');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const GSAP_DIR = path.join(__dirname, 'node_modules', 'gsap', 'dist');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.map': 'application/json',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
};

function notFound(res) {
  res.writeHead(404, { 'Content-Type': MIME['.json'] });
  res.end(JSON.stringify({ error: 'Олдсонгүй' }));
}

function sendFile(res, file) {
  fs.readFile(file, (err, buf) => {
    if (err) return notFound(res);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
    res.end(buf);
  });
}

// Бичлэг том тул санах ойд бүтнээр уншихгүй, браузерын асуусан хэсгийг (Range) урсгана
function sendVideo(req, res, file) {
  fs.stat(file, (err, st) => {
    if (err || !st.size) return notFound(res);
    const head = { 'Content-Type': MIME['.mp4'], 'Accept-Ranges': 'bytes', ETag: `"${st.size.toString(16)}-${Math.round(st.mtimeMs).toString(16)}"` };
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    let start = 0;
    let end = st.size - 1;
    if (m && (m[1] || m[2])) {
      if (m[1]) {
        start = Number(m[1]);
        if (m[2]) end = Math.min(end, Number(m[2]));
      } else start = Math.max(0, st.size - Number(m[2]));
      if (start > end) {
        res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
        return res.end();
      }
      head['Content-Range'] = `bytes ${start}-${end}/${st.size}`;
    }
    res.writeHead(head['Content-Range'] ? 206 : 200, { ...head, 'Content-Length': end - start + 1 });
    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(file, { start, end });
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  });
}

// baseDir-ээс гадагш гарах замыг хориглоно
function safeJoin(baseDir, rel) {
  const full = path.normalize(path.join(baseDir, decodeURIComponent(rel)));
  return full.startsWith(baseDir) ? full : null;
}

const server = http.createServer(async (req, res) => {
  try {
    if (await handle(req, res)) return;
    const url = siteUrl(req);
    if (url.pathname.startsWith('/vendor/gsap/')) {
      const f = safeJoin(GSAP_DIR, url.pathname.slice('/vendor/gsap/'.length));
      return f ? sendFile(res, f) : notFound(res);
    }
    let rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (rel === 'admin' || rel === 'reveal' || rel === 'lucky') rel += '.html';
    const f = safeJoin(PUBLIC_DIR, rel);
    if (f && f.endsWith('.mp4')) return sendVideo(req, res, f);
    return f ? sendFile(res, f) : notFound(res);
  } catch {
    if (res.headersSent) res.destroy();
    else notFound(res);
  }
});

// Санаандгүй алдаанаас болж баярын үеэр сайт зогсохгүй: тэмдэглээд үргэлжлүүлнэ
process.on('uncaughtException', (err) => {
  fs.appendFile(path.join(__dirname, 'data', 'errors.log'), `${new Date().toISOString()} ${err.stack || err}\n`, () => {});
});
server.on('error', (err) => {
  if (server.listening) return; // ганц холболтын алдаа
  const busy = err.code === 'EADDRINUSE';
  console.log(busy
    ? `\n  Сервер аль хэдийн ажиллаж байна: http://localhost:${PORT}\n  Энэ цонхыг хааж болно.\n`
    : `\n  Сервер асаагүй: ${err.message}\n`);
  process.exit(busy ? 3 : 1);
});

server.listen(PORT, () => {
  const nets = require('os').networkInterfaces();
  const lan = Object.values(nets).flat().filter((n) => n && n.family === 'IPv4' && !n.internal).map((n) => n.address);
  console.log(`\n  Шинэ жилийн ханхүү, гүнж — сервер ажиллаж байна`);
  console.log(`  Энэ компьютер:   http://localhost:${PORT}`);
  lan.forEach((ip) => console.log(`  Сүлжээнд:        http://${ip}:${PORT}`));
  console.log(`  Админ:           http://localhost:${PORT}/admin   (нууц үг: ${ADMIN_PASSWORD})`);
  console.log(`  Тодруулах дэлгэц: http://localhost:${PORT}/reveal\n`);
});
