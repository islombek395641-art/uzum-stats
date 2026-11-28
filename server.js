// Uzum Seller Pro - Statistika va Tahlil Ilovasi (PWA)
// Ishga tushirish: node server.js  ->  http://localhost:3000
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const DIR = process.env.DATA_DIR || __dirname;
const DB_FILE = path.join(DIR, 'uzum_stats.json');

let db = { accounts: {}, sessions: {} };
try {
  const raw = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  db.accounts = raw.accounts && typeof raw.accounts === 'object' ? raw.accounts : {};
  db.sessions = raw.sessions && typeof raw.sessions === 'object' ? raw.sessions : {};
} catch (e) {}

let writeQueue = Promise.resolve();
function saveDB() {
  const snapshot = JSON.stringify(db, null, 2);
  writeQueue = writeQueue
    .then(async () => {
      const tmpFile = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
      await fs.promises.writeFile(tmpFile, snapshot, 'utf8');
      await fs.promises.rename(tmpFile, DB_FILE);
    })
    .catch(err => console.error('Bazani saqlashda xatolik:', err));
  return writeQueue;
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(String(password), salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function createSession(email) {
  const token = crypto.randomBytes(32).toString('hex');
  db.sessions[token] = { email, createdAt: Date.now() };
  return token;
}

function getSessionEmail(req) {
  const authHeader = req.headers['authorization'] || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token || !Object.prototype.hasOwnProperty.call(db.sessions, token)) return null;
  const sess = db.sessions[token];
  if (!sess || !db.accounts[sess.email]) return null;
  return sess.email;
}

function createDefaultStats(email) {
  const localPart = email.split('@')[0].replace(/[^a-zA-Z0-9._-]/g, ' ').trim().toUpperCase();
  const shopName = (localPart || 'UZUM STORE') + ' MARKET';
  return {
    shopName,
    email,
    daily: {
      revenue: 4850000,
      profit: 1640000,
      orders: 42,
      cancelled: 2,
      views: 1840,
      avgCheck: 115476,
      commission: 680000,
      chartLabels: ['09:00', '11:00', '13:00', '15:00', '17:00', '19:00', '21:00'],
      chartData: [420000, 780000, 610000, 950000, 840000, 720000, 530000]
    },
    monthly: {
      revenue: 128450000,
      profit: 43200000,
      orders: 1120,
      cancelled: 34,
      views: 48900,
      avgCheck: 114687,
      commission: 17980000,
      chartLabels: ['1-hafta', '2-hafta', '3-hafta', '4-hafta'],
      chartData: [28400000, 31900000, 34200000, 33950000]
    },
    yearly: {
      revenue: 1485000000,
      profit: 498000000,
      orders: 12840,
      cancelled: 390,
      views: 562000,
      avgCheck: 115654,
      commission: 207900000,
      chartLabels: ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyun', 'Iyul', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'],
      chartData: [95, 102, 118, 110, 125, 130, 122, 138, 142, 149, 154, 170].map(x => x * 1000000)
    },
    products: [
      { id: 1, name: 'Simsiz quloqchin AirPro Max', sku: 'UZ-1042', price: 185000, sold: 340, revenue: 62900000, stock: 48, rating: 4.9 },
      { id: 2, name: 'Smart soat Ultra Series 9', sku: 'UZ-2089', price: 240000, sold: 215, revenue: 51600000, stock: 23, rating: 4.8 },
      { id: 3, name: 'Powerbank 20000 mAh Fast Charge', sku: 'UZ-3310', price: 165000, sold: 190, revenue: 31350000, stock: 64, rating: 4.9 },
      { id: 4, name: 'Avtomobil uchun telefon ushlagich', sku: 'UZ-4105', price: 65000, sold: 410, revenue: 26650000, stock: 112, rating: 4.7 },
      { id: 5, name: 'LED stol lampasi sensorli', sku: 'UZ-5012', price: 120000, sold: 145, revenue: 17400000, stock: 19, rating: 4.8 }
    ],
    recentOrders: [
      { id: '#UZ-9841', item: 'Simsiz quloqchin AirPro Max', amount: 185000, status: 'Yetkazildi', time: '14 daqiqa oldin' },
      { id: '#UZ-9840', item: 'Smart soat Ultra Series 9', amount: 240000, status: 'Yig‘ilmoqda', time: '38 daqiqa oldin' },
      { id: '#UZ-9839', item: 'Powerbank 20000 mAh', amount: 165000, status: 'Yetkazildi', time: '1 soat oldin' },
      { id: '#UZ-9838', item: 'Avto telefon ushlagich (2 dona)', amount: 130000, status: 'Yo‘lda', time: '2 soat oldin' }
    ]
  };
}

function readBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', d => {
      total += d.length;
      if (total > maxBytes) {
        reject(new Error("So'rov hajmi juda katta"));
        req.destroy();
        return;
      }
      chunks.push(d);
    });
    req.on('end', () => {
      if (total > maxBytes) return;
      try {
        const str = Buffer.concat(chunks).toString('utf8').trim();
        resolve(str ? JSON.parse(str) : {});
      } catch (e) {
        reject(new Error("Noto'g'ri JSON format"));
      }
    });
    req.on('error', reject);
  });
}

const sendJSON = (res, code, data) => {
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(data));
};

const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#7000FF"/>
      <stop offset="100%" stop-color="#A100FF"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="115" fill="url(#g)"/>
  <path d="M150 150v120c0 62 44 104 106 104s106-42 106-104V150h-54v118c0 32-21 54-52 54s-52-22-52-54V150h-54z" fill="#fff"/>
  <circle cx="385" cy="135" r="32" fill="#00E676"/>
</svg>`;

const MANIFEST = JSON.stringify({
  name: 'Uzum Seller Analytics',
  short_name: 'Uzum Stats',
  description: 'Uzum Market sotuvchilar uchun kunlik, oylik va yillik tushum statistikasi',
  start_url: '/',
  display: 'standalone',
  background_color: '#0b0914',
  theme_color: '#7000FF',
  icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }]
});

const SW_CODE = `
const CACHE_NAME = 'uzum-stats-v1';
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll(['/', '/manifest.json', '/icon.svg'])).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))).then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).pathname.startsWith('/api/')) return;
  e.respondWith(
    fetch(e.request).catch(() => caches.match(e.request))
  );
});
`;

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

    if (req.method === 'GET' && (u.pathname === '/' || u.pathname === '/index.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(PAGE);
    }
    if (req.method === 'GET' && u.pathname === '/manifest.json') {
      res.writeHead(200, { 'Content-Type': 'application/manifest+json; charset=utf-8' });
      return res.end(MANIFEST);
    }
    if (req.method === 'GET' && u.pathname === '/sw.js') {
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(SW_CODE);
    }
    if (req.method === 'GET' && u.pathname === '/icon.svg') {
      res.writeHead(200, { 'Content-Type': 'image/svg+xml' });
      return res.end(ICON_SVG);
    }

    if (req.method === 'POST' && u.pathname === '/api/login') {
      const { email, password } = await readBody(req);
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return sendJSON(res, 400, { error: "To'g'ri email manzilini kiriting" });
      }
      if (!password || String(password).length < 4) {
        return sendJSON(res, 400, { error: "Parol kamida 4 ta belgidan iborat bo'lsin" });
      }

      if (!Object.prototype.hasOwnProperty.call(db.accounts, cleanEmail)) {
        db.accounts[cleanEmail] = {
          passHash: hashPassword(password),
          stats: createDefaultStats(cleanEmail)
        };
        const token = createSession(cleanEmail);
        await saveDB();
        return sendJSON(res, 200, { ok: true, token, stats: db.accounts[cleanEmail].stats });
      }

      if (!verifyPassword(password, db.accounts[cleanEmail].passHash)) {
        return sendJSON(res, 401, { error: "Email yoki parol noto'g'ri!" });
      }

      const token = createSession(cleanEmail);
      await saveDB();
      return sendJSON(res, 200, { ok: true, token, stats: db.accounts[cleanEmail].stats });
    }

    if (req.method === 'GET' && u.pathname === '/api/session') {
      const email = getSessionEmail(req);
      if (!email) return sendJSON(res, 401, { error: 'Sessiya muddati tugagan yoki topilmadi' });
      return sendJSON(res, 200, { ok: true, stats: db.accounts[email].stats });
    }

    if (req.method === 'POST' && u.pathname === '/api/logout') {
      const authHeader = req.headers['authorization'] || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (token && Object.prototype.hasOwnProperty.call(db.sessions, token)) {
        delete db.sessions[token];
        await saveDB();
      }
      return sendJSON(res, 200, { ok: true });
    }

    if (req.method === 'POST' && u.pathname === '/api/add-sale') {
      const email = getSessionEmail(req);
      if (!email) return sendJSON(res, 401, { error: 'Avval tizimga kiring' });

      const { productName, amount, count } = await readBody(req);
      const sum = Number(amount);
      const qty = Math.floor(Number(count));

      if (!Number.isFinite(sum) || sum <= 0 || sum > 1e12) {
        return sendJSON(res, 400, { error: "Summani to'g'ri kiriting (0 dan katta bo'lsin)" });
      }
      if (!Number.isFinite(qty) || qty <= 0 || qty > 100000) {
        return sendJSON(res, 400, { error: "Soni kamida 1 ta bo'lsin" });
      }

      const acc = db.accounts[email];
      const cleanName = String(productName || '').trim() || 'Yangi mahsulot';
      const profit = Math.round(sum * 0.34);
      const comm = Math.round(sum * 0.14);

      ['daily', 'monthly', 'yearly'].forEach(period => {
        const pData = acc.stats[period];
        pData.revenue += sum;
        pData.profit += profit;
        pData.orders += qty;
        pData.commission += comm;
        pData.avgCheck = pData.orders > 0 ? Math.round(pData.revenue / pData.orders) : 0;
        if (Array.isArray(pData.chartData) && pData.chartData.length > 0) {
          pData.chartData[pData.chartData.length - 1] += sum;
        }
      });

      const existingProd = acc.stats.products.find(
        p => p.name.toLowerCase() === cleanName.toLowerCase()
      );
      if (existingProd) {
        existingProd.sold += qty;
        existingProd.revenue += sum;
        existingProd.price = Math.round(sum / qty);
        if (existingProd.stock > 0) {
          existingProd.stock = Math.max(0, existingProd.stock - qty);
        }
      } else {
        acc.stats.products.unshift({
          id: Date.now(),
          name: cleanName,
          sku: 'UZ-' + Math.floor(1000 + Math.random() * 9000),
          price: Math.round(sum / qty),
          sold: qty,
          revenue: sum,
          stock: 25,
          rating: 5.0
        });
      }
      acc.stats.products.sort((a, b) => b.revenue - a.revenue);
      acc.stats.products = acc.stats.products.slice(0, 10);

      acc.stats.recentOrders.unshift({
        id: '#UZ-' + Math.floor(1000 + Math.random() * 9000),
        item: `${cleanName} (${qty} dona)`,
        amount: sum,
        status: 'Yangi buyurtma',
        time: 'Hozirgina'
      });
      acc.stats.recentOrders = acc.stats.recentOrders.slice(0, 10);

      await saveDB();
      return sendJSON(res, 200, { ok: true, stats: acc.stats });
    }

    res.writeHead(404);
    res.end('Not found');
  } catch (err) {
    sendJSON(res, 400, { error: err.message || 'Server xatosi' });
  }
});

// ====================== INTERFEYS (HTML / CSS / JS) ======================
var PAGE = (function(){/*
<!DOCTYPE html>
<html lang="uz" data-theme="dark">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<meta name="theme-color" content="#7000FF">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Uzum Stats">
<link rel="manifest" href="/manifest.json">
<link rel="icon" type="image/svg+xml" href="/icon.svg">
<link rel="apple-touch-icon" href="/icon.svg">
<title>Uzum Seller Analytics</title>
<style>
:root {
  --bg: #0b0914;
  --card: #151226;
  --card-hover: #1d1836;
  --text: #f8f9fa;
  --sub: #9ca3af;
  --primary: #7000FF;
  --primary-light: #9b4dff;
  --green: #00e676;
  --red: #ff5252;
  --orange: #ffab40;
  --border: rgba(255,255,255,0.08);
  --input: #1e1938;
}
[data-theme="light"] {
  --bg: #f3f4f8;
  --card: #ffffff;
  --card-hover: #f9fafb;
  --text: #111827;
  --sub: #6b7280;
  --primary: #7000FF;
  --primary-light: #8a2be2;
  --green: #059669;
  --red: #dc2626;
  --orange: #d97706;
  --border: rgba(0,0,0,0.08);
  --input: #f3f4f6;
}
* { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; }
body { background: var(--bg); color: var(--text); min-height: 100vh; transition: background .25s, color .25s; }
.hidden { display: none !important; }

.auth-wrap {
  min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 20px;
  background: radial-gradient(circle at top right, rgba(112,0,255,0.25), transparent 50%),
              radial-gradient(circle at bottom left, rgba(0,230,118,0.12), transparent 50%);
}
.auth-card {
  width: 100%; max-width: 400px; background: var(--card); border: 1px solid var(--border);
  border-radius: 24px; padding: 32px 26px; box-shadow: 0 20px 50px rgba(0,0,0,0.35); text-align: center;
}
.uzum-logo {
  width: 68px; height: 68px; border-radius: 20px; margin: 0 auto 14px;
  background: linear-gradient(135deg, #7000FF, #a100ff); display: flex; align-items: center;
  justify-content: center; font-size: 34px; font-weight: 900; color: #fff;
  box-shadow: 0 10px 25px rgba(112,0,255,0.45);
}
.auth-card h1 { font-size: 24px; font-weight: 700; margin-bottom: 6px; }
.auth-card p { color: var(--sub); font-size: 14px; margin-bottom: 24px; }
.field { text-align: left; margin-bottom: 14px; }
.field label { display: block; font-size: 12px; color: var(--sub); margin-bottom: 6px; font-weight: 600; }
.field input {
  width: 100%; padding: 13px 15px; border-radius: 14px; border: 1px solid var(--border);
  background: var(--input); color: var(--text); font-size: 15px; outline: none; transition: .2s;
}
.field input:focus { border-color: var(--primary); box-shadow: 0 0 0 3px rgba(112,0,255,0.2); }
.btn-main {
  width: 100%; padding: 14px; border: none; border-radius: 14px; font-size: 15px; font-weight: 700;
  color: #fff; background: linear-gradient(135deg, #7000FF, #9024ff); cursor: pointer;
  margin-top: 6px; transition: transform .15s, box-shadow .15s;
}
.btn-main:disabled { opacity: .6; cursor: not-allowed; }
.btn-main:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 8px 20px rgba(112,0,255,0.4); }
.btn-install {
  width: 100%; padding: 12px; border: 1px solid rgba(0,230,118,0.4); border-radius: 14px;
  background: rgba(0,230,118,0.12); color: var(--green); font-weight: 600; font-size: 14px;
  cursor: pointer; margin-top: 12px;
}
.err-msg { color: var(--red); font-size: 13px; min-height: 20px; margin-bottom: 8px; }

.topbar {
  position: sticky; top: 0; z-index: 20; background: var(--card); border-bottom: 1px solid var(--border);
  padding: 12px 20px; display: flex; align-items: center; justify-content: space-between; gap: 12px;
}
.brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
.brand-icon {
  width: 38px; height: 38px; border-radius: 11px; background: linear-gradient(135deg, #7000FF, #a100ff);
  display: flex; align-items: center; justify-content: center; color: #fff; font-weight: 900; font-size: 20px; flex-shrink: 0;
}
.brand-info { min-width: 0; }
.brand-info h2 { font-size: 16px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.brand-info span { font-size: 12px; color: var(--sub); display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
.icon-btn {
  padding: 8px 12px; border-radius: 12px; border: 1px solid var(--border); background: var(--input);
  color: var(--text); font-size: 13px; font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 6px;
}
.icon-btn.green { background: rgba(0,230,118,0.15); color: var(--green); border-color: rgba(0,230,118,0.3); }
.icon-btn.red { color: var(--red); }

.container { max-width: 1150px; margin: 0 auto; padding: 20px 16px 60px; }

.controls-row {
  display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 20px;
}
.tabs {
  display: inline-flex; background: var(--card); padding: 5px; border-radius: 16px; border: 1px solid var(--border);
}
.tab {
  padding: 9px 20px; border-radius: 12px; border: none; background: transparent; color: var(--sub);
  font-weight: 600; font-size: 14px; cursor: pointer; transition: .2s;
}
.tab.active { background: var(--primary); color: #fff; box-shadow: 0 4px 12px rgba(112,0,255,0.35); }
.add-sale-btn {
  padding: 10px 18px; border-radius: 14px; border: none; background: var(--primary); color: #fff;
  font-weight: 600; font-size: 14px; cursor: pointer;
}

.kpi-grid {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 14px; margin-bottom: 20px;
}
.kpi {
  background: var(--card); border: 1px solid var(--border); border-radius: 20px; padding: 18px 20px;
  position: relative; overflow: hidden;
}
.kpi-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
.kpi-title { font-size: 13px; color: var(--sub); font-weight: 600; }
.badge { font-size: 12px; font-weight: 700; padding: 3px 8px; border-radius: 8px; }
.badge.up { background: rgba(0,230,118,0.15); color: var(--green); }
.kpi-val { font-size: 24px; font-weight: 800; letter-spacing: -0.5px; margin-bottom: 4px; }
.kpi-sub { font-size: 12px; color: var(--sub); }

.mid-grid { display: grid; grid-template-columns: 2fr 1fr; gap: 16px; margin-bottom: 20px; }
@media(max-width: 850px) { .mid-grid { grid-template-columns: 1fr; } }

.panel {
  background: var(--card); border: 1px solid var(--border); border-radius: 20px; padding: 20px;
}
.panel-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
.panel-head h3 { font-size: 16px; font-weight: 700; }

.chart-box {
  height: 210px; display: flex; align-items: flex-end; gap: 8px; padding-top: 24px;
  border-bottom: 1px solid var(--border);
}
.bar-col { flex: 1; display: flex; flex-direction: column; align-items: center; height: 100%; justify-content: flex-end; min-width: 0; }
.bar-val { font-size: 10px; color: var(--sub); margin-bottom: 5px; font-weight: 600; white-space: nowrap; }
.bar {
  width: 100%; max-width: 38px; border-radius: 8px 8px 3px 3px;
  background: linear-gradient(180deg, #9b4dff, #7000FF); transition: height .4s ease; min-height: 8px;
}
.bar:hover { filter: brightness(1.2); }
.bar-lbl { font-size: 11px; color: var(--sub); margin-top: 8px; font-weight: 600; white-space: nowrap; }

.stat-list { display: flex; flex-direction: column; gap: 14px; }
.stat-row { display: flex; justify-content: space-between; align-items: center; padding-bottom: 10px; border-bottom: 1px solid var(--border); }
.stat-row:last-child { border-bottom: none; padding-bottom: 0; }
.stat-row span { color: var(--sub); font-size: 13px; }
.stat-row strong { font-size: 15px; }

.bot-grid { display: grid; grid-template-columns: 1.4fr 1fr; gap: 16px; }
@media(max-width: 850px) { .bot-grid { grid-template-columns: 1fr; } }

.table-wrap { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; text-align: left; }
th { font-size: 12px; color: var(--sub); padding: 10px 8px; border-bottom: 1px solid var(--border); }
td { padding: 12px 8px; border-bottom: 1px solid var(--border); font-size: 13px; }
tr:last-child td { border-bottom: none; }
.sku { font-size: 11px; color: var(--sub); display: block; }
.pill { padding: 4px 9px; border-radius: 8px; font-size: 11px; font-weight: 700; background: rgba(112,0,255,0.18); color: var(--primary-light); white-space: nowrap; }

.modal {
  position: fixed; inset: 0; background: rgba(0,0,0,0.65); z-index: 50;
  display: flex; align-items: center; justify-content: center; padding: 16px;
}
.modal-card {
  background: var(--card); border: 1px solid var(--border); border-radius: 22px;
  padding: 24px; width: 100%; max-width: 380px;
}
.modal-card h3 { margin-bottom: 14px; font-size: 18px; }
</style>
</head>
<body>

<div id="authScreen" class="auth-wrap">
  <div class="auth-card">
    <div class="uzum-logo">U</div>
    <h1>Uzum Seller Stats</h1>
    <p>Do'koningizning kunlik, oylik va yillik tushumini kuzating</p>
    <div class="field">
      <label>Uzum Seller Email</label>
      <input id="emailInp" type="email" placeholder="seller@uzum.uz" autocomplete="username">
    </div>
    <div class="field">
      <label>Parol</label>
      <input id="passInp" type="password" placeholder="••••••••" autocomplete="current-password">
    </div>
    <div id="authErr" class="err-msg"></div>
    <button id="loginBtn" class="btn-main">Kirish va Statistikani ko'rish</button>
    <button class="btn-install installTrigger hidden">📲 Ilovani telefon / kompyuterga o'rnatish</button>
  </div>
</div>

<div id="appScreen" class="hidden">
  <header class="topbar">
    <div class="brand">
      <div class="brand-icon">U</div>
      <div class="brand-info">
        <h2 id="shopTitle">UZUM STORE</h2>
        <span id="shopEmail">seller@uzum.uz</span>
      </div>
    </div>
    <div class="actions">
      <button class="icon-btn green installTrigger hidden">📲 O'rnatish</button>
      <button id="themeToggle" class="icon-btn">🌙</button>
      <button id="logoutBtn" class="icon-btn red">Chiqish</button>
    </div>
  </header>

  <main class="container">
    <div class="controls-row">
      <div class="tabs">
        <button class="tab active" data-period="daily">Kunlik</button>
        <button class="tab" data-period="monthly">Oylik</button>
        <button class="tab" data-period="yearly">Yillik</button>
      </div>
      <button id="openSaleModal" class="add-sale-btn">+ Sotuv qo'shish</button>
    </div>

    <div class="kpi-grid">
      <div class="kpi">
        <div class="kpi-top">
          <span class="kpi-title">UMUMIY TUSHUM</span>
          <span class="badge up">+14.2%</span>
        </div>
        <div class="kpi-val" id="kpiRevenue">0 so'm</div>
        <div class="kpi-sub">Komissiyadan oldingi jami savdo</div>
      </div>
      <div class="kpi">
        <div class="kpi-top">
          <span class="kpi-title">SOF FOYDA</span>
          <span class="badge up">+18.5%</span>
        </div>
        <div class="kpi-val" style="color:var(--green)" id="kpiProfit">0 so'm</div>
        <div class="kpi-sub">Xarajat va komissiyadan tashqari</div>
      </div>
      <div class="kpi">
        <div class="kpi-top">
          <span class="kpi-title">BUYURTMALAR SONI</span>
          <span class="badge up">+9.4%</span>
        </div>
        <div class="kpi-val" id="kpiOrders">0 ta</div>
        <div class="kpi-sub" id="kpiCancelled">Bekor qilingan: 0 ta</div>
      </div>
      <div class="kpi">
        <div class="kpi-top">
          <span class="kpi-title">O'RTACHA CHEK</span>
          <span class="badge up">+4.1%</span>
        </div>
        <div class="kpi-val" id="kpiAvg">0 so'm</div>
        <div class="kpi-sub" id="kpiViews">Ko'rishlar: 0</div>
      </div>
    </div>

    <div class="mid-grid">
      <div class="panel">
        <div class="panel-head">
          <h3 id="chartTitle">Kunlik tushum dinamikasi</h3>
          <span style="font-size:12px;color:var(--sub)">So'mda</span>
        </div>
        <div id="chartArea" class="chart-box"></div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <h3>Moliyaviy tafsilotlar</h3>
        </div>
        <div class="stat-list">
          <div class="stat-row">
            <span>Uzum komissiyasi (~14%)</span>
            <strong style="color:var(--orange)" id="detComm">0 so'm</strong>
          </div>
          <div class="stat-row">
            <span>Konversiya (xarid %)</span>
            <strong id="detConv">2.3%</strong>
          </div>
          <div class="stat-row">
            <span>Qaytarilgan tovarlar</span>
            <strong style="color:var(--red)" id="detRet">0 ta</strong>
          </div>
          <div class="stat-row">
            <span>Do'kon reytingi</span>
            <strong style="color:var(--green)">★ 4.9 / 5.0</strong>
          </div>
        </div>
      </div>
    </div>

    <div class="bot-grid">
      <div class="panel">
        <div class="panel-head">
          <h3>🔥 Top sotilgan mahsulotlar</h3>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Mahsulot</th>
                <th>Sotildi</th>
                <th>Tushum</th>
                <th>Qoldiq</th>
              </tr>
            </thead>
            <tbody id="prodTable"></tbody>
          </table>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <h3>📦 Oxirgi buyurtmalar</h3>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Buyurtma</th>
                <th>Summa</th>
                <th>Holat</th>
              </tr>
            </thead>
            <tbody id="orderTable"></tbody>
          </table>
        </div>
      </div>
    </div>
  </main>
</div>

<div id="saleModal" class="modal hidden">
  <div class="modal-card">
    <h3>Yangi sotuv kiritish</h3>
    <div class="field">
      <label>Mahsulot nomi</label>
      <input id="saleName" placeholder="Masalan: Simsiz quloqchin">
    </div>
    <div class="field">
      <label>Sotuv summasi (so'm)</label>
      <input id="saleAmount" type="number" min="1" placeholder="185000">
    </div>
    <div class="field">
      <label>Soni (dona)</label>
      <input id="saleQty" type="number" min="1" value="1">
    </div>
    <div id="saleErr" class="err-msg"></div>
    <div style="display:flex;gap:10px;margin-top:6px">
      <button id="closeSaleModal" class="icon-btn" style="flex:1;justify-content:center">Bekor qilish</button>
      <button id="saveSaleBtn" class="btn-main" style="flex:1;margin:0">Saqlash</button>
    </div>
  </div>
</div>

<script>
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferredPrompt = e;
  document.querySelectorAll('.installTrigger').forEach(btn => btn.classList.remove('hidden'));
});
window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  document.querySelectorAll('.installTrigger').forEach(btn => btn.classList.add('hidden'));
});
document.querySelectorAll('.installTrigger').forEach(btn => {
  btn.onclick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    document.querySelectorAll('.installTrigger').forEach(b => b.classList.add('hidden'));
  };
});

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));
const fmtMoney = n => Math.round(Number(n) || 0).toLocaleString('ru-RU') + " so'm";
const fmtShort = n => {
  const num = Number(n) || 0;
  if (num >= 1e9) return (num / 1e9).toFixed(1) + ' mlrd';
  if (num >= 1e6) return (num / 1e6).toFixed(1) + ' mln';
  if (num >= 1e3) return Math.round(num / 1e3) + 'k';
  return String(Math.round(num));
};

let currentStats = null;
let currentPeriod = 'daily';
let authToken = localStorage.getItem('uzum_token') || '';

function setTheme(t) {
  document.documentElement.dataset.theme = t;
  localStorage.setItem('uzum_theme', t);
  $('themeToggle').textContent = t === 'dark' ? '☀️' : '🌙';
}
setTheme(localStorage.getItem('uzum_theme') || 'dark');
$('themeToggle').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');

function showApp(stats) {
  currentStats = stats;
  $('authScreen').classList.add('hidden');
  $('appScreen').classList.remove('hidden');
  renderDashboard();
}

function showAuth() {
  currentStats = null;
  authToken = '';
  localStorage.removeItem('uzum_token');
  $('appScreen').classList.add('hidden');
  $('authScreen').classList.remove('hidden');
}

async function login(email, password) {
  $('authErr').textContent = '';
  $('loginBtn').disabled = true;
  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Kirishda xatolik');

    authToken = data.token;
    localStorage.setItem('uzum_token', authToken);
    $('passInp').value = '';
    showApp(data.stats);
  } catch (e) {
    $('authErr').textContent = e.message;
  } finally {
    $('loginBtn').disabled = false;
  }
}

$('loginBtn').onclick = () => login($('emailInp').value, $('passInp').value);
$('passInp').onkeydown = e => { if (e.key === 'Enter') $('loginBtn').click(); };

$('logoutBtn').onclick = async () => {
  try {
    if (authToken) {
      await fetch('/api/logout', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + authToken }
      });
    }
  } catch (e) {}
  showAuth();
};

document.querySelectorAll('.tab').forEach(tab => {
  tab.onclick = () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    currentPeriod = tab.dataset.period;
    renderDashboard();
  };
});

function renderDashboard() {
  if (!currentStats) return;
  $('shopTitle').textContent = currentStats.shopName;
  $('shopEmail').textContent = currentStats.email;

  const d = currentStats[currentPeriod] || currentStats.daily;
  const titles = {
    daily: 'Bugungi soatlik tushum dinamikasi',
    monthly: 'Oylik haftalar kesimida tushum',
    yearly: 'Yillik 12 oylik tushum grafigi'
  };

  $('kpiRevenue').textContent = fmtMoney(d.revenue);
  $('kpiProfit').textContent = fmtMoney(d.profit);
  $('kpiOrders').textContent = (Number(d.orders) || 0).toLocaleString('ru-RU') + ' ta';
  $('kpiCancelled').textContent = 'Bekor qilingan: ' + (Number(d.cancelled) || 0) + ' ta';
  $('kpiAvg').textContent = fmtMoney(d.avgCheck);
  $('kpiViews').textContent = "Ko'rishlar: " + (Number(d.views) || 0).toLocaleString('ru-RU');

  $('detComm').textContent = fmtMoney(d.commission);
  $('detConv').textContent = (((Number(d.orders) || 0) / Math.max(Number(d.views) || 1, 1)) * 100).toFixed(1) + '%';
  $('detRet').textContent = (Number(d.cancelled) || 0) + ' ta';
  $('chartTitle').textContent = titles[currentPeriod] || titles.daily;

  const chartData = Array.isArray(d.chartData) ? d.chartData : [];
  const chartLabels = Array.isArray(d.chartLabels) ? d.chartLabels : [];
  const maxVal = Math.max(...chartData, 1);

  $('chartArea').innerHTML = chartData.map((val, idx) => {
    const pct = Math.max(6, Math.round((val / maxVal) * 100));
    return `
      <div class="bar-col">
        <span class="bar-val">${esc(fmtShort(val))}</span>
        <div class="bar" style="height:${pct}%"></div>
        <span class="bar-lbl">${esc(chartLabels[idx] || '')}</span>
      </div>
    `;
  }).join('');

  $('prodTable').innerHTML = (currentStats.products || []).map(p => `
    <tr>
      <td><strong>${esc(p.name)}</strong><span class="sku">${esc(p.sku)} • ★ ${esc(p.rating)}</span></td>
      <td>${esc(p.sold)} dona</td>
      <td style="color:var(--green);font-weight:600">${esc(fmtShort(p.revenue))}</td>
      <td><span class="pill">${esc(p.stock)} ta</span></td>
    </tr>
  `).join('');

  $('orderTable').innerHTML = (currentStats.recentOrders || []).map(o => `
    <tr>
      <td><strong>${esc(o.id)}</strong><span class="sku">${esc(o.item)} • ${esc(o.time)}</span></td>
      <td style="font-weight:600">${esc(fmtShort(o.amount))}</td>
      <td><span class="pill">${esc(o.status)}</span></td>
    </tr>
  `).join('');
}

$('openSaleModal').onclick = () => {
  $('saleErr').textContent = '';
  $('saleModal').classList.remove('hidden');
};
$('closeSaleModal').onclick = () => $('saleModal').classList.add('hidden');
$('saveSaleBtn').onclick = async () => {
  $('saleErr').textContent = '';
  $('saveSaleBtn').disabled = true;
  try {
    const res = await fetch('/api/add-sale', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + authToken
      },
      body: JSON.stringify({
        productName: $('saleName').value,
        amount: $('saleAmount').value,
        count: $('saleQty').value
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Saqlashda xatolik');

    $('saleModal').classList.add('hidden');
    $('saleName').value = '';
    $('saleAmount').value = '';
    $('saleQty').value = '1';
    showApp(data.stats);
  } catch (e) {
    $('saleErr').textContent = e.message;
  } finally {
    $('saveSaleBtn').disabled = false;
  }
};

(async function restoreSession() {
  if (!authToken) return;
  try {
    const res = await fetch('/api/session', {
      headers: { 'Authorization': 'Bearer ' + authToken }
    });
    if (!res.ok) {
      showAuth();
      return;
    }
    const data = await res.json();
    if (data.ok && data.stats) showApp(data.stats);
  } catch (e) {
    showAuth();
  }
})();
</script>
</body>
</html>
*/}).toString();
PAGE = PAGE.slice(PAGE.indexOf('/*') + 2, PAGE.lastIndexOf('*/'));

server.listen(PORT, () => console.log('Uzum Seller Stats ishga tushdi: http://localhost:' + PORT));