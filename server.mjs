import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT || 80);
const ONLINE_MS = 90_000;
const STATS_FILE = path.join(__dirname, 'data', 'stats.json');
const EMAILS_FILE = path.join(__dirname, 'data', 'emails.json');
const ADMIN_KEY = process.env.ADMIN_KEY || 'Senha2020@';

const online = new Map();
let stats = loadStats();
let emails = loadEmails();
const installIds = new Set(stats.installIds || []);

function loadEmails() {
  try {
    const raw = JSON.parse(fs.readFileSync(EMAILS_FILE, 'utf8'));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function saveEmails() {
  try {
    fs.mkdirSync(path.dirname(EMAILS_FILE), { recursive: true });
    fs.writeFileSync(EMAILS_FILE, JSON.stringify(emails, null, 0));
  } catch {}
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(email) && email.length <= 120;
}

function adminOk(req, url) {
  const key = url.searchParams.get('key') ||
    String(req.headers['x-admin-key'] || '').trim();
  return key && key === ADMIN_KEY;
}

function loadStats() {
  try {
    return JSON.parse(fs.readFileSync(STATS_FILE, 'utf8'));
  } catch {
    return {
      visitsTotal: 0,
      visitsByDay: {},
      pages: {},
      devices: { mobile: 0, desktop: 0, standalone: 0 },
      installsTotal: 0,
      installsByDay: {},
      installIds: [],
      firstSeen: Date.now(),
      lastSeen: null
    };
  }
}

function saveStats() {
  try {
    fs.mkdirSync(path.dirname(STATS_FILE), { recursive: true });
    fs.writeFileSync(STATS_FILE, JSON.stringify(stats));
  } catch {}
}

function dayKey(ts = Date.now()) {
  return new Date(ts).toISOString().slice(0, 10);
}

function pruneOnline(now = Date.now()) {
  for (const [id, row] of online) {
    if (now - row.at > ONLINE_MS) online.delete(id);
  }
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => {
      raw += c;
      if (raw.length > 8000) req.destroy();
    });
    req.on('end', () => {
      try { resolve(JSON.parse(raw || '{}')); }
      catch { resolve({}); }
    });
  });
}

function send(res, code, data, type = 'application/json') {
  const body = typeof data === 'string' ? data : JSON.stringify(data);
  res.writeHead(code, {
    'Content-Type': type,
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(body);
}

function contentType(file) {
  const ext = path.extname(file).toLowerCase();
  return ({
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json',
    '.webmanifest': 'application/manifest+json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.woff2': 'font/woff2',
    '.mp3': 'audio/mpeg',
    '.mp4': 'video/mp4',
    '.pdf': 'application/pdf'
  })[ext] || 'application/octet-stream';
}

function safeJoin(root, reqPath) {
  const clean = decodeURIComponent(reqPath.split('?')[0]).replace(/\\/g, '/');
  const rel = clean === '/' ? '/index.html' : clean;
  const full = path.normalize(path.join(root, rel));
  if (!full.startsWith(root)) return null;
  return full;
}

async function handleApi(req, res, url) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    return res.end();
  }

  if (url.pathname === '/api/health') {
    return send(res, 200, { ok: true });
  }

  if (url.pathname === '/api/install' && req.method === 'POST') {
    const body = await readBody(req);
    const id = String(body.id || '').slice(0, 64);
    if (!id) return send(res, 400, { ok: false });
    if (installIds.has(id)) {
      return send(res, 200, { ok: true, counted: false, installsTotal: stats.installsTotal || 0 });
    }
    const now = Date.now();
    installIds.add(id);
    stats.installIds = [...installIds].slice(-5000);
    stats.installsTotal = (stats.installsTotal || 0) + 1;
    const d = dayKey(now);
    if (!stats.installsByDay) stats.installsByDay = {};
    stats.installsByDay[d] = (stats.installsByDay[d] || 0) + 1;
    stats.lastSeen = now;
    saveStats();
    return send(res, 200, {
      ok: true,
      counted: true,
      source: String(body.source || 'unknown').slice(0, 40),
      installsTotal: stats.installsTotal
    });
  }

  if (url.pathname === '/api/presence' && req.method === 'POST') {
    const body = await readBody(req);
    const id = String(body.id || '').slice(0, 64);
    if (!id) return send(res, 400, { ok: false });
    const now = Date.now();
    const page = String(body.page || 'index.html').slice(0, 80);
    const isNew = !online.has(id);
    const ua = String(body.ua || '').slice(0, 160);
    const standalone = !!body.standalone;
    const mobile = /mobile|android|iphone|ipad/i.test(ua);

    online.set(id, { id, page, at: now, ua, standalone, mobile });

    if (isNew || body.visit) {
      stats.visitsTotal += 1;
      const d = dayKey(now);
      stats.visitsByDay[d] = (stats.visitsByDay[d] || 0) + 1;
      stats.pages[page] = (stats.pages[page] || 0) + 1;
      if (standalone) stats.devices.standalone += 1;
      if (mobile) stats.devices.mobile += 1;
      else stats.devices.desktop += 1;
      stats.lastSeen = now;
      if (stats.visitsTotal % 5 === 0) saveStats();
    }

    pruneOnline(now);
    return send(res, 200, { ok: true, online: online.size });
  }

  if (url.pathname === '/api/access' && req.method === 'POST') {
    const body = await readBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    if (!isValidEmail(email)) {
      return send(res, 400, { ok: false, error: 'email_invalido' });
    }
    const now = Date.now();
    const existing = emails.find((e) => e.email === email);
    if (existing) {
      existing.lastAccess = now;
      existing.times = (existing.times || 1) + 1;
      saveEmails();
      return send(res, 200, { ok: true, email, returning: true });
    }
    emails.push({
      email,
      createdAt: now,
      lastAccess: now,
      times: 1,
      ua: String(body.ua || '').slice(0, 160),
      page: String(body.page || '').slice(0, 80)
    });
    saveEmails();
    return send(res, 200, { ok: true, email, returning: false });
  }

  if (url.pathname === '/api/emails' && req.method === 'GET') {
    if (!adminOk(req, url)) return send(res, 401, { ok: false, error: 'unauthorized' });
    const list = [...emails]
      .sort((a, b) => (b.lastAccess || b.createdAt || 0) - (a.lastAccess || a.createdAt || 0))
      .slice(0, 500);
    return send(res, 200, {
      ok: true,
      total: emails.length,
      emails: list
    });
  }

  if (url.pathname === '/api/stats' && req.method === 'GET') {
    const now = Date.now();
    pruneOnline(now);
    const today = dayKey(now);
    const list = [...online.values()]
      .sort((a, b) => b.at - a.at)
      .slice(0, 50)
      .map((r) => ({
        id: r.id.slice(0, 8),
        page: r.page,
        at: r.at,
        agoSec: Math.round((now - r.at) / 1000),
        mobile: r.mobile,
        standalone: r.standalone
      }));

    const topPages = Object.entries(stats.pages)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([page, count]) => ({ page, count }));

    const last7 = [];
    for (let i = 6; i >= 0; i--) {
      const d = dayKey(now - i * 86400000);
      last7.push({ day: d, visits: stats.visitsByDay[d] || 0 });
    }

    return send(res, 200, {
      ok: true,
      online: online.size,
      visitsTotal: stats.visitsTotal,
      visitsToday: stats.visitsByDay[today] || 0,
      devices: stats.devices,
      topPages,
      last7,
      onlineList: list,
      emailsTotal: emails.length,
      installsTotal: stats.installsTotal || 0,
      installsToday: (stats.installsByDay && stats.installsByDay[today]) || 0,
      serverTime: now,
      firstSeen: stats.firstSeen,
      lastSeen: stats.lastSeen
    });
  }

  return send(res, 404, { ok: false, error: 'not_found' });
}

function serveStatic(req, res, url) {
  let file = safeJoin(ROOT, url.pathname);
  if (!file) return send(res, 403, 'Forbidden', 'text/plain');

  if (!path.extname(file) && fs.existsSync(file + '.html')) file += '.html';
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
    file = path.join(file, 'index.html');
  }
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    return send(res, 404, 'Not found', 'text/plain');
  }

  const type = contentType(file);
  const cache = /\.(css|js|woff2|png|jpg|jpeg|svg|webp|mp3|mp4|pdf)$/i.test(file)
    ? 'public, max-age=604800'
    : (file.endsWith('sw.js') || file.endsWith('.webmanifest') ? 'no-cache' : 'no-cache');

  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': cache });
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/')) return handleApi(req, res, url);
    return serveStatic(req, res, url);
  } catch {
    send(res, 500, { ok: false });
  }
});

server.listen(PORT, () => {
  console.log('7 Améns listening on', PORT);
});

setInterval(() => {
  pruneOnline();
  saveStats();
}, 60_000);
