/* TUNG METSI — server v10.0 (Node built-in + socket.io-client cho Auto LC79 MD5)
 * - background worker: tự lấy dữ liệu 24/24, chấm điểm + tạo dự đoán mỗi phiên
 * - in-memory store + cache, API nhẹ cho UI (không gửi 200 dòng mỗi 6 giây)
 * - static gzip cache
 */
'use strict';

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const url = require('url');

const ROOT = __dirname;
const PUBLIC = ROOT;
const DATA = process.env.DATA_DIR || ROOT;
const PORT = process.env.PORT || 3000;
const KEY_SECRET = String(process.env.KEY_SECRET || '');
const ADMIN_PASS = String(process.env.ADMIN_PASS || '');
const HOST_FORCE = process.env.HOST_FORCE || '';
const POLL_MS = Math.max(8000, parseInt(process.env.POLL_MS || '12000', 10));
const MIN_FETCH_GAP = Math.max(4000, parseInt(process.env.MIN_FETCH_GAP || '6000', 10));
const ENGINE_VER = '10.0';

// Socket.IO client được dùng riêng cho kết nối LC79 MD5 phía máy chủ.
// Không có thư viện/credential nào được đưa xuống trình duyệt.
let socketIoClient = null;
try { socketIoClient = require('socket.io-client').io; } catch (e) { socketIoClient = null; }

if (!fs.existsSync(DATA)) fs.mkdirSync(DATA, { recursive: true });

const Engine = require(path.join(ROOT, 'bo-dieu-phoi-thuat-toan.js'));

/* ---------------- sàn & nguồn dữ liệu ---------------- */
const GAMES = {
  sunwin: {
    name: 'SUNWIN', category: 'taixiu', play: 'https://web.sunwin.moscow/',
    feeds: {
      tx: {
        url: process.env.SUNWIN_HISTORY_URL || 'http://sunwinlichsu.onrender.com/api/history',
        fallbackUrl: process.env.SUNWIN_TX_URL || 'http://sunwinlichsu.onrender.com/api/tx',
        kind: 'auto', fetchGap: 3000, timeout: 22000
      }
    }
  },
  lc79: {
    name: 'LC79', category: 'taixiu', play: 'https://play.lc79.bet/',
    feeds: {
      md5: { url: 'https://wtxmd52.tele68.com/v1/txmd5/sessions', kind: 'lite' },
      tx: { url: 'https://wtx.tele68.com/v1/tx/sessions', kind: 'lite' }
    }
  },
  max789: {
    name: 'MAX789', category: 'taixiu', play: 'https://play.max789h.vin/',
    feeds: {
      md5: { url: 'https://taixiumd5.maksh3979madfw.com/api/md5luckydice/GetSoiCau', kind: 'max', host: 'taixiumd5.maksh3979madfw.com' },
      tx: { url: 'https://taixiu.maksh3979madfw.com/api/luckydice/GetSoiCau', kind: 'max', host: 'taixiu.maksh3979madfw.com' }
    }
  },
  betvip: {
    name: 'BETVIP', category: 'taixiu', play: 'https://play.betvip01.online/',
    feeds: {
      md5: { url: 'https://wtxmd52.macminim6.online/v1/txmd5/sessions', kind: 'lite' },
      tx: { url: 'https://wtx.macminim6.online/v1/tx/sessions', kind: 'lite' }
    }
  },
  b52: {
    name: 'B52', category: 'taixiu', play: 'https://play.b52.bid/',
    feeds: {
      md5: { url: 'https://processed-thompson-webpage-michigan.trycloudflare.com/api/txmd5', kind: 'auto', fetchGap: 3000, timeout: 22000 },
      tx: { url: 'https://b52-qiw2.onrender.com/api/history', kind: 'auto', fetchGap: 3500, timeout: 22000 }
    }
  },
  sunhot: {
    name: 'SUNHOT', category: 'taixiu', play: 'https://web.sunhot1.win/',
    feeds: {
      tx: { url: 'https://drinks-architect-alert-cave.trycloudflare.com/tx', kind: 'auto', fetchGap: 3000, timeout: 22000 }
    }
  },
  tik88: {
    name: 'TIK88', category: 'taixiu', play: 'https://play.tik88.cloud/',
    feeds: {
      md5: { url: 'https://scanners-tones-considering-maybe.trycloudflare.com/api/txmd5', kind: 'auto', fetchGap: 3000, timeout: 22000 },
      tx: { url: 'https://scanners-tones-considering-maybe.trycloudflare.com/api/tx', kind: 'auto', fetchGap: 3000, timeout: 22000 }
    }
  },
  hitclub: {
    name: 'HITCLUB', category: 'taixiu', play: 'https://web.hitclub.win/',
    feeds: {
      md5: { url: 'https://hitclub-predict.onrender.com/api/taixiumd5', kind: 'auto', fetchGap: 3000, timeout: 22000 },
      tx: { url: 'https://hitclub-predict.onrender.com/api/taixiu', kind: 'auto', fetchGap: 3000, timeout: 22000 }
    }
  },
  '68gb': {
    name: '68GB', category: 'taixiu', play: 'https://web.68gb.win/',
    feeds: {
      tx: {
        url: 'https://module-thehun-barry-determined.trycloudflare.com/68tx/api/tx/history',
        fallbackUrl: 'https://module-thehun-barry-determined.trycloudflare.com/68tx/api/tx',
        kind: 'auto', fetchGap: 3000, timeout: 22000
      },
      md5: {
        url: 'https://module-thehun-barry-determined.trycloudflare.com/68md5/api/md5/history',
        fallbackUrl: 'https://module-thehun-barry-determined.trycloudflare.com/68md5/api/md5',
        kind: 'auto', fetchGap: 3000, timeout: 22000
      }
    }
  },
  e368: {
    name: 'E368', category: 'taixiu', play: 'https://web.e368.win/',
    feeds: {
      tx: {
        url: 'https://module-thehun-barry-determined.trycloudflare.com/e368/his/tx',
        fallbackUrl: 'https://module-thehun-barry-determined.trycloudflare.com/e368/api/tx',
        kind: 'auto', fetchGap: 3000, timeout: 22000
      },
      md5: {
        url: 'https://module-thehun-barry-determined.trycloudflare.com/e368/his/md5',
        fallbackUrl: 'https://module-thehun-barry-determined.trycloudflare.com/e368/api/md5',
        kind: 'auto', fetchGap: 3000, timeout: 22000
      }
    }
  },
  '789club': {
    name: '789CLUB', category: 'taixiu', play: 'https://web.789club.sx/',
    feeds: {
      tx: {
        url: 'https://module-thehun-barry-determined.trycloudflare.com/789club/api/789/history',
        fallbackUrl: 'https://module-thehun-barry-determined.trycloudflare.com/789club/api/789',
        kind: 'auto', fetchGap: 3000, timeout: 22000
      }
    }
  },
  sicbo_789club: {
    name: 'SICBO 789CLUB', category: 'sicbo', play: 'https://web.789club.sx/',
    feeds: {
      tx: { url: 'https://api.xeuigogo.info/v2/history/getLastResult?gameId=ktrng_3986&size=100&tableId=39861215743193&curPage=1', kind: 'sicbo', fetchGap: 3500, timeout: 6000 }
    }
  },
  sicbo_hitclub: {
    name: 'SICBO HITCLUB', category: 'sicbo', play: 'https://web.hitclub.win/',
    feeds: {
      tx: { url: 'https://api.wsmt8g.cc/v2/history/getLastResult?gameId=ktrng_3932&size=120&tableId=39321215743193&curPage=1', kind: 'sicbo', fetchGap: 3500, timeout: 6000 }
    }
  },
  sicbo_sunwin: {
    name: 'SICBO SUNWIN', category: 'sicbo', play: 'https://web.sunwin.moscow/',
    feeds: {
      tx: { url: 'https://api.wsktnus8.net/v2/history/getLastResult?gameId=ktrng_3979&size=100&tableId=39791215743193&curPage=1', kind: 'sicbo', fetchGap: 3500, timeout: 6000 }
    }
  },
  sicbo_b52: {
    name: 'SICBO B52', category: 'sicbo', play: 'https://play.b52.bid/',
    feeds: {
      tx: { url: 'https://api.wsmt8g.cc/v2/history/getLastResult?gameId=ktrng_3996&size=100&tableId=39961215743193&curPage=1', kind: 'sicbo', fetchGap: 3500, timeout: 6000 }
    }
  },
  baccarat: {
    name: 'BACCARAT LIVE', category: 'khac', play: 'https://bcrsexy.onrender.com/',
    feeds: {}
  },
  xoso: {
    name: 'XỔ SỐ 3 MIỀN', category: 'khac', play: 'https://xosodaiphat.com/',
    feeds: {}
  }
};
const BACCARAT_API_URL = process.env.BACCARAT_API_URL || 'https://matched-jewel-challenge-perfume.trycloudflare.com/api/bcr';
const BACCARAT_FALLBACK_URL = process.env.BACCARAT_FALLBACK_URL || 'https://bcrsexy.onrender.com/api/baccarat';
const XOSO_API_URL = process.env.XOSO_API_URL || 'https://module-thehun-barry-determined.trycloudflare.com/xoso/api/xoso?mien=all';
const XOSO_HISTORY_URL = process.env.XOSO_HISTORY_URL || 'https://module-thehun-barry-determined.trycloudflare.com/xoso/api/xoso/history';

/* ---------------- helpers ---------------- */
function json(res, code, obj, req) {
  let body = Buffer.from(JSON.stringify(obj));
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, no-cache, must-revalidate, private',
    'Pragma': 'no-cache',
    'X-Robots-Tag': 'noindex, nofollow',
    'Vary': 'Accept-Encoding'
  };
  const allowedOrigin = String(process.env.CORS_ORIGIN || '');
  if (req && allowedOrigin && String(req.headers.origin || '') === allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
    headers['Vary'] = 'Origin, Accept-Encoding';
  }
  if (req && /\bgzip\b/.test(req.headers['accept-encoding'] || '') && body.length > 512) {
    body = zlib.gzipSync(body, { level: 6 });
    headers['Content-Encoding'] = 'gzip';
  }
  headers['Content-Length'] = body.length;
  res.writeHead(code, headers);
  res.end(body);
}

function sha256(s) { return crypto.createHash('sha256').update(String(s)).digest('hex'); }
function secretReady() { return KEY_SECRET.length >= 32; }
const EPHEMERAL_SEAL_ROOT = crypto.randomBytes(32);
function getSealKeyForReq(req) {
  const us = getUserSession(req);
  const idPart = us ? ('u:' + us.user.username) : ('k:' + String(req.headers['x-tt-key'] || '').trim().toUpperCase() + ':' + String(req.headers['x-tt-device'] || '').trim().toUpperCase());
  const bucket = Math.floor(Date.now() / (30 * 60 * 1000));
  return crypto.createHmac('sha256', EPHEMERAL_SEAL_ROOT).update(idPart + '|' + bucket).digest();
}
function jsonSealed(res, code, obj, req) {
  if (req && req.headers['x-tm-seal'] === '1') {
    const key = getSealKeyForReq(req);
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const enc = Buffer.concat([cipher.update(JSON.stringify(obj), 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    const combined = Buffer.concat([enc, tag]);
    return json(res, code, { sealed: 1, iv: iv.toString('base64'), ct: combined.toString('base64') }, req);
  }
  return json(res, code, obj, req);
}
function signPayload(payload) {
  if (!secretReady()) return '';
  return crypto.createHmac('sha256', KEY_SECRET).update(String(payload)).digest('hex').slice(0, 16).toUpperCase();
}

function parseKey(key) {
  const raw = String(key || '').trim().toUpperCase().replace(/\s+/g, '');
  // New opaque 12-character keys are random, server-recorded and expire by DB metadata.
  if (/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}$/.test(raw)) {
    const row = readIssuedKeys().find((item) => String(item.key || '').toUpperCase() === raw);
    if (!row || row.blocked) return null;
    const exp = new Date(row.expiresAt || 0);
    const days = Number(row.days || 30);
    const planCode = String(row.planCode || (days >= 365 ? '3' : days >= 90 ? '2' : '1'));
    if (!Number.isFinite(exp.getTime())) return null;
    return { key: raw, planCode, exp: exp.toISOString(), valid: exp.getTime() > Date.now(), opaque: true };
  }
  const m = raw.match(/^TT-([0-9])(\d{6})-([A-Z0-9]{4})-([A-F0-9]{16})$/);
  if (!m || !secretReady()) return null;
  const payload = m[1] + m[2] + m[3];
  if (!crypto.timingSafeEqual(Buffer.from(signPayload(payload)), Buffer.from(m[4]))) return null;
  const y = 2000 + parseInt(m[2].slice(0, 2), 10);
  const mo = parseInt(m[2].slice(2, 4), 10);
  const d = parseInt(m[2].slice(4, 6), 10);
  const exp = new Date(y, mo - 1, d, 23, 59, 59);
  if (exp.getFullYear() !== y || exp.getMonth() !== mo - 1 || exp.getDate() !== d) return null;
  return { key: raw, planCode: m[1], exp: exp.toISOString(), valid: exp.getTime() > Date.now() };
}

function validRequestKey(req) {
  const us = getUserSession(req);
  if (us && !us.user.blocked) {
    const expMs = us.user.expiresAt ? new Date(us.user.expiresAt).getTime() : 0;
    if (Number.isFinite(expMs) && expMs > Date.now()) return true;
  }
  const key = String(req.headers['x-tt-key'] || '').trim().toUpperCase();
  const deviceId = String(req.headers['x-tt-device'] || '').trim().toUpperCase();
  const info = parseKey(key);
  if (!info || !info.valid || !/^[A-Z0-9-]{12,80}$/.test(deviceId)) return false;
  const record = readIssuedKeys().find((row) => String(row.key || '').toUpperCase() === key);
  return !!(record && !record.blocked && record.deviceId && record.deviceId === deviceId);
}

const SALT = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function salt4() { let o = ''; for (let i = 0; i < 4; i++) o += SALT[crypto.randomInt(0, SALT.length)]; return o; }

function makeKey() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let key = '';
  for (let i = 0; i < 12; i++) key += alphabet[crypto.randomInt(0, alphabet.length)];
  return key;
}


/* ---------------- security: ephemeral rate limits + admin sessions ---------------- */
const adminSessions = new Map();
const rateBuckets = new Map();
const blockedUntil = new Map();
const ADMIN_SESSION_MS = 8 * 60 * 60 * 1000;
function normalizeIp(ip) {
  const s = String(ip || '').trim();
  return s.startsWith('::ffff:') ? s.slice(7) : s;
}
function isTrustedProxyIp(ip) {
  const n = normalizeIp(ip);
  return n === '127.0.0.1' || n === '::1' || n.startsWith('10.') ||
    n.startsWith('192.168.') || /^172\.(1[6-9]|2\d|3[01])\./.test(n);
}
async function lookupIpGeo(ip) {
  const n = normalizeIp(ip);
  if (!n || n === 'unknown' || isTrustedProxyIp(n)) {
    return { location: 'Mạng nội bộ / Local', isp: 'Local' };
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 1800);
  try {
    const r = await fetch('https://ipwho.is/' + encodeURIComponent(n), { signal: ctrl.signal });
    const j = await r.json();
    if (j && j.success) {
      const parts = [j.city, j.region, j.country].filter(Boolean);
      const isp = (j.connection && (j.connection.isp || j.connection.org)) || '';
      return { location: parts.join(', ') || 'Không xác định', isp };
    }
  } catch (e) {}
  finally { clearTimeout(timer); }
  return { location: 'Không xác định', isp: '' };
}
function clientAddress(req) {
  const remote = normalizeIp((req.socket && req.socket.remoteAddress) || '');
  const trustProxy = process.env.TRUST_PROXY === '1' || isTrustedProxyIp(remote);
  if (trustProxy) {
    const xff = String(req.headers['x-forwarded-for'] || '').split(',').map(normalizeIp).filter(Boolean);
    if (xff.length) return xff[0];
  }
  return remote || 'unknown';
}
function rateAllowed(req, scope, limit, windowMs) {
  const now = Date.now(), key = scope + ':' + clientAddress(req);
  const blocked = blockedUntil.get(key) || 0;
  if (blocked > now) return false;
  let b = rateBuckets.get(key);
  if (!b || now - b.start >= windowMs) b = { start: now, count: 0 };
  b.count++;
  rateBuckets.set(key, b);
  if (b.count > limit) return false;
  if (rateBuckets.size > 5000) {
    for (const [k, v] of rateBuckets) if (now - v.start > 3600000) rateBuckets.delete(k);
  }
  return true;
}
function recordFailedLogin(req) {
  const failKey = 'login-fail:' + clientAddress(req), banKey = 'login:' + clientAddress(req), now = Date.now();
  let b = rateBuckets.get(failKey);
  if (!b || now - b.start > 15 * 60 * 1000) b = { start: now, count: 0 };
  b.count++; rateBuckets.set(failKey, b);
  if (b.count >= 8) { blockedUntil.set(banKey, now + 15 * 60 * 1000); rateBuckets.delete(failKey); }
}
const captchaStore = new Map(); // id -> { code, ip, expires }
const ddosBurst = new Map(); // ip -> { start, count }

function antiDdosAllowed(req) {
  const ip = clientAddress(req);
  const now = Date.now();
  const banKey = 'ddos-ban:' + ip;
  if ((blockedUntil.get(banKey) || 0) > now) return false;
  let b = ddosBurst.get(ip);
  if (!b || now - b.start >= 10000) b = { start: now, count: 0 };
  b.count++;
  ddosBurst.set(ip, b);
  if (b.count > 65) {
    blockedUntil.set(banKey, now + 5 * 60 * 1000);
    ddosBurst.delete(ip);
    return false;
  }
  if (ddosBurst.size > 5000) {
    for (const [k, v] of ddosBurst) if (now - v.start > 30000) ddosBurst.delete(k);
  }
  return true;
}

function generateHardCaptcha(ip) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) code += chars[crypto.randomInt(0, chars.length)];
  const id = crypto.randomBytes(12).toString('hex');
  captchaStore.set(id, { code, ip, expires: Date.now() + 3 * 60 * 1000 });
  if (captchaStore.size > 2000) {
    const now = Date.now();
    for (const [k, v] of captchaStore) if (v.expires < now) captchaStore.delete(k);
  }

  const w = 180, h = 58;
  const palette = ['#fde047', '#38bdf8', '#fb7185', '#4ade80', '#c084fc', '#fb923c'];
  let noise = '';
  for (let i = 0; i < 8; i++) {
    const x1 = crypto.randomInt(0, 40), y1 = crypto.randomInt(5, h - 5);
    const cx1 = crypto.randomInt(30, 100), cy1 = crypto.randomInt(0, h);
    const cx2 = crypto.randomInt(80, 150), cy2 = crypto.randomInt(0, h);
    const x2 = crypto.randomInt(w - 40, w), y2 = crypto.randomInt(5, h - 5);
    const col = palette[crypto.randomInt(0, palette.length)];
    noise += `<path d="M${x1},${y1} C${cx1},${cy1} ${cx2},${cy2} ${x2},${y2}" stroke="${col}" stroke-opacity="0.45" stroke-width="${1 + (i % 2)}" fill="none"/>`;
  }
  for (let i = 0; i < 42; i++) {
    const cx = crypto.randomInt(4, w - 4), cy = crypto.randomInt(4, h - 4), r = 1 + (i % 2);
    const col = palette[crypto.randomInt(0, palette.length)];
    noise += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${col}" fill-opacity="0.45"/>`;
  }
  let glyphs = '';
  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    const x = 22 + i * 31 + crypto.randomInt(-4, 5);
    const y = 38 + crypto.randomInt(-6, 7);
    const rot = crypto.randomInt(-28, 29);
    const skew = crypto.randomInt(-14, 15);
    const fs = crypto.randomInt(24, 30);
    const col = palette[crypto.randomInt(0, palette.length)];
    glyphs += `<text x="${x}" y="${y}" font-family="monospace,sans-serif" font-weight="900" font-size="${fs}" fill="${col}" stroke="#020617" stroke-width="1.2" transform="rotate(${rot} ${x} ${y}) skewX(${skew})">${ch}</text>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#090f1e"/><stop offset="100%" stop-color="#162038"/></linearGradient></defs>` +
    `<rect width="100%" height="100%" rx="12" fill="url(#bg)"/>` +
    noise + glyphs + `</svg>`;
  return { id, image: 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64') };
}

function readJsonBody(req, maxBytes) {
  const max = maxBytes || 8192;
  return new Promise((resolve, reject) => {
    let size = 0, chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > max) { reject(new Error('body-too-large')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'), (k, v) => (k === '__proto__' || k === 'constructor' || k === 'prototype') ? undefined : v);
        resolve(parsed && typeof parsed === 'object' ? parsed : {});
      }
      catch (e) { reject(new Error('invalid-json')); }
    });
    req.on('error', reject);
  });
}
function cookies(req) {
  const out = {};
  String(req.headers.cookie || '').split(';').forEach((part) => {
    const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}
function adminAuthFile() { return path.join(DATA, 'admin-auth.json'); }
function readAdminOverride() {
  try { return JSON.parse(fs.readFileSync(adminAuthFile(), 'utf8')); } catch (e) { return null; }
}
function passwordMatches(pass) {
  const override = readAdminOverride();
  if (override && override.salt && override.hash) {
    const calc = crypto.scryptSync(String(pass), Buffer.from(override.salt, 'hex'), 64);
    const expected = Buffer.from(override.hash, 'hex');
    return calc.length === expected.length && crypto.timingSafeEqual(calc, expected);
  }
  if (!ADMIN_PASS) return false;
  const a = Buffer.from(String(pass)); const b = Buffer.from(ADMIN_PASS);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function sessionToken(req) { return cookies(req).tt_admin || ''; }
function getAdminSession(req) {
  const token = sessionToken(req), item = token && adminSessions.get(token);
  if (!item) return null;
  if (item.expires < Date.now()) { adminSessions.delete(token); return null; }
  return { token, item };
}
function sameOrigin(req) {
  const host = String(req.headers.host || '').toLowerCase();
  const origin = req.headers.origin;
  if (origin) {
    try { return new URL(origin).host.toLowerCase() === host; } catch (e) { return false; }
  }
  const referer = req.headers.referer;
  if (referer) {
    try { return new URL(referer).host.toLowerCase() === host; } catch (e) { return false; }
  }
  const sfs = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  if (sfs && sfs !== 'same-origin' && sfs !== 'same-site' && sfs !== 'none') return false;
  return true;
}
function setAdminCookie(req, res, token, clear) {
  const secure = req.socket.encrypted || String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
  const value = clear ? 'tt_admin=; Path=/api/admin; HttpOnly; SameSite=Strict; Max-Age=0' :
    'tt_admin=' + encodeURIComponent(token) + '; Path=/api/admin; HttpOnly; SameSite=Strict; Max-Age=' + Math.floor(ADMIN_SESSION_MS / 1000) + (secure ? '; Secure' : '');
  res.setHeader('Set-Cookie', value);
}
function applySecurityHeaders(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), usb=(), picture-in-picture=(self)');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https://img.vietqr.io; media-src 'self' blob:; connect-src 'self'; frame-src https:; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'");
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  if (proto === 'https' || req.socket.encrypted) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
}
function keyDbFile() { return path.join(DATA, 'danh-sach-key.json'); }
function readIssuedKeys() {
  try { const j = JSON.parse(fs.readFileSync(keyDbFile(), 'utf8')); return Array.isArray(j) ? j : []; } catch (e) { return []; }
}
function writeIssuedKeys(rows) { fs.writeFileSync(keyDbFile(), JSON.stringify(rows.slice(-3000))); }


/* ---------------- Telegram Bot (Deposit Order Alerts Only) ---------------- */
const TG_BOT_TOKEN = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
const TG_ADMIN_CHAT_ID = String(process.env.TELEGRAM_ADMIN_CHAT_ID || '').trim();
function activeTgBot() {
  const sc = readSiteConfig();
  return {
    token: String(sc.tgBotToken || TG_BOT_TOKEN || '').trim(),
    username: String(sc.tgBotUsername || process.env.TELEGRAM_BOT_USERNAME || '').trim().replace(/^@/, ''),
    adminChatId: String(sc.tgAdminChatId || TG_ADMIN_CHAT_ID || '').trim(),
    webUrl: String(sc.webUrl || '').trim()
  };
}
async function tgApi(token, method, payload) {
  if (!token) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 28000);
  try {
    const r = await fetch('https://api.telegram.org/bot' + encodeURIComponent(token) + '/' + method, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {}),
      signal: ctrl.signal
    });
    if (!r.ok) return null;
    return await r.json();
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
async function broadcastDepositSuccess(u, ord, credit, methodLabel) {
  const cfg = activeTgBot();
  const sc = readSiteConfig();
  if (!cfg.token) return false;
  const nowStr = new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
  const text = [
    '💬 <b>TUNG METSI • NẠP TIỀN THÀNH CÔNG</b>',
    '──────────────────────',
    '👤 <b>Tài khoản:</b> <code>' + escHtmlTg(u.username) + '</code>',
    '💲 <b>Số tiền:</b> <b>+' + Number(credit || 0).toLocaleString('vi-VN') + 'đ</b>',
    '🔑 <b>Mã đơn:</b> <code>' + escHtmlTg(ord.code || ord.id || '') + '</code>',
    '📊 <b>Hình thức:</b> ' + escHtmlTg(methodLabel || 'Bank'),
    '🕒 <b>Thời gian:</b> <i>' + escHtmlTg(nowStr) + '</i>',
    '✅ <b>Trạng thái:</b> Đã xử lí'
  ].join('\n');

  const keyboard = [];
  if (sc.webUrl && /^https?:\/\//i.test(sc.webUrl)) {
    keyboard.push([{ text: '💲 Mở web', url: sc.webUrl }]);
  }
  if (sc.supportUrl && /^https?:\/\//i.test(sc.supportUrl)) {
    keyboard.push([{ text: '🔗 Admin hỗ trợ', url: sc.supportUrl }]);
  }
  if (sc.notifyChannelUrl && /^https?:\/\//i.test(sc.notifyChannelUrl)) {
    keyboard.push([{ text: '📊 Kênh thông báo', url: sc.notifyChannelUrl }]);
  }

  const targets = new Set();
  if (cfg.adminChatId) targets.add(String(cfg.adminChatId).trim());
  if (u.telegramChatId) targets.add(String(u.telegramChatId).trim());
  String(sc.notifyChatIds || '').split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean).forEach((id) => targets.add(id));

  const jobs = [];
  for (const chatId of targets) {
    const payload = {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true
    };
    if (keyboard.length) payload.reply_markup = { inline_keyboard: keyboard };
    jobs.push(tgApi(cfg.token, 'sendMessage', payload).catch(() => null));
  }
  await Promise.all(jobs);
  return true;
}

async function sendTelegramAdmin(text) {
  const cfg = activeTgBot();
  if (!cfg.token || !cfg.adminChatId) return false;
  const res = await tgApi(cfg.token, 'sendMessage', {
    chat_id: cfg.adminChatId, text: String(text || ''), disable_web_page_preview: true
  });
  return !!(res && res.ok);
}

const tgLinkTokens = new Map(); // token -> { username, expires }
const tgPendingLink = new Map(); // chatId -> { username, token, expires }
const linkOtpStore = new Map(); // username -> { otp, chatId, tgUser, phone, expires }
const tgPendingOtpUsers = new Map(); // chatId -> { username, expires }
const otpStore = new Map(); // username -> { otp, expires }
let tgPollOffset = 0;
const TG_BDSD_CHAT_ID = String(process.env.TG_BDSD_CHAT_ID || '-1003806492891').trim();
const processedBdsdMsgs = new Set();
const bdsdStatus = {
  configured: false,
  connected: false,
  username: '',
  lastPollAt: 0,
  lastMsgAt: 0,
  lastMsgPreview: '',
  lastError: null
};

function parseBdsdMessage(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return null;
  // Match incoming credit (+15.000 VND, +15,000 đ, etc.) - ignore outgoing (-)
  const amtMatch = text.match(/\+\s*([0-9][0-9.,]*)\s*(?:VND|VNĐ|Đ|D)?\b/i);
  if (!amtMatch) return null;
  const amount = Math.round(Number(String(amtMatch[1]).replace(/[.,]/g, '')));
  if (!Number.isFinite(amount) || amount < 1000 || amount > 500000000) return null;
  const ndMatch = text.match(/\bND\s*:\s*([\s\S]+)/i);
  const ndText = ndMatch ? ndMatch[1].trim() : text;
  return { amount, ndText, ndUpper: ndText.toUpperCase(), fullUpper: text.toUpperCase() };
}

const ORDER_TTL_MS = 5 * 60 * 1000;
function expirePendingOrders(orders) {
  const now = Date.now();
  let changed = false;
  for (const o of orders) {
    if (!o || o.status !== 'pending') continue;
    const exp = Number(o.expiresAt || (Number(o.createdAt || 0) + ORDER_TTL_MS));
    if (Number.isFinite(exp) && now > exp) {
      o.status = 'expired';
      o.expiredAt = now;
      changed = true;
    }
  }
  return changed;
}

async function processBdsdText(rawText, meta) {
  const m = meta || {};
  const msgKey = m.messageId ? (String(m.chatId || '') + ':' + String(m.messageId)) : '';
  if (msgKey && processedBdsdMsgs.has(msgKey)) return { ok: true, skipped: 'duplicate' };
  const parsed = parseBdsdMessage(rawText);
  if (!parsed) return { ok: true, skipped: 'no-amount' };

  const orders = readOrders();
  const expiredChanged = expirePendingOrders(orders);
  const ord = orders.find((o) => {
    if (!o || o.status !== 'pending' || !o.code) return false;
    const code = String(o.code).trim().toUpperCase();
    return code.length >= 4 && parsed.ndUpper.includes(code);
  });
  if (!ord) {
    if (expiredChanged) writeOrders(orders);
    return { ok: true, skipped: 'no-matching-order', amount: parsed.amount };
  }

  const users = readUsers();
  const u = users.find((x) => x.username === ord.username);
  if (!u) return { ok: false, error: 'user-not-found' };

  if (msgKey) {
    processedBdsdMsgs.add(msgKey);
    if (processedBdsdMsgs.size > 2000) {
      const first = processedBdsdMsgs.values().next().value;
      processedBdsdMsgs.delete(first);
    }
  }

  const credit = parsed.amount;
  u.walletBalance = Math.round(Number(u.walletBalance || 0)) + credit;
  u.totalDeposited = Math.round(Number(u.totalDeposited || 0)) + credit;
  writeUsers(users);

  ord.expectedAmount = ord.amount;
  ord.amount = credit;
  ord.paidAmount = credit;
  ord.status = 'approved';
  ord.autoApproved = true;
  ord.approvedAt = Date.now();
  ord.bdsdRaw = String(rawText || '').slice(0, 300);
  writeOrders(orders);

  const notifs = readNotifs();
  notifs.push({
    id: 'bdsd-' + Date.now(),
    title: 'Nạp tiền tự động thành công',
    message: 'Tài khoản @' + u.username + ' đã được cộng +' + credit.toLocaleString('vi-VN') + 'đ (Mã ' + ord.code + ').',
    level: 'success',
    createdAt: Date.now()
  });
  writeNotifs(notifs);

  broadcastDepositSuccess(u, ord, credit, 'Bank (Auto BDSD)').catch(() => {});
  return { ok: true, credited: true, username: u.username, code: ord.code, amount: credit };
}

function makeTgLinkToken(username) {
  const tok = 'LINK_' + crypto.randomBytes(6).toString('hex').toUpperCase();
  tgLinkTokens.set(tok, { username, expires: Date.now() + 10 * 60 * 1000 });
  return tok;
}

async function handleTgUpdate(upd, cfg) {
  const msg = upd && (upd.message || upd.channel_post);
  if (!msg || !msg.chat || !msg.chat.id) return;
  const chatId = String(msg.chat.id);
  const text = String(msg.text || msg.caption || '').trim();
  if (TG_BDSD_CHAT_ID && chatId === TG_BDSD_CHAT_ID) {
    const res = await processBdsdText(text, { chatId, messageId: msg.message_id });
    if (res && res.credited) {
      await tgApi(cfg.token, 'sendMessage', {
        chat_id: chatId,
        reply_to_message_id: msg.message_id,
        text: '✅ Đã tự động cộng +' + Number(res.amount).toLocaleString('vi-VN') + 'đ cho @' + res.username + ' (Mã: ' + res.code + ')'
      });
    }
    return;
  }

  if (text.startsWith('/start')) {
    const arg = text.split(/\s+/)[1] || '';
    if (arg.startsWith('LINK_')) {
      const rec = tgLinkTokens.get(arg);
      if (!rec || rec.expires < Date.now()) {
        await tgApi(cfg.token, 'sendMessage', { chat_id: chatId, text: '⚠ Mã liên kết đã hết hạn. Vui lòng quay lại web lấy liên kết mới.' });
        return;
      }
      tgPendingLink.set(chatId, { username: rec.username, token: arg, expires: Date.now() + 5 * 60 * 1000 });
      await tgApi(cfg.token, 'sendMessage', {
        chat_id: chatId,
        text: '🔗 Liên kết tài khoản @' + rec.username + '\nBấm nút "📱 Chia sẻ Số Điện Thoại" bên dưới để nhận mã OTP xác nhận (hiệu lực 5 phút).',
        reply_markup: {
          keyboard: [[{ text: '📱 Chia sẻ Số Điện Thoại nhận OTP', request_contact: true }]],
          resize_keyboard: true,
          one_time_keyboard: true
        }
      });
      return;
    }
    if (arg.startsWith('OTP_')) {
      const uname = arg.slice(4).trim().toLowerCase();
      const u = readUsers().find((x) => x.username === uname);
      if (!u) {
        await tgApi(cfg.token, 'sendMessage', { chat_id: chatId, text: '❌ Không tìm thấy tài khoản @' + uname });
        return;
      }
      if (u.telegramChatId && String(u.telegramChatId) === chatId && u.phone) {
        const otp = String(crypto.randomInt(100000, 999999));
        otpStore.set(u.username, { otp, expires: Date.now() + 5 * 60 * 1000 });
        await tgApi(cfg.token, 'sendMessage', {
          chat_id: chatId,
          text: '🔑 Mã OTP khôi phục mật khẩu cho @' + u.username + ' là: ' + otp + '\n⏱ Có hiệu lực 5 phút. Quay lại web để nhập OTP.'
        });
        return;
      }
      tgPendingOtpUsers.set(chatId, { username: uname, expires: Date.now() + 5 * 60 * 1000 });
      await tgApi(cfg.token, 'sendMessage', {
        chat_id: chatId,
        text: '🔐 Xác minh khôi phục mật khẩu cho @' + uname + '\nBấm nút "📱 Chia sẻ Số Điện Thoại" bên dưới để nhận mã OTP (hiệu lực 5 phút).',
        reply_markup: {
          keyboard: [[{ text: '📱 Chia sẻ Số Điện Thoại nhận OTP', request_contact: true }]],
          resize_keyboard: true,
          one_time_keyboard: true
        }
      });
      return;
    }
    const botMenuMarkup = {
      keyboard: [
        [{ text: '👤 Hồ Sơ Tài Khoản' }, { text: '💰 Số Dư & Gói VIP' }],
        [{ text: '🔑 Key & Bảo Mật' }, { text: '🌐 Mở Website' }]
      ],
      resize_keyboard: true
    };
    const linked = readUsers().find((x) => String(x.telegramChatId || '') === chatId);
    if (linked) {
      const view = safeUserView(linked);
      await tgApi(cfg.token, 'sendMessage', {
        chat_id: chatId,
        parse_mode: 'HTML',
        text: '👋 Xin chào <b>@' + escHtmlTg(view.username) + '</b>\n• Số dư: <b>' + Number(view.walletBalance || 0).toLocaleString('vi-VN') + 'đ</b>\n• Gói VIP: <b>' + escHtmlTg(view.hasKey ? view.plan : 'Chưa có gói') + '</b>\n\nChọn nhanh chức năng bên dưới hoặc gõ /hoso, /sodu, /key:',
        reply_markup: botMenuMarkup
      });
    } else {
      await tgApi(cfg.token, 'sendMessage', {
        chat_id: chatId,
        text: '👋 Chào mừng bạn đến với Bot TUNG METSI! Hãy bấm nút "Liên kết Telegram" trên web để kết nối tài khoản & nhận 1 Giờ PRO MAX miễn phí.',
        reply_markup: botMenuMarkup
      });
    }
    return;
  }

  // Bot interactive commands & menu buttons
  if (/^(\/(me|hoso|sodu|key|menu|help)|👤 Hồ Sơ Tài Khoản|💰 Số Dư & Gói VIP|🔑 Key & Bảo Mật|🌐 Mở Website|🏠 Menu Chính)$/i.test(text)) {
    const linked = readUsers().find((x) => String(x.telegramChatId || '') === chatId);
    if (/🌐 Mở Website/i.test(text)) {
      const urlBtn = cfg.webUrl && /^https?:\/\//i.test(cfg.webUrl)
        ? { inline_keyboard: [[{ text: '🌐 Mở Website TUNG METSI', url: cfg.webUrl }]] } : undefined;
      await tgApi(cfg.token, 'sendMessage', {
        chat_id: chatId,
        text: '🌐 Truy cập hệ thống TUNG METSI tại: ' + (cfg.webUrl || 'Website chính thức'),
        reply_markup: urlBtn
      });
      return;
    }
    if (!linked) {
      await tgApi(cfg.token, 'sendMessage', {
        chat_id: chatId,
        text: '⚠️ Tài khoản Telegram của bạn chưa liên kết với tài khoản Web nào. Vui lòng đăng nhập trên web rồi bấm "Liên kết Telegram".'
      });
      return;
    }
    const v = safeUserView(linked);
    const expTxt = v.hasKey ? (v.isLifetime ? 'VĨNH VIỄN' : new Date(v.exp).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })) : 'Chưa kích hoạt';
    const infoCard = [
      '👤 <b>HỒ SƠ TÀI KHOẢN CỦA BẠN</b>',
      '──────────────────────',
      '<blockquote>• Tài khoản: <b>' + escHtmlTg(v.username) + '</b>',
      '• UID Web: <code>' + escHtmlTg(v.uid) + '</code>',
      '• Số dư ví: <b>' + Number(v.walletBalance || 0).toLocaleString('vi-VN') + 'đ</b>',
      '• Gói VIP: <b>' + escHtmlTg(v.hasKey ? v.plan : 'Chưa kích hoạt') + '</b>',
      '• Hạn dùng: <b>' + escHtmlTg(expTxt) + '</b>',
      '• Mã Key: <code>' + escHtmlTg(linked.key || 'Chưa có') + '</code>',
      '• IP gần nhất: <code>' + escHtmlTg(linked.lastIp || '—') + '</code></blockquote>'
    ].join('\n');
    const inlineKb = [];
    if (cfg.webUrl && /^https?:\/\//i.test(cfg.webUrl)) inlineKb.push([{ text: '🌐 Mở Website TUNG METSI', url: cfg.webUrl }]);
    await tgApi(cfg.token, 'sendMessage', {
      chat_id: chatId,
      parse_mode: 'HTML',
      text: infoCard,
      reply_markup: inlineKb.length ? { inline_keyboard: inlineKb } : undefined
    });
    return;
  }

  if (msg.contact && msg.contact.phone_number) {
    const phone = String(msg.contact.phone_number).replace(/[^0-9+]/g, '');
    const pendLink = tgPendingLink.get(chatId);
    if (pendLink && pendLink.expires >= Date.now()) {
      tgPendingLink.delete(chatId);
      tgLinkTokens.delete(pendLink.token);
      const otp = String(crypto.randomInt(100000, 999999));
      const tgUser = msg.from && msg.from.username ? String(msg.from.username) : '';
      linkOtpStore.set(pendLink.username, { otp, chatId, tgUser, phone, expires: Date.now() + 5 * 60 * 1000 });
      await tgApi(cfg.token, 'sendMessage', {
        chat_id: chatId,
        text: '🔑 Mã OTP liên kết tài khoản @' + pendLink.username + ' là: ' + otp + '\n⏱ Có hiệu lực 5 phút. Hãy quay lại web nhập mã OTP này để hoàn tất liên kết!',
        reply_markup: { remove_keyboard: true }
      });
      return;
    }
    const pend = tgPendingOtpUsers.get(chatId);
    if (!pend || pend.expires < Date.now()) {
      await tgApi(cfg.token, 'sendMessage', { chat_id: chatId, text: '⚠ Phiên yêu cầu OTP đã hết hạn. Vui lòng bấm Quên mật khẩu trên web lại.' });
      return;
    }
    const users = readUsers();
    const u = users.find((x) => x.username === pend.username);
    if (!u) return;
    if (u.phone && u.phone !== phone) {
      await tgApi(cfg.token, 'sendMessage', { chat_id: chatId, text: '❌ Số điện thoại không khớp với SĐT đã lưu của tài khoản @' + u.username });
      return;
    }
    u.phone = phone;
    u.telegramChatId = chatId;
    writeUsers(users);
    tgPendingOtpUsers.delete(chatId);

    const otp = String(crypto.randomInt(100000, 999999));
    otpStore.set(u.username, { otp, expires: Date.now() + 5 * 60 * 1000 });
    await tgApi(cfg.token, 'sendMessage', {
      chat_id: chatId,
      text: '🔑 Mã OTP của @' + u.username + ' là: ' + otp + '\n⏱ Có hiệu lực trong 5 phút. Quay lại web để nhập OTP và đặt mật khẩu mới.',
      reply_markup: { remove_keyboard: true }
    });
  }
}

function startTelegramBotWorker() {
  async function loop() {
    const cfg = activeTgBot();
    if (cfg.token) {
      const res = await tgApi(cfg.token, 'getUpdates', { offset: tgPollOffset, timeout: 20, allowed_updates: ['message', 'channel_post'] });
      if (res && res.ok && Array.isArray(res.result)) {
        for (const upd of res.result) {
          tgPollOffset = Math.max(tgPollOffset, Number(upd.update_id || 0) + 1);
          try { await handleTgUpdate(upd, cfg); } catch (e) {}
        }
      }
    }
    setTimeout(loop, cfg.token ? 1200 : 12000);
  }
  setTimeout(loop, 2500);
}


/* ---------------- user accounts (scrypt + HttpOnly cookie) & notifications ---------------- */
const userSessions = new Map();
const USER_SESSION_MS = 7 * 24 * 60 * 60 * 1000;
function deviceRegistryFile() { return path.join(DATA, 'device-registry.json'); }
function readDeviceRegistry() {
  try {
    const j = JSON.parse(fs.readFileSync(deviceRegistryFile(), 'utf8'));
    return {
      devices: (j && j.devices && typeof j.devices === 'object') ? j.devices : {},
      ips: (j && j.ips && typeof j.ips === 'object') ? j.ips : {},
      tgIds: (j && j.tgIds && typeof j.tgIds === 'object') ? j.tgIds : {}
    };
  } catch (e) { return { devices: {}, ips: {}, tgIds: {} }; }
}
function writeDeviceRegistry(reg) {
  try { fs.writeFileSync(deviceRegistryFile(), JSON.stringify(reg)); } catch (e) {}
}
function usersDbFile() { return path.join(DATA, 'users.json'); }
function readUsers() {
  try { const j = JSON.parse(fs.readFileSync(usersDbFile(), 'utf8')); return Array.isArray(j) ? j : []; } catch (e) { return []; }
}
function writeUsers(rows) { fs.writeFileSync(usersDbFile(), JSON.stringify(rows.slice(-5000))); }
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(pw), Buffer.from(salt, 'hex'), 64).toString('hex');
  return { salt, hash };
}
function verifyPassword(pw, user) {
  if (!user || !user.salt || !user.hash) return false;
  try {
    const calc = crypto.scryptSync(String(pw), Buffer.from(user.salt, 'hex'), 64);
    const exp = Buffer.from(user.hash, 'hex');
    return calc.length === exp.length && crypto.timingSafeEqual(calc, exp);
  } catch (e) { return false; }
}
function setUserCookie(req, res, token, clear) {
  const secure = req.socket.encrypted || String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
  const value = clear ? 'tm_user=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' :
    'tm_user=' + encodeURIComponent(token) + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + Math.floor(USER_SESSION_MS / 1000) + (secure ? '; Secure' : '');
  res.setHeader('Set-Cookie', value);
}
function getUserSession(req) {
  const token = cookies(req).tm_user || '';
  const item = token && userSessions.get(token);
  if (!item) return null;
  if (item.expires < Date.now()) { userSessions.delete(token); return null; }
  const user = readUsers().find((u) => u.username === item.username);
  if (!user || user.blocked) return null;
  return { token, user };
}
function parseDeviceLabel(ua) {
  const s = String(ua || '');
  let os = 'Desktop';
  if (/iPhone/i.test(s)) os = 'iPhone';
  else if (/iPad/i.test(s)) os = 'iPad';
  else if (/Android/i.test(s)) os = 'Android Phone';
  else if (/Windows/i.test(s)) os = 'Windows PC';
  else if (/Mac OS/i.test(s)) os = 'Mac';
  let br = 'Browser';
  if (/CriOS|Chrome/i.test(s) && !/Edg/i.test(s)) br = 'Chrome';
  else if (/Safari/i.test(s) && !/Chrome/i.test(s)) br = 'Safari';
  else if (/Firefox/i.test(s)) br = 'Firefox';
  else if (/Edg/i.test(s)) br = 'Edge';
  return os + ' — ' + br;
}
function recordLoginEvent(user, req) {
  const ip = clientAddress(req);
  const device = parseDeviceLabel(req.headers['user-agent']);
  const list = Array.isArray(user.loginHistory) ? user.loginHistory.slice(0, 9) : [];
  list.unshift({ device, ip, at: Date.now() });
  user.loginHistory = list.slice(0, 8);
  user.lastIp = ip;
  user.lastLoginAt = Date.now();
}
function safeUserView(u, req) {
  const plans = { '0': ['BASIC', '#38bdf8'], '1': ['PRO', '#22c55e'], '2': ['PRO MAX', '#a855f7'], '3': ['VĨNH VIỄN', '#f6c453'], '9': ['NỘI BỘ', '#ff5f7e'] };
  const expMs = u.expiresAt ? new Date(u.expiresAt).getTime() : 0;
  const active = !u.blocked && Number.isFinite(expMs) && expMs > Date.now();
  const plan = plans[String(u.planCode || '1')] || plans['1'];
  const uidHash = sha256('tm_uid:' + u.username);
  const uid = uidHash.slice(0, 16).toUpperCase();
  const uid6 = String(parseInt(uidHash.slice(0, 8), 16) % 1000000).padStart(6, '0');
  const bal = Math.max(0, Math.round(Number(u.walletBalance || 0)));
  const integrityMd5 = md5Hex(uid + ':' + bal + ':' + (u.expiresAt || 'none'));
  const integritySig = hmacSha256(uid + ':' + bal + ':' + (u.expiresAt || 'none') + ':' + (u.planCode || '1')).slice(0, 24).toUpperCase();
  return {
    uid,
    uid6,
    username: u.username,
    displayName: u.username,
    avatar: 'anh-dai-dien-mac-dinh.webp',
    hasKey: active,
    allowAutoBet: !!(active && String(u.planCode || '1') !== '0'),
    isLifetime: !!(active && String(u.planCode || '') === '3' && expMs - Date.now() > 3650 * 86400000),
    planCode: String(u.planCode || '1'),
    plan: active ? plan[0] : 'NONE',
    color: active ? plan[1] : '#8b93a7',
    exp: u.expiresAt || null,
    daysLeft: active ? Math.max(0, Math.ceil((expMs - Date.now()) / 86400000)) : 0,
    createdAt: u.createdAt || Date.now(),
    lastLoginAt: u.lastLoginAt || Date.now(),
    currentIp: req ? clientAddress(req) : (u.lastIp || '—'),
    loginHistory: Array.isArray(u.loginHistory) ? u.loginHistory.slice(0, 8) : [],
    telegramLinked: !!u.telegramChatId,
    telegramUsername: String(u.telegramUsername || ''),
    blocked: !!u.blocked,
    walletBalance: bal,
    totalDeposited: Math.round(Number(u.totalDeposited || 0)),
    totalSpent: Math.round(Number(u.totalSpent || 0)),
    integrityMd5,
    integritySig
  };
}

function md5Hex(s) { return crypto.createHash('md5').update(String(s)).digest('hex'); }
function hmacSha256(s) {
  const key = KEY_SECRET || 'tung-metsi-default-hmac-key-32bytes';
  return crypto.createHmac('sha256', key).update(String(s)).digest('hex');
}

const DEFAULT_PACKAGES = [
  { id: '1d',       name: 'Gói Basic (1 Ngày)',     days: 1,     price: 15000,  planCode: '0', badge: 'BASIC',     allowAutoBet: false, desc: 'Full tính năng (trừ Auto Cược)' },
  { id: '3d',       name: 'Gói Pro (3 Ngày)',       days: 3,     price: 31000,  planCode: '1', badge: 'PRO',       allowAutoBet: true,  desc: 'Full tính năng + Auto Cược' },
  { id: '30d',      name: 'Gói Pro Max (1 Tháng)',  days: 30,    price: 120000, planCode: '2', badge: 'PRO MAX',   allowAutoBet: true,  desc: 'Full tính năng + Auto Cược' },
  { id: 'lifetime', name: 'Gói Vĩnh Viễn',          days: 36500, price: 499000, planCode: '3', badge: 'VĨNH VIỄN', allowAutoBet: true,  lifetime: true, desc: 'Không giới hạn · Thuật toán AI VIP · Hỗ trợ 24/7' }
];
function siteConfigFile() { return path.join(DATA, 'site-cau-hinh.json'); }
function readSiteConfig() {
  const def = {
    support: '@saiginh200',
    supportUrl: 'https://t.me/saiginh200',
    tickerText: 'Chào mừng bạn đến với TUNG METSI · Hệ thống cập nhật cầu 24/7',
    contactEmail: 'tungmetsi@gmail.com',
    contactAddress: 'Số 18 Ngõ 105 Láng Hạ, Đống Đa, Hà Nội',
    tgBotToken: TG_BOT_TOKEN,
    tgBotUsername: String(process.env.TELEGRAM_BOT_USERNAME || '').trim().replace(/^@/, ''),
    tgAdminChatId: TG_ADMIN_CHAT_ID,
    notifyOnVisit: false,
    notifyOnRegister: true,
    webUrl: String(process.env.WEB_URL || '').trim(),
    notifyChatIds: String(process.env.TG_NOTIFY_CHATS || '').trim(),
    notifyChannelUrl: String(process.env.TG_NOTIFY_CHANNEL_URL || '').trim(),
    pkgPrices: {}
  };
  try {
    const j = JSON.parse(fs.readFileSync(siteConfigFile(), 'utf8'));
    return Object.assign(def, j && typeof j === 'object' ? j : {});
  } catch (e) { return def; }
}
function writeSiteConfig(cfg) { fs.writeFileSync(siteConfigFile(), JSON.stringify(cfg, null, 2)); }
function getPackages() {
  const sc = readSiteConfig();
  const ov = sc.pkgPrices || {};
  return DEFAULT_PACKAGES.map((p) => {
    const custom = Number(ov[p.id]);
    return Object.assign({}, p, { price: Number.isFinite(custom) && custom >= 1000 ? Math.round(custom) : p.price });
  });
}
function bankFile() { return path.join(DATA, 'bank-cau-hinh.json'); }
function readBankConfig() {
  try {
    const j = JSON.parse(fs.readFileSync(bankFile(), 'utf8'));
    if (j && j.bankId && j.accountNo) return j;
  } catch (e) {}
  return { bankId: 'MB', accountNo: '0987654321', accountName: 'TUNG METSI' };
}
function writeBankConfig(cfg) { fs.writeFileSync(bankFile(), JSON.stringify(cfg)); }

function ordersFile() { return path.join(DATA, 'orders.json'); }
function readOrders() {
  try { const j = JSON.parse(fs.readFileSync(ordersFile(), 'utf8')); return Array.isArray(j) ? j : []; } catch (e) { return []; }
}
function writeOrders(rows) { fs.writeFileSync(ordersFile(), JSON.stringify(rows.slice(-2000))); }

function notifDbFile() { return path.join(DATA, 'notifications.json'); }
function readNotifs() {
  try {
    const j = JSON.parse(fs.readFileSync(notifDbFile(), 'utf8'));
    if (Array.isArray(j) && j.length) return j;
  } catch (e) {}
  return [
    { id: 'welcome-v11', title: 'Chào mừng đến với TUNG METSI v11', message: 'Hệ thống hỗ trợ đăng ký tài khoản bảo mật, 22 bộ dò tín hiệu và thông báo realtime.', level: 'success', createdAt: Date.now() }
  ];
}
function writeNotifs(rows) { fs.writeFileSync(notifDbFile(), JSON.stringify(rows.slice(-50))); }


/* ---------------- store (memory + disk) ---------------- */
const stores = new Map();
const feedMeta = new Map();

function keyOf(game, mode) { return game + '|' + mode; }
function storePath(game, mode) { return path.join(DATA, `h-${game}-${mode}.json`); }

function emptyStore() { return { v: ENGINE_VER, sessions: [], preds: [], savedAt: 0 }; }

function loadStore(game, mode) {
  const k = keyOf(game, mode);
  if (stores.has(k)) return stores.get(k);
  let st = emptyStore();
  try {
    const j = JSON.parse(fs.readFileSync(storePath(game, mode), 'utf8'));
    st = {
      v: j.v || '7',
      sessions: Array.isArray(j.sessions) ? j.sessions : [],
      preds: Array.isArray(j.preds) ? j.preds : []
    };
    if (j.v !== ENGINE_VER) { st.v = ENGINE_VER; st.preds = []; }  // reset điểm cũ khi đổi engine
  } catch (e) { /* first run */ }
  stores.set(k, st);
  return st;
}

function saveStore(game, mode, st) {
  try {
    st.sessions = st.sessions.slice(-400);
    st.preds = st.preds.slice(-260);
    st.v = ENGINE_VER;
    fs.writeFileSync(storePath(game, mode), JSON.stringify(st));
    st.savedAt = Date.now();
  } catch (e) {}
}

/* ---------------- upstream ---------------- */
async function fetchUpstream(u, hostHeader, ms) {
  const target = new URL(u);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms || 9000);
  try {
    const headers = {
      'Accept': 'application/json, text/plain, */*',
      'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Mobile Safari/537.36',
      'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
      'Referer': target.origin + '/'
    };
    // Native fetch follows HTTP redirects and decompresses gzip/br responses.
    // A custom Host header is only used when explicitly configured by operator.
    if (hostHeader && process.env.HOST_FORCE) headers.Host = hostHeader;
    const response = await fetch(target.toString(), {
      method: 'GET', headers, signal: controller.signal, redirect: 'follow',
      cache: 'no-store'
    });
    if (!response.ok) throw new Error('upstream ' + response.status);
    const body = await response.text();
    if (body.length > 6e6) throw new Error('upstream-too-large');
    try { return JSON.parse(body); }
    catch (e) { throw new Error('bad-json'); }
  } catch (e) {
    if (e && e.name === 'AbortError') throw new Error('timeout');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

function normalise(kind, data) {
  // API vendors may wrap a feed in several layers; handle JSON strings,
  // nested arrays, alternate casing and numeric values encoded as strings.
  const ARRAY_KEYS = [
    'list', 'data', 'items', 'sessions', 'records', 'rows', 'history',
    'result', 'payload', 'response', 'results', 'datalist', 'listdata',
    'resultlist', 'historylist', 'sessionlist', 'gamedata', 'periods', 'rounds'
  ];
  function normKey(s) {
    return String(s).toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]/g, '');
  }
  function unwrapRows(value, depth) {
    if (typeof value === 'string') {
      const raw = value.trim();
      if ((raw.startsWith('{') || raw.startsWith('[')) && depth < 6) {
        try { return unwrapRows(JSON.parse(raw), depth + 1); } catch (e) { return []; }
      }
      return [];
    }
    if (Array.isArray(value)) return value.filter((x) => x && typeof x === 'object' && !Array.isArray(x));
    if (!value || typeof value !== 'object' || depth > 6) return [];
    const entries = Object.entries(value);
    const normalizedKeys = entries.map(([k]) => normKey(k));
    const hasSession = ['sessionid', 'session', 'phien', 'maphien', 'roundid', 'period', 'issue', 'id'].some((k) => normalizedKeys.includes(k));
    const hasOutcome = ['dicesum', 'sum', 'point', 'total', 'tong', 'dice', 'dices', 'firstdice', 'xucxac1', 'result', 'ketqua', 'side', 'outcome', 'prediction'].some((k) => normalizedKeys.includes(k));
    if (hasSession && hasOutcome) return [value];
    if (value.current && typeof value.current === 'object' && Array.isArray(value.history)) {
      return [value.current].concat(value.history.filter((x) => x && typeof x === 'object'));
    }
    for (const wanted of ARRAY_KEYS) {
      const pair = entries.find(([k]) => normKey(k) === wanted);
      if (!pair) continue;
      const child = pair[1];
      if (Array.isArray(child)) {
        const rows = child.filter((x) => x && typeof x === 'object' && !Array.isArray(x));
        if (rows.length) return rows;
      }
      if (child && typeof child === 'object' || typeof child === 'string') {
        const rows = unwrapRows(child, depth + 1);
        if (rows.length) return rows;
      }
    }
    // Some feeds use { data: { 0: {...}, 1: {...} } } or unnamed wrappers.
    for (const [, child] of entries) {
      if (!child || typeof child !== 'object') continue;
      const rows = unwrapRows(child, depth + 1);
      if (rows.length) return rows;
    }
    return [];
  }
  function field(obj, names, depth) {
    depth = depth || 0;
    if (!obj || typeof obj !== 'object' || depth > 2) return null;
    const wanted = new Set(names.map(normKey));
    for (const k of Object.keys(obj)) {
      const value = obj[k];
      if (wanted.has(normKey(k)) && value !== '' && value != null) {
        if (typeof value !== 'object' || Array.isArray(value)) return value;
        // `session` and `result` are sometimes nested objects, not scalar IDs/results.
      }
    }
    // Some providers place dice/result fields one or two levels below the session.
    for (const k of Object.keys(obj)) {
      const child = obj[k];
      if (child && typeof child === 'object' && !Array.isArray(child)) {
        const nested = field(child, names, depth + 1);
        if (nested != null) return nested;
      }
    }
    return null;
  }
  function num(v) {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (typeof v === 'string') {
      const cleaned = v.trim().replace(/^#/, '').replace(/,(?=\d{3}(?:\D|$))/g, '');
      if (/^[-+]?\d+(?:\.\d+)?$/.test(cleaned)) return Number(cleaned);
    }
    return null;
  }
  function sideOf(v) {
    if (v == null) return null;
    const x = String(v).toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/Đ/g, 'D').trim();
    if (x === 'T' || /TAI|OVER|BIG|HIGH/.test(x)) return 'T';
    if (x === 'X' || /XIU|UNDER|SMALL|LOW/.test(x)) return 'X';
    return null;
  }
  function diceFrom(x) {
    const raw = field(x, ['dice', 'dices', 'facesList', 'faceslist', 'diceValues', 'diceResult', 'xuc_xac', 'xucxac', 'xucxacValues']);
    let dice = [];
    if (Array.isArray(raw)) dice = raw.map((v) => typeof v === 'object' && v ? num(field(v, ['value', 'dice', 'point'])) : num(v));
    else if (typeof raw === 'string') dice = raw.match(/\d+/g)?.map(Number) || [];
    if (dice.length !== 3 || dice.some((n) => n == null || n < 1 || n > 6 || !Number.isInteger(n))) {
      const aliases = [
        ['FirstDice', 'Dice1', 'dice_1', 'xuc_xac_1', 'xucxac1', 'x1', 'd1'],
        ['SecondDice', 'Dice2', 'dice_2', 'xuc_xac_2', 'xucxac2', 'x2', 'd2'],
        ['ThirdDice', 'Dice3', 'dice_3', 'xuc_xac_3', 'xucxac3', 'x3', 'd3']
      ];
      const parts = aliases.map((a) => num(field(x, a)));
      dice = parts.every((n) => n != null && n >= 1 && n <= 6 && Number.isInteger(n)) ? parts : [];
    }
    return dice;
  }

  const list = unwrapRows(data, 0);
  const unique = new Map();
  for (const x of list) {
    const sidRaw = field(x, [
      'SessionId', 'sessionId', 'session', 'session_id', 'phien', 'maPhien', 'gameNum', 'gamenum',
      'roundId', 'round', 'period', 'issue', 'issueId', 'issueNo', 'gameId', 'gameSessionId', 'sessionNo', 'phienNo', 'id', '_id'
    ]);
    const sid = num(sidRaw);
    if (sid == null || !Number.isSafeInteger(sid) || sid <= 0) continue;

    const dice = diceFrom(x);
    const declared = num(field(x, [
      'DiceSum', 'sum', 'point', 'total', 'tong', 'tongDiem', 'totalPoint',
      'score', 'totalScore', 'resultNumber'
    ]));
    // Three dice are the source of truth. This also handles triples as normal
    // T/X results by the same 3..10 / 11..18 threshold used by this tool.
    const sum = dice.length === 3 ? dice[0] + dice[1] + dice[2] : declared;
    let side = sum != null && Number.isInteger(sum) && sum >= 3 && sum <= 18
      ? (sum >= 11 ? 'T' : 'X') : sideOf(field(x, ['prediction', 'result', 'ket_qua', 'ketqua', 'side', 'outcome', 'winLose']));
    if (!side) {
      const rt = num(field(x, ['resultType']));
      if (rt === 3) side = 'T';
      else if (rt === 4) side = 'X';
    }
    if (!side) continue;
    if (sum != null && (!Number.isInteger(sum) || sum < 3 || sum > 18)) continue;
    const tsRaw = field(x, ['timeMilli', 'Thoi_gian', 'thoi_gian', 'createdAt', 'time']);
    const ts = typeof tsRaw === 'number' ? tsRaw : (tsRaw ? Date.parse(String(tsRaw).replace(' ', 'T')) || 0 : 0);
    const upPick = sideOf(field(x, ['du_doan', 'dudoan', 'nextPick']));
    unique.set(sid, { sid, dice, sum: sum == null ? null : sum, side, ts, upPick: upPick || null });
  }
  return Array.from(unique.values()).sort((a, b) => (a.ts && b.ts && a.ts !== b.ts) ? (a.ts - b.ts) : (a.sid - b.sid));
}

function mergeSessions(old, rows) {
  const map = {};
  old.forEach((r) => { if (r && r.sid != null) map[r.sid] = r; });
  rows.forEach((r) => { if (r && r.sid != null) map[r.sid] = r; });
  return Object.keys(map).map((k) => map[k]).sort((a, b) => a.sid - b.sid).slice(-400);
}

/* ---------------- streak helpers ---------------- */
function streakInfo(st) {
  // Ignore the trailing, not-yet-resolved prediction. This is important because
  // the worker polls the same session several times before a new result arrives.
  let cursor = st.preds.length - 1;
  while (cursor >= 0 && st.preds[cursor].hit !== true && st.preds[cursor].hit !== false) cursor--;
  let ms = 0;
  for (let i = cursor; i >= 0; i--) {
    const p = st.preds[i];
    if (p.skip) break;
    if (p.hit === true) break;
    if (p.hit === false) { ms++; continue; }
    break;
  }
  const recent = st.preds.filter((p) => !p.skip && (p.hit === true || p.hit === false)).slice(-12);
  const recentMiss = recent.filter((p) => p.hit === false).length;
  const lastResolved = cursor >= 0 ? st.preds[cursor] : null;
  const lastPick = lastResolved ? lastResolved.pick : null;
  return { ms, recentMiss, lastPick, recent };
}

/* ---------------- advance one feed ---------------- */
function advance(game, mode, rows) {
  const st = loadStore(game, mode);
  st.sessions = mergeSessions(st.sessions, rows);

  const byId = {};
  st.sessions.forEach((s) => { byId[s.sid] = s; });
  st.preds.forEach((p) => {
    if (p.hit === true || p.hit === false) return;
    const s = byId[p.sid];
    if (!s) return;
    p.actual = s.side;
    p.sum = s.sum;
    p.hit = (s.side === p.pick);
    p.gradedAt = Date.now();
  });

  const lastSid = st.sessions.length ? st.sessions[st.sessions.length - 1].sid : 0;
  const nextSid = lastSid + 1;
  const info = streakInfo(st);
  let pred = null;

  if (st.sessions.length >= 1) {
    let a = null;
    if (st.sessions.length >= 20) {
      const ctxRows = st.sessions.slice(-240);
      a = Engine.analyze(ctxRows, {
        game, mode, missStreak: info.ms, recentMiss: info.recentMiss,
        lastPick: info.lastPick, windowSize: 12, pctFloor: pctFloor(st), invert: invertFlag(st)
      });
    } else {
      const lastRow = st.sessions[st.sessions.length - 1];
      const rec = st.sessions.slice(-6);
      const tCount = rec.filter((r) => r.side === 'T').length;
      const pick = (lastRow && lastRow.upPick) || (tCount > rec.length / 2 ? 'T' : 'X');
      a = {
        pick, conf: 0.64, pct: 64.0, level: 'KHỞI TẠO', cau: 'THEO NHỊP PHIÊN',
        skip: false, guard: 'READY', need: 1, agree: 1, why: 'Khởi tạo dữ liệu trực tiếp'
      };
    }
    if (a && (a.pick === 'T' || a.pick === 'X')) {
      const payload = {
        pick: a.pick, conf: a.conf, pct: a.pct, level: a.level, cau: a.cau,
        skip: !!a.skip, guard: a.guard, need: a.need, agree: a.agree,
        missStreak: info.ms, recentMiss: info.recentMiss, why: a.why,
        engine: ENGINE_VER, updatedAt: Date.now()
      };
      const exists = st.preds.find((p) => p.sid === nextSid);
      if (exists) Object.assign(exists, payload);
      else st.preds.push(Object.assign({ sid: nextSid, hit: null, actual: null, sum: null, at: Date.now() }, payload));
      pred = exists || st.preds[st.preds.length - 1];
    }
  }

  // dọn pred quá cũ (giữ 260)
  st.preds = st.preds.slice(-260);
  saveStore(game, mode, st);
  return { st, pred };
}

/* backfill lịch sử dự đoán (chạy 1 lần khi store mới / đổi engine) */
function backfill(game, mode) {
  const st = loadStore(game, mode);
  const ss = st.sessions;
  if (ss.length < 45) {
    // Existing cached history can still seed an upcoming forecast while the API is offline.
    if (ss.length >= 20) advance(game, mode, ss);
    return;
  }
  const graded = st.preds.filter((p) => p.hit === true || p.hit === false).length;
  if (graded >= 40) {
    if (ss.length >= 20) advance(game, mode, ss);
    return;
  }

  const have = new Set(st.preds.map((p) => p.sid));
  const start = Math.max(20, ss.length - 200);
  const added = [];
  let ms = 0, lastPick = null, recent = [];
  const historyPreds = st.preds.slice();

  function shouldInvert() {
    const last30 = historyPreds.filter((p) => !p.skip && (p.hit === true || p.hit === false)).slice(-30);
    if (last30.length < 20) return false;
    return last30.filter((p) => p.hit === true).length / last30.length <= 0.40;
  }

  for (let i = start; i < ss.length; i++) {
    const recentMiss = recent.slice(-12).filter((x) => x === false).length;
    const a = Engine.analyze(ss.slice(Math.max(0, i - 240), i), {
      game, mode, missStreak: ms, recentMiss, lastPick,
      pctFloor: pctFloorFrom(historyPreds), invert: shouldInvert()
    });
    if (a.pick !== 'T' && a.pick !== 'X') continue;
    const actual = ss[i].side;
    const ok = a.pick === actual;
    const decision = {
      sid: ss[i].sid, pick: a.pick, conf: a.conf, pct: a.pct, level: a.level, cau: a.cau,
      skip: !!a.skip, guard: a.guard, actual, sum: ss[i].sum,
      hit: ok, at: 0, updatedAt: 0, backfilled: true, engine: ENGINE_VER
    };
    if (!have.has(ss[i].sid)) added.push(decision);
    historyPreds.push(decision);
    lastPick = a.pick;
    if (a.skip) ms = 0;
    else { recent.push(ok); if (ok) ms = 0; else ms++; }
  }
  if (added.length) {
    st.preds = st.preds.concat(added).sort((x, y) => x.sid - y.sid);
    saveStore(game, mode, st);
  }
  // Create the next-session prediction from the latest cached result even if the upstream
  // API cannot be reached during startup. The feed status remains explicitly offline/stale.
  if (st.sessions.length >= 20) advance(game, mode, st.sessions);
}

function invertFlag(st) {
  const rec = st.preds.filter((p) => !p.skip && (p.hit === true || p.hit === false)).slice(-30);
  if (rec.length < 20) return false;
  return (rec.filter((p) => p.hit === true).length / rec.length) <= 0.40;
}

function pctFloorFrom(preds) {
  const arr = (preds || []).filter((p) => typeof p.pct === 'number' && p.pct > 0).slice(-60)
    .map((p) => p.pct).sort((a, b) => a - b);
  if (arr.length < 15) return 57;
  return Math.max(52, Math.min(62, arr[Math.floor(arr.length * 0.4)]));
}
function pctFloor(st) { return pctFloorFrom(st.preds); }

function summarise(st, limit) {
  const graded = st.preds.filter((p) => (p.hit === true || p.hit === false) && !p.skip).slice(-(limit || 200));
  const wins = graded.filter((p) => p.hit === true).length;
  let streak = 0, worst = 0;
  const info = streakInfo(st);
  st.preds.forEach((p) => {
    if (p.hit !== true && p.hit !== false) return;
    if (p.skip) { streak = 0; return; }
    if (p.hit === false) { streak++; worst = Math.max(worst, streak); }
    else streak = 0;
  });
  return {
    graded: graded.length, correct: wins, wrong: graded.length - wins,
    rate: graded.length ? Math.round(wins * 1000 / graded.length) / 10 : 0,
    streak: info.ms, worst, skipCount: st.preds.filter((p) => p.skip).length
  };
}

/* ---------------- feed refresh ---------------- */
async function refreshFeed(game, mode, force) {
  const g = GAMES[game], f = g && g.feeds && g.feeds[mode];
  if (!f) return null;
  const k = keyOf(game, mode), meta = feedMeta.get(k) || {};
  if (meta.inflight) return meta.inflight;
  const gap = Math.max(2500, Number(f.fetchGap || MIN_FETCH_GAP));
  if (!force && meta.lastTry && Date.now() - meta.lastTry < gap) return meta;
  meta.lastTry = Date.now(); feedMeta.set(k, meta);
  meta.inflight = (async () => {
    const t0 = Date.now();
    try {
      let raw;
      try {
        raw = await fetchUpstream(f.url, f.host || HOST_FORCE, Number(f.timeout || 5500));
      } catch (primaryErr) {
        if (f.fallbackUrl) raw = await fetchUpstream(f.fallbackUrl, f.host || HOST_FORCE, Number(f.timeout || 5500));
        else throw primaryErr;
      }
      const rows = normalise(f.kind, raw);
      if (!rows.length) throw new Error('empty');
      const out = advance(game, mode, rows);
      meta.latencyMs = Math.max(1, Date.now() - t0);
      meta.lastOk = Date.now(); meta.error = null; meta.rows = rows.length;
      meta.lastSid = out.st.sessions.length ? out.st.sessions[out.st.sessions.length - 1].sid : null;
      meta.sessions = out.st.sessions.length;
    } catch (e) {
      meta.latencyMs = Math.max(1, Date.now() - t0);
      meta.error = String(e && e.message || e);
      meta.fail = (meta.fail || 0) + 1;
    } finally {
      meta.inflight = null;
      feedMeta.set(k, meta);
    }
    return meta;
  })();
  return meta.inflight;
}


/* ---------------- Baccarat live analyzer ---------------- */
const baccaratCache = { tables: [], lastOk: 0, latencyMs: null, error: null, inflight: null };
const bcrPredStore = new Map(); // table -> { lastLen, pendingPick, history: [{ round, pick, actual, hit, at }] }
function analyzeBaccaratTable(row) {
  const res = Engine.analyzeBaccarat(row);
  const { table, seq, pick } = res;
  let st = bcrPredStore.get(table);
  if (!st) {
    st = { lastLen: seq.length, pendingPick: pick, history: [] };
    bcrPredStore.set(table, st);
  } else if (seq.length > st.lastLen) {
    const newOutcomes = seq.slice(st.lastLen);
    if (newOutcomes.length === 1 && st.pendingPick) {
      const actual = newOutcomes[0];
      const hit = actual === 'T' ? null : (st.pendingPick === actual);
      st.history.push({ round: seq.length, pick: st.pendingPick, actual, hit, at: Date.now() });
      if (st.history.length > 40) st.history = st.history.slice(-40);
    }
    st.lastLen = seq.length;
    st.pendingPick = pick;
  } else if (seq.length < st.lastLen) {
    // New shoe started
    st.lastLen = seq.length;
    st.pendingPick = pick;
    st.history = [];
  }
  const graded = st.history.filter((h) => h.hit === true || h.hit === false);
  const bcrWins = graded.filter((h) => h.hit === true).length;
  return Object.assign({}, res, {
    predHistory: st.history.slice(-16),
    predStats: { win: bcrWins, total: graded.length, rate: graded.length ? Math.round(bcrWins * 1000 / graded.length) / 10 : 0 }
  });
}
async function refreshBaccarat(force) {
  if (baccaratCache.inflight) return baccaratCache.inflight;
  if (!force && baccaratCache.lastOk && Date.now() - baccaratCache.lastOk < 3500) return baccaratCache;
  baccaratCache.inflight = (async () => {
    const t0 = Date.now();
    try {
      const parseBcrRows = (raw) => {
        const arr = Array.isArray(raw && raw.data) ? raw.data : (Array.isArray(raw) ? raw : []);
        return arr.map((r) => {
          if (!r || typeof r !== 'object') return null;
          const banRaw = r.ban != null ? String(r.ban).trim() : '';
          const table = String(r.table || (banRaw ? (/^\d+$/.test(banRaw) ? 'Bàn ' + banRaw : banRaw) : '')).trim();
          const result = String(r.result != null ? r.result : (r.results != null ? r.results : '')).trim();
          if (!table) return null;
          return Object.assign({}, r, { table, result });
        }).filter(Boolean);
      };
      let list = [];
      try {
        const raw = await fetchUpstream(BACCARAT_API_URL, '', 10000);
        list = parseBcrRows(raw);
      } catch (e) {}
      if (!list.length && BACCARAT_FALLBACK_URL) {
        const rawFb = await fetchUpstream(BACCARAT_FALLBACK_URL, '', 22000);
        list = parseBcrRows(rawFb);
      }
      if (!list.length) throw new Error('empty-baccarat');
      baccaratCache.tables = list.map(analyzeBaccaratTable);
      baccaratCache.latencyMs = Math.max(1, Date.now() - t0);
      baccaratCache.lastOk = Date.now();
      baccaratCache.error = null;
    } catch (e) {
      baccaratCache.latencyMs = Math.max(1, Date.now() - t0);
      baccaratCache.error = String(e && e.message || e);
    } finally {
      baccaratCache.inflight = null;
    }
    return baccaratCache;
  })();
  return baccaratCache.inflight;
}

/* ---------------- Xổ Số 3 Miền analyzer ---------------- */
const xosoCache = { data: null, lastOk: 0, latencyMs: null, error: null, inflight: null };
async function refreshXoSo(force) {
  if (xosoCache.inflight) return xosoCache.inflight;
  if (!force && xosoCache.lastOk && Date.now() - xosoCache.lastOk < 25000) return xosoCache;
  xosoCache.inflight = (async () => {
    const t0 = Date.now();
    try {
      const [liveData, histMb, histMn, histMt] = await Promise.all([
        fetchUpstream(XOSO_API_URL, '', 18000),
        fetchUpstream(XOSO_HISTORY_URL + '?mien=mb&days=7', '', 15000).catch(() => null),
        fetchUpstream(XOSO_HISTORY_URL + '?mien=mn&days=7', '', 15000).catch(() => null),
        fetchUpstream(XOSO_HISTORY_URL + '?mien=mt&days=7', '', 15000).catch(() => null)
      ]);
      xosoCache.data = Engine.analyzeXoSo(liveData, { mb: histMb, mn: histMn, mt: histMt });
      xosoCache.latencyMs = Math.max(1, Date.now() - t0);
      xosoCache.lastOk = Date.now();
      xosoCache.error = null;
    } catch (e) {
      xosoCache.latencyMs = Math.max(1, Date.now() - t0);
      xosoCache.error = String(e && e.message || e);
    } finally {
      xosoCache.inflight = null;
    }
    return xosoCache;
  })();
  return xosoCache.inflight;
}

/* ---------------- prediction payload for UI ---------------- */
function computeTop3Sums(sessions, pick) {
  const isTai = pick === 'T';
  const candidates = isTai ? [11, 12, 13, 14, 15, 16, 17] : [4, 5, 6, 7, 8, 9, 10];
  // Base 3-dice combinatorial probabilities (out of 216)
  const ways = { 3:1, 4:3, 5:6, 6:10, 7:15, 8:21, 9:25, 10:27, 11:27, 12:25, 13:21, 14:15, 15:10, 16:6, 17:3, 18:1 };
  const freq = Object.create(null);
  const rec = (sessions || []).slice(-40);
  rec.forEach((s, idx) => {
    const sum = Number(s && s.sum);
    if (sum >= 4 && sum <= 17) freq[sum] = (freq[sum] || 0) + (0.6 + idx / Math.max(1, rec.length));
  });
  return candidates
    .map((n) => ({ n, score: (ways[n] || 1) * 1.2 + (freq[n] || 0) * 6.5 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.n);
}

function statePayload(game, mode) {
  const st = loadStore(game, mode);
  const storedLast = st.preds.length ? st.preds[st.preds.length - 1] : null;
  const latestSid = st.sessions.length ? st.sessions[st.sessions.length - 1].sid : 0;
  const last = storedLast && Number(storedLast.sid) > Number(latestSid) ? storedLast : null;
  const meta = feedMeta.get(keyOf(game, mode)) || {};
  // Only return sessions that were actually predicted live (never backfilled raw history)
  const livePreds = st.preds.filter((p) => p && !p.backfilled && (p.pick === 'T' || p.pick === 'X')).slice(-12);
  const recentPredicted = livePreds.map((p) => ({
    session: p.sid,
    pick: p.pick,
    side: p.pick,
    actual: p.actual || null,
    hit: p.hit === true ? true : (p.hit === false ? false : null),
    pct: p.pct || null
  }));
  const stats = summarise(st, 200);
  return {
    ok: true, engine: ENGINE_VER, game, mode, serverTime: Date.now(),
    stats,
    recentPredicted,
    recentSessions: recentPredicted.map((row) => ({
      session: row.session, side: row.pick, result: row.pick === 'T' ? 'TAI' : 'XIU',
      judge: row.hit === true ? 'DUNG' : (row.hit === false ? 'SAI' : 'CHUA_CO_KQ')
    })),
    recent: recentPredicted.map((row) => ({
      sid: row.session, side: row.pick, hit: row.hit
    })),
    pred: last ? {
      session: last.sid, pick: last.pick, result: last.pick === 'T' ? 'TAI' : 'XIU',
      pct: last.pct, conf: last.conf, skip: false, guard: last.guard,
      cau: last.cau, level: last.level, agree: last.agree, need: last.need,
      topSums: game.startsWith('sicbo_') ? computeTop3Sums(st.sessions, last.pick) : [],
      updatedAt: last.updatedAt || 0
    } : null,
    feed: {
      lastOk: meta.lastOk || 0,
      age: meta.lastOk ? Math.round((Date.now() - meta.lastOk) / 1000) : -1,
      latencyMs: meta.latencyMs || null,
      error: meta.error || null,
      sessionsReady: st.sessions.length >= 1,
      sourceStatus: meta.lastOk ? (Date.now() - meta.lastOk <= Math.max(POLL_MS * 4, 90000) ? 'live' : 'stale') : 'offline'
    }
  };
}

function historyPayload(game, mode, size) {
  const st = loadStore(game, mode);
  const sessions = new Map(st.sessions.map((row) => [String(row.sid), row]));
  // Admin history is the ledger of forecasts actually issued, not every raw result.
  return st.preds.filter((p) => p && p.pick === 'T' || p && p.pick === 'X')
    .slice(-size).map((p) => {
      const row = sessions.get(String(p.sid));
      const actual = row ? (row.side === 'T' ? 'TAI' : 'XIU') : null;
      const hit = p.hit === true ? 'DUNG' : p.hit === false ? 'SAI' : (p.skip ? 'NGHI' : 'CHUA_CO_KQ');
      return {
        session: p.sid, dice: row ? (row.dice || []) : [], sum: row ? row.sum : null,
        result: actual, predicted: p.pick === 'T' ? 'TAI' : 'XIU',
        confidence: p.pct == null ? null : p.pct, skip: !!p.skip,
        judge: hit, issuedAt: p.at || p.updatedAt || 0
      };
    });
}

/* ---------------- static (memory + gzip) ---------------- */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2', '.md': 'text/markdown; charset=utf-8', '.mp3': 'audio/mpeg', '.wav': 'audio/wav'
};
const TEXT_EXT = /\.(html|js|css|json|webmanifest|svg|txt|md)$/i;
const staticCache = new Map();
const STATIC_ALLOWLIST = new Set([
  'trang-chu.html','quan-tri.html','giao-dien-chinh.css','giao-dien-chinh.js','quan-tri.js','cau-hinh.js','ban-quyen.js','khung-hinh-noi.js',
  'manifest.webmanifest','bieu-tuong-thuong-hieu.webp','anh-dai-dien-mac-dinh.webp','bieu-tuong-192.png','bieu-tuong-512.png','bieu-tuong-iphone.png',
  'bieu-tuong-sunwin.webp','bieu-tuong-lc79.webp','bieu-tuong-max789.webp','bieu-tuong-betvip.webp','bieu-tuong-b52.webp','bieu-tuong-789club.webp','bieu-tuong-hitclub.webp','bieu-tuong-tik88.webp','bieu-tuong-68gb.webp','bieu-tuong-e368.webp','bieu-tuong-baccarat.webp','bieu-tuong-xoso.webp','bieu-tuong-sicbo-789club.webp','bieu-tuong-sicbo-hitclub.webp','bieu-tuong-sicbo-sunwin.webp','bieu-tuong-sicbo-b52.webp','anh-gioi-thieu-sanh.webp','anh-nen-sanh.webp','nhan-vien-chia-bai.webp','nhac-nen.mp3','sfx-popup_close.wav'
]);

function loadStatic(rel) {
  const file = path.join(PUBLIC, rel);
  const st = fs.statSync(file);
  const buf = fs.readFileSync(file);
  const ext = path.extname(file).toLowerCase();
  const out = { buf, type: MIME[ext] || 'application/octet-stream', mtime: st.mtimeMs, gz: null };
  if (TEXT_EXT.test(ext) && buf.length > 1024) out.gz = zlib.gzipSync(buf, { level: 6 });
  staticCache.set(rel, out);
  return out;
}

function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { 'Allow': 'GET, HEAD' }); return res.end(); }
  let rel = decodeURIComponent(pathname.split('?')[0]);
  if (rel === '/' || rel === '' || rel === '/index.html') rel = '/trang-chu.html';
  if (rel === '/admin.html' || rel === '/admin') rel = '/quan-tri.html';
  rel = path.normalize(rel).replace(/^([/\\])+/, '');
  if (rel.indexOf('..') >= 0) { res.writeHead(403); return res.end('forbidden'); }
  const isFont = /^[A-Za-z0-9_-]+\.woff2$/.test(rel);
  if (!STATIC_ALLOWLIST.has(rel) && !isFont) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('404'); }
  const file = path.join(PUBLIC, rel);
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end('forbidden'); }

  let item = staticCache.get(rel);
  try {
    const mtime = fs.statSync(file).mtimeMs;
    if (!item || item.mtime !== mtime) item = loadStatic(rel);
  } catch (e) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('404');
  }
  const canGz = item.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  const headers = {
    'Content-Type': item.type,
    'Cache-Control': /\.html$/i.test(rel) ? 'no-cache' : 'public, max-age=300',
    'Vary': 'Accept-Encoding',
    'Content-Length': canGz ? item.gz.length : item.buf.length
  };
  if (canGz) headers['Content-Encoding'] = 'gzip';
  res.writeHead(200, headers);
  res.end(canGz ? item.gz : item.buf);
}

/* ---------------- game link overrides ---------------- */
function gamesFile() { return path.join(DATA, 'games.json'); }
function readGameOverrides() {
  try { return JSON.parse(fs.readFileSync(gamesFile(), 'utf8')) || {}; } catch (e) { return {}; }
}
function writeGameOverrides(o) {
  try { fs.writeFileSync(gamesFile(), JSON.stringify(o)); return true; } catch (e) { return false; }
}
function publicGames(includeHidden) {
  const ov = readGameOverrides();
  return Object.keys(GAMES)
    .filter((id) => includeHidden || !(ov[id] && ov[id].hidden))
    .map((id) => {
      const g = GAMES[id];
      const o = ov[id] || {};
      return {
        id, name: g.name, category: g.category || 'taixiu',
        play: o.play !== undefined ? o.play : (g.play || ''),
        badge: ['hot', 'new'].includes(o.badge) ? o.badge : '',
        maintenance: !!o.maintenance,
        hidden: !!o.hidden,
        hasFeed: !!Object.keys(g.feeds || {}).length,
        modes: Object.keys(g.feeds || {})
      };
    });
}

/* ---------------- background worker ---------------- */
function tick() {
  const ov = readGameOverrides();
  Object.keys(GAMES).forEach((g) => {
    if (ov[g] && ov[g].hidden) return;
    Object.keys(GAMES[g].feeds || {}).forEach((m) => {
      refreshFeed(g, m, false).catch(() => null);
    });
  });
}


/* ---------------- LC79 auto-bet bridge (server-side only) ----------------
 * Port có chọn lọc từ htung_autocuoc_lc79_v18_selective_algorithm.py:
 * login -> Socket.IO /txmd5 -> warm-up 5 phiên -> confidence/consensus gates
 * -> one request per session -> wait for bet-result -> settle only real P/L.
 * Token chỉ giữ trong RAM, không ghi password/token vào disk hoặc log.
 */
const autoBetSessions = new Map();
const AUTO_BET_DEFAULTS = Object.freeze({ stake: 10000, takeProfit: 100000, stopLoss: 100000, maxStake: 100000, minConfidence: 55, minAgreement: 50, strategy: 'auto_pro', betDirection: 'ai', maxLossStreak: 0, warmupRequired: 0, tableMode: 'md5' });
function autoBetId(req) {
  const us = getUserSession(req);
  if (us) return sha256('user:' + us.user.username).slice(0, 48);
  const key = String(req.headers['x-tt-key'] || '').trim().toUpperCase();
  const device = String(req.headers['x-tt-device'] || '').trim().toUpperCase();
  return sha256(key + ':' + device).slice(0, 48);
}

// AES-256-GCM persistence: only the short-lived access token is encrypted; passwords are never stored.
const AUTO_STORE_SECRET = String(process.env.AUTO_BET_STORE_SECRET || KEY_SECRET || '');
const AUTO_STORE_DIR = path.join(DATA, 'autobet');
function autoStoreKey() { return crypto.createHash('sha256').update(AUTO_STORE_SECRET).digest(); }
function autoStorePath(id) { return path.join(AUTO_STORE_DIR, id + '.json'); }
function encryptAutoToken(token) {
  if (AUTO_STORE_SECRET.length < 32) return null;
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', autoStoreKey(), iv);
  const data = Buffer.concat([c.update(String(token), 'utf8'), c.final()]);
  return { iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') };
}
function decryptAutoToken(box) {
  if (AUTO_STORE_SECRET.length < 32 || !box) return null;
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', autoStoreKey(), Buffer.from(box.iv, 'base64'));
    d.setAuthTag(Buffer.from(box.tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(box.data, 'base64')), d.final()]).toString('utf8');
  } catch (_) { return null; }
}
function persistAutoSession(s, token) {
  if (!s || AUTO_STORE_SECRET.length < 32) return false;
  try {
    fs.mkdirSync(AUTO_STORE_DIR, { recursive: true });
    let old = {};
    try { old = JSON.parse(fs.readFileSync(autoStorePath(s.id), 'utf8')); } catch (_) {}
    const doc = { token: token ? encryptAutoToken(token) : old.token, nickname: s.nickname,
      settings: s.settings, profit: s.profit, balance: s.balance, log: (s.log || []).slice(0, 24), savedAt: Date.now() };
    const tmp = autoStorePath(s.id) + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(doc), { mode: 0o600 }); fs.renameSync(tmp, autoStorePath(s.id));
    return true;
  } catch (_) { return false; }
}
function restoreAutoSession(s) {
  if (!s || s.restoreTried) return;
  s.restoreTried = true;
  if (AUTO_STORE_SECRET.length < 32) { autoLog(s, 'Muốn giữ đăng nhập qua lần khởi động Render: đặt AUTO_BET_STORE_SECRET (32+ ký tự) và dùng Persistent Disk.', 'warn'); return; }
  try {
    const file = autoStorePath(s.id); if (!fs.existsSync(file)) return;
    const doc = JSON.parse(fs.readFileSync(file, 'utf8')), token = decryptAutoToken(doc.token);
    if (!token) { autoLog(s, 'Phiên đăng nhập đã lưu hết hạn hoặc không giải mã được; cần đăng nhập lại.', 'warn'); return; }
    s.nickname = String(doc.nickname || ''); s.settings = validAutoSettings(doc.settings) || Object.assign({}, AUTO_BET_DEFAULTS);
    s.profit = Number(doc.profit || 0); s.balance = Number(doc.balance || 0);
    s.log = Array.isArray(doc.log) ? doc.log.slice(0, 24) : [];
    s.loggedIn = true; s.autoEnabled = false; s.status = 'restoring';
    connectAutoBetSocket(s, token);
    autoLog(s, 'Đã khôi phục phiên LC79 đã mã hóa. Auto cược vẫn TẮT an toàn sau restart.', 'success');
  } catch (_) { autoLog(s, 'Không thể khôi phục phiên LC79 đã lưu.', 'error'); }
}
function deleteAutoSessionStore(s) { try { if (s) fs.rmSync(autoStorePath(s.id), { force: true }); } catch (_) {} }
function getAutoBetSession(req, create) {
  const id = autoBetId(req);
  let s = autoBetSessions.get(id);
  if (!s && create) {
    s = {
      id, socket: null, nickname: '', balance: 0, loggedIn: false, connected: false,
      autoEnabled: false, warmupCount: 0, warmupSessions: new Set(), expectedSession: null,
      settings: Object.assign({}, AUTO_BET_DEFAULTS), profit: 0, lastRoundProfit: null, lossStreak: 0, totalBets: 0, winBets: 0, loseBets: 0,
      pendingBet: null, lastConfirmedBet: null, sentSessions: new Set(), processingSessions: new Set(), settledSessions: new Set(),
      tgNotify: { enabled: false, token: '', chatId: '' },
      log: [], createdAt: Date.now(), touchedAt: Date.now(), status: 'disconnected'
    };
    autoBetSessions.set(id, s);
    restoreAutoSession(s);
  }
  if (s) s.touchedAt = Date.now();
  return s;
}
function escHtmlTg(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function autoLog(s, message, level) {
  const msg = String(message || '').slice(0, 220);
  const lvl = level || 'info';
  s.log.unshift({ at: Date.now(), message: msg, level: lvl });
  s.log = s.log.slice(0, 40);
  if (s.tgNotify && s.tgNotify.enabled && s.tgNotify.token && s.tgNotify.chatId) {
    const isWin = /THẮNG/i.test(msg);
    const isLose = /THUA/i.test(msg);
    const isRetry = /Thử gửi lại/i.test(msg);
    const isBet = /GỬI LỆNH|XÁC NHẬN CƯỢC/i.test(msg);
    const header = isWin ? '🏆 <b>TUNG METSI • THẮNG CƯỢC</b>'
      : isLose ? '🔻 <b>TUNG METSI • THUA CƯỢC</b>'
      : isRetry ? '🔄 <b>TUNG METSI • THỬ LẠI LỆNH</b>'
      : isBet ? '🎯 <b>TUNG METSI • VÀO LỆNH</b>'
      : '⚡ <b>TUNG METSI • AUTO LC79</b>';
    const ic = isWin ? '🟢' : isLose ? '🔴' : isRetry ? '🔄' : isBet ? '🎯' : (lvl === 'success' ? '✅' : lvl === 'warn' ? '⚠️' : lvl === 'error' ? '❌' : '⚡');
    const bal = Number(s.balance || 0).toLocaleString('vi-VN');
    const profNum = Number(s.profit || 0);
    const prof = (profNum >= 0 ? '+' : '') + profNum.toLocaleString('vi-VN');
    const wb = Number(s.winBets || 0), lb = Number(s.loseBets || 0), tot = wb + lb;
    const rate = tot ? Math.round(wb * 100 / tot) : 0;
    const tm = (s.settings && s.settings.tableMode) || 'md5';
    const tmLabel = tm === 'both' ? 'MD5 + BÀN HŨ' : (tm === 'tx' ? 'BÀN HŨ' : 'BÀN MD5');
    const nowStr = new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
    const txt = [
      header + ' <code>[' + escHtmlTg(tmLabel) + ']</code>',
      '──────────────────────',
      ic + ' ' + escHtmlTg(msg),
      '💰 <b>Số dư:</b> <code>' + bal + 'đ</code>',
      '📈 <b>Lãi/Lỗ:</b> <b>' + prof + 'đ</b>',
      '🎯 <b>Thành tích:</b> <b>' + wb + ' thắng / ' + lb + ' thua</b> (' + rate + '%)',
      '🕒 <i>' + escHtmlTg(nowStr) + '</i>'
    ].join('\n');
    tgApi(s.tgNotify.token, 'sendMessage', {
      chat_id: s.tgNotify.chatId, text: txt, parse_mode: 'HTML', disable_web_page_preview: true
    }).catch(() => {});
  }
}
function autoPublicState(s) {
  if (!s) return { ok: true, configured: false, loggedIn: false, connected: false, autoEnabled: false, settings: Object.assign({}, AUTO_BET_DEFAULTS), log: [] };
  return {
    ok: true, configured: true, loggedIn: !!s.loggedIn, connected: !!(s.connected || (s.tables && (s.tables.md5.connected || s.tables.tx.connected))),
    tablesStatus: { md5: !!(s.tables && s.tables.md5 && s.tables.md5.connected), tx: !!(s.tables && s.tables.tx && s.tables.tx.connected) },
    autoEnabled: !!s.autoEnabled, status: s.status, nickname: s.nickname || '', balance: Number(s.balance || 0),
    profit: Number(s.profit || 0), lastRoundProfit: s.lastRoundProfit,
    warmupCount: Math.min(0, Number(s.warmupCount || 0)), warmupRequired: 0,
    lossStreak: Number(s.lossStreak || 0), winStreak: Number(s.winStreak || 0), nextStake: computeAutoStake(s).amount, totalBets: Number(s.totalBets || 0), winBets: Number(s.winBets || 0), loseBets: Number(s.loseBets || 0),
    pending: !!s.pendingBet, pendingSession: s.pendingBet && s.pendingBet.session || null,
    settings: Object.assign({}, s.settings), log: (s.log || []).slice(0, 24),
    tgNotify: {
      enabled: !!(s.tgNotify && s.tgNotify.enabled),
      chatId: (s.tgNotify && s.tgNotify.chatId) || '',
      hasToken: !!(s.tgNotify && s.tgNotify.token)
    },
    lastEventAt: s.lastEventAt || 0
  };
}
function autoSid(data) {
  if (!data || typeof data !== 'object') return null;
  for (const k of ['id', 'sessionId', 'session_id', 'sid', 'phien', 'phiên']) {
    if (data[k] !== undefined && data[k] !== null && String(data[k]).trim() !== '') return String(data[k]);
  }
  return null;
}
function sameSid(a, b) { return a !== null && b !== null && String(a) === String(b); }
function autoEventBalance(data) {
  if (!data || typeof data !== 'object') return null;
  for (const k of ['postBalance', 'balance', 'money', 'currentBalance', 'wallet']) {
    if (data[k] === undefined || data[k] === null) continue;
    const n = Number(data[k]);
    if (Number.isFinite(n) && n >= 0) return Math.round(n);
  }
  return null;
}
function autoBetSucceeded(data) {
  if (!data || typeof data !== 'object') return null;
  if (typeof data.success === 'boolean') return data.success;
  const status = String(data.status || '').toLowerCase();
  if (['success', 'ok', 'accepted', 'placed'].includes(status)) return true;
  if (['error', 'failed', 'rejected', 'fail'].includes(status)) return false;
  if ([0, 200, '0', '200'].includes(data.code)) return true;
  if (data.postBalance !== undefined) return true;
  return null;
}
function autoSettle(s, sessId, actual, data) {
  const bet = s.lastConfirmedBet;
  if (!bet || !sameSid(bet.session, sessId) || s.settledSessions.has(String(sessId))) return null;
  const d = data && typeof data === 'object' ? data : {};
  const before = Number(bet.balanceBefore || 0), amount = Number(bet.amount || 0);
  let delta = null;
  for (const k of ['profit', 'netProfit', 'winLoss', 'win_loss', 'netWin']) {
    if (d[k] !== undefined && Number.isFinite(Number(d[k]))) { delta = Math.round(Number(d[k])); break; }
  }
  const after = autoEventBalance(d);
  if (delta === null && after !== null && before > 0) delta = after - before;
  if (delta === null) {
    for (const k of ['payout', 'returnAmount', 'return_amount', 'paid', 'winAmount']) {
      if (d[k] !== undefined && Number.isFinite(Number(d[k]))) { delta = Math.round(Number(d[k]) - amount); break; }
    }
  }
  if (delta === null && (actual === 'TAI' || actual === 'XIU')) {
    const payout198 = actual === bet.prediction ? Math.round(amount * 1.98) : 0;
    delta = actual === bet.prediction ? (payout198 - amount) : -amount;
  }
  if (after !== null) s.balance = after;
  else if (delta !== null && before > 0) s.balance = Math.max(0, before + delta);
  if (delta === null) {
    s.lastConfirmedBet = null;
    return null;
  }
  s.profit = Math.round(Number(s.profit || 0) + delta);
  s.totalBets = Number(s.totalBets || 0) + 1;
  if (delta > 0) { s.winBets = Number(s.winBets || 0) + 1; s.lossStreak = 0; s.winStreak = Number(s.winStreak || 0) + 1; }
  else if (delta < 0) { s.loseBets = Number(s.loseBets || 0) + 1; s.lossStreak = Number(s.lossStreak || 0) + 1; s.winStreak = 0; }
  s.lastRoundProfit = delta;
  if (after === null && before > 0) s.balance = Math.max(0, before + delta);
  s.settledSessions.add(String(sessId));
  persistAutoSession(s);
  autoLog(s, 'Phiên #' + sessId + ': ' + (delta >= 0 ? 'lãi +' : 'lỗ ') + Math.abs(delta).toLocaleString('vi-VN') + 'đ · số liệu settlement.', delta >= 0 ? 'success' : 'warn');
  s.lastConfirmedBet = null;
  if ((s.settings.maxLossStreak > 0 && s.lossStreak >= s.settings.maxLossStreak) || (s.settings.takeProfit > 0 && s.profit >= s.settings.takeProfit) || (s.settings.stopLoss > 0 && s.profit <= -s.settings.stopLoss)) {
    s.autoEnabled = false;
    s.status = 'limit-reached';
    autoLog(s, s.profit >= s.settings.takeProfit ? 'Đã chạm mức chốt lãi. Auto tự dừng.' : 'Đã chạm mức dừng lỗ. Auto tự dừng.', 'warn');
  }
  return delta;
}
async function lc79Login(username, password) {
  const md5Password = crypto.createHash('md5').update(String(password)).digest('hex');
  const loginUrl = new URL('https://apifo88daigia.tele68.com/api');
  loginUrl.search = new URLSearchParams({ c: '3', un: String(username), pw: md5Password, cp: 'R', cl: 'R', pf: 'web', at: '' }).toString();
  const headers = { 'Accept': 'application/json', 'User-Agent': 'Mozilla/5.0', 'Origin': 'https://lc79b.bet' };
  const r1 = await fetch(loginUrl, { headers, signal: AbortSignal.timeout(12000) });
  if (!r1.ok) throw new Error('login-upstream-' + r1.status);
  const a = await r1.json();
  if (!a || !a.success || !a.sessionKey || !a.accessToken) throw new Error('account-rejected');
  const padded = String(a.sessionKey) + '='.repeat((4 - String(a.sessionKey).length % 4) % 4);
  let nickname = '';
  try { nickname = String(JSON.parse(Buffer.from(padded, 'base64').toString('utf8')).nickname || ''); } catch (e) {}
  if (!nickname) throw new Error('account-session-invalid');
  const r2 = await fetch('https://wlb.tele68.com/v1/lobby/auth/login?cp=R&cl=R&pf=web&at=', {
    method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, headers),
    body: JSON.stringify({ nickName: nickname, accessToken: a.accessToken }), signal: AbortSignal.timeout(12000)
  });
  if (!r2.ok) throw new Error('lobby-login-' + r2.status);
  const b = await r2.json();
  if (!b || !b.token) throw new Error('lobby-session-invalid');
  return { token: String(b.token), nickname, accessToken: String(a.accessToken), balance: Number(b.remoteLoginResp && b.remoteLoginResp.money || 0) };
}
async function refreshAutoBetBalance(s, reason) {
  if (!s || !s.loggedIn) return null;
  if (s._balRefreshing) return null;
  s._balRefreshing = true;
  try {
    let liveBal = null;
    if (s.lc79Jwt && s.lc79AccessToken) {
      try {
        const accUrl = 'https://athirdparty.tele68.com/v1/via/account?cp=R&cl=R&pf=web&at=' + encodeURIComponent(s.lc79AccessToken);
        const rAcc = await fetch(accUrl, {
          headers: { 'Accept': 'application/json', 'User-Agent': 'Mozilla/5.0', 'Authorization': 'Bearer ' + s.lc79Jwt },
          signal: AbortSignal.timeout(5500)
        });
        if (rAcc.ok) {
          const aj = await rAcc.json();
          if (aj && aj.balance !== undefined && Number.isFinite(Number(aj.balance))) {
            liveBal = Math.round(Number(aj.balance));
          }
        }
      } catch (e) {}
    }
    if (liveBal === null && s.lc79AccessToken && s.nickname) {
      const headers = { 'Accept': 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0', 'Origin': 'https://lc79b.bet' };
      const r = await fetch('https://wlb.tele68.com/v1/lobby/auth/login?cp=R&cl=R&pf=web&at=', {
        method: 'POST', headers,
        body: JSON.stringify({ nickName: s.nickname, accessToken: s.lc79AccessToken }),
        signal: AbortSignal.timeout(7000)
      });
      if (r.ok) {
        const b = await r.json();
        if (b && b.token) s.lc79Jwt = String(b.token);
        const money = b && b.remoteLoginResp && b.remoteLoginResp.money;
        if (money !== undefined && money !== null && Number.isFinite(Number(money))) {
          liveBal = Math.round(Number(money));
        }
      }
    }
    if (liveBal !== null) {
      s.balance = liveBal;
      s.lastBalanceSyncAt = Date.now();
      persistAutoSession(s);
      if (reason === 'bet') {
        autoLog(s, 'Reload số dư sau khi đặt cược: ' + liveBal.toLocaleString('vi-VN') + 'đ', 'info');
      } else if (reason === 'session') {
        autoLog(s, 'Reload số dư sau khi kết thúc phiên: ' + liveBal.toLocaleString('vi-VN') + 'đ', 'info');
      }
      return liveBal;
    }
  } catch (e) {}
  finally { s._balRefreshing = false; }
  return null;
}

function ensureAutoTables(s) {
  if (!s.tables) {
    s.tables = {
      md5: { socket: null, connected: false, expectedSession: null, pendingBet: null, lastConfirmedBet: null, sentSessions: new Set(), processingSessions: new Set(), settledSessions: new Set() },
      tx: { socket: null, connected: false, expectedSession: null, pendingBet: null, lastConfirmedBet: null, sentSessions: new Set(), processingSessions: new Set(), settledSessions: new Set() }
    };
  }
  return s.tables;
}

function autoSettleTable(s, t, mode, sid, actual, eventData) {
  const bet = t.lastConfirmedBet;
  if (!bet) return null;
  const sessId = sid || bet.session;
  if (!sameSid(sessId, bet.session)) return null;
  if (t.settledSessions.has(String(sessId))) return null;
  const tag = mode === 'tx' ? '[BÀN HŨ]' : '[BÀN MD5]';
  const amount = Number(bet.amount || 0);
  const before = Number(bet.balanceBefore || 0);
  const after = autoEventBalance(eventData);
  let delta = null;
  if (after !== null && before > 0) delta = after - before;
  else if (eventData && typeof eventData === 'object') {
    for (const k of ['payout', 'returnAmount', 'return_amount', 'paid', 'winAmount']) {
      if (eventData[k] !== undefined && Number.isFinite(Number(eventData[k]))) { delta = Math.round(Number(eventData[k]) - amount); break; }
    }
  }
  if (delta === null && (actual === 'TAI' || actual === 'XIU')) {
    delta = actual === bet.prediction ? Math.round(amount * 0.98) : -amount;
  }
  if (after !== null) s.balance = after;
  else if (delta !== null && before > 0) s.balance = Math.max(0, before + delta);
  if (delta === null) { t.lastConfirmedBet = null; return null; }
  s.profit = Math.round(Number(s.profit || 0) + delta);
  s.totalBets = Number(s.totalBets || 0) + 1;
  if (delta > 0) { s.winBets = Number(s.winBets || 0) + 1; s.lossStreak = 0; }
  else if (delta < 0) { s.loseBets = Number(s.loseBets || 0) + 1; s.lossStreak = Number(s.lossStreak || 0) + 1; }
  s.lastRoundProfit = delta;
  t.settledSessions.add(String(sessId));
  persistAutoSession(s);
  autoLog(s, tag + ' Phiên #' + sessId + ' · ' + (delta >= 0 ? ('THẮNG +' + delta.toLocaleString('vi-VN') + 'đ (x1,98)') : ('THUA -' + Math.abs(delta).toLocaleString('vi-VN') + 'đ')) + ' · Số dư: ' + Number(s.balance || 0).toLocaleString('vi-VN') + 'đ.', delta >= 0 ? 'success' : 'warn');
  t.lastConfirmedBet = null;
  if ((s.settings.maxLossStreak > 0 && s.lossStreak >= s.settings.maxLossStreak) || (s.settings.takeProfit > 0 && s.profit >= s.settings.takeProfit) || (s.settings.stopLoss > 0 && s.profit <= -s.settings.stopLoss)) {
    s.autoEnabled = false;
    s.status = 'limit-reached';
    autoLog(s, s.profit >= s.settings.takeProfit ? 'Đã chạm mức chốt lãi. Auto tự dừng.' : 'Đã chạm mức dừng lỗ. Auto tự dừng.', 'warn');
  }
  return delta;
}

function computeAutoStake(s) {
  const base = Math.max(1000, Math.round(Number((s.settings && s.settings.stake) || 10000) / 1000) * 1000);
  const maxSt = Math.max(base, Number((s.settings && s.settings.maxStake) || 1000000));
  const bal = Math.max(0, Number(s.balance || 0));
  const strat = (s.settings && s.settings.strategy) || 'auto_pro';
  const ls = Number(s.lossStreak || 0);
  const ws = Number(s.winStreak || 0);
  let mult = 1;
  let note = '';

  if (strat === 'auto_pro') {
    if (ws >= 1) {
      mult = ws === 1 ? 1.2 : (ws === 2 ? 1.5 : (ws === 3 ? 1.8 : 2.0));
      note = 'Vốn AI x' + mult + ' (Thắng ' + ws + ' tay)';
    } else if (ls >= 1) {
      mult = ls === 1 ? 0.75 : (ls === 2 ? 0.50 : 0.35);
      note = 'Vốn AI x' + mult + ' (Giảm thủ thua ' + ls + ' tay)';
    } else {
      note = 'Vốn AI x1.0';
    }
    let raw = Math.max(1000, Math.round((base * mult) / 1000) * 1000);
    if (bal > 0) {
      const capBal = Math.max(1000, Math.floor((bal * 0.20) / 1000) * 1000);
      raw = Math.min(raw, capBal);
    }
    return { amount: Math.min(raw, maxSt), mult, note };
  }

  if (ls > 0) {
    if (strat === 'martingale_1_5') mult = Math.pow(1.5, ls);
    else if (strat === 'martingale_2') mult = Math.pow(2, ls);
    else if (strat === 'fibonacci') {
      let a = 1, b = 1;
      for (let fi = 1; fi < ls; fi++) { const c = a + b; a = b; b = c; }
      mult = b;
    }
  }
  const rawStake = Math.max(1000, Math.round((base * mult) / 1000) * 1000);
  return { amount: Math.min(rawStake, maxSt), mult, note: strat === 'flat' ? '' : ('x' + mult) };
}

async function attemptAutoBetForTable(s, mode, eventData) {
  const tables = ensureAutoTables(s);
  const t = tables[mode];
  const tm = (s.settings && s.settings.tableMode) || 'md5';
  if (tm !== 'both' && tm !== mode) return;
  if (!s || !s.autoEnabled || !t || !t.socket || !t.socket.connected) return;
  const sid = autoSid(eventData) || t.expectedSession;
  if (sid === null) return;
  const sidKey = String(sid);
  if (t.pendingBet && Date.now() - Number(t.pendingBet.sentAt || 0) > 45000) {
    t.pendingBet = null;
  }
  if (t.sentSessions.has(sidKey) || t.pendingBet || t.processingSessions.has(sidKey)) return;

  t.processingSessions.add(sidKey);
  const tag = mode === 'tx' ? '[BÀN HŨ]' : '[BÀN MD5]';
  try {
    if (!s.autoEnabled || !t.socket || !t.socket.connected || t.pendingBet || t.sentSessions.has(sidKey)) return;
    if ((s.settings.maxLossStreak > 0 && s.lossStreak >= s.settings.maxLossStreak) || (s.settings.takeProfit > 0 && s.profit >= s.settings.takeProfit) || (s.settings.stopLoss > 0 && s.profit <= -s.settings.stopLoss)) {
      s.autoEnabled = false; s.status = 'limit-reached'; autoLog(s, 'Đạt giới hạn lãi/lỗ. Auto đã dừng.', 'warn'); return;
    }

    try { await refreshFeed('lc79', mode, true); } catch (e) {}
    const st = loadStore('lc79', mode);
    const pred = Engine.analyzeAutoBet(st.sessions || [], { game: 'lc79', mode, missStreak: s.lossStreak || 0 });
    if (!pred || !pred.pick) return;
    if (pred.skip) {
      t.sentSessions.add(sidKey);
      autoLog(s, tag + ' Phiên #' + sid + ': vừa xuất hiện bão đồng chất -> tạm nghỉ 1 phiên an toàn.', 'warn');
      return;
    }

    await refreshAutoBetBalance(s, null);
    const stakeInfo = computeAutoStake(s);
    const amount = stakeInfo.amount;
    const capNote = stakeInfo.note ? (' · ' + stakeInfo.note) : '';
    if (amount < 1000 || Number(s.balance || 0) < amount) {
      t.sentSessions.add(sidKey);
      autoLog(s, tag + ' Phiên #' + sid + ': không đủ số dư cho mức cược đã cài.', 'warn');
      return;
    }
    let prediction = pred.pick === 'T' ? 'TAI' : 'XIU';
    if (s.settings.betDirection === 'invert') prediction = prediction === 'TAI' ? 'XIU' : 'TAI';
    else if (s.settings.betDirection === 'tai_only') prediction = 'TAI';
    else if (s.settings.betDirection === 'xiu_only') prediction = 'XIU';

    t.sentSessions.add(sidKey);
    t.pendingBet = { session: sidKey, prediction, amount, balanceBefore: Number(s.balance || 0), sentAt: Date.now(), attempt: 1, maxAttempts: 3 };
    const dispatchBetAttempt = (attemptNo) => {
      if (!s.autoEnabled || !t.socket || !t.socket.connected) return;
      if (!t.pendingBet || !sameSid(t.pendingBet.session, sidKey)) return;
      t.pendingBet.attempt = attemptNo;
      if (t.retryTimer) { clearTimeout(t.retryTimer); t.retryTimer = null; }
      try {
        t.socket.emit('bet', { type: prediction, amount });
        s.status = 'awaiting-confirmation';
        if (attemptNo === 1) {
          autoLog(s, tag + ' Phiên #' + sid + ' · GỬI LỆNH ' + prediction + ' · ' + amount.toLocaleString('vi-VN') + 'đ (' + (pred.cau || 'AI') + capNote + ').', 'info');
        } else {
          autoLog(s, tag + ' Thử gửi lại lệnh lần ' + attemptNo + '/3 (' + prediction + ' · #' + sid + ').', 'warn');
        }
      } catch (e) {
        autoLog(s, tag + ' Lỗi gửi lệnh lần ' + attemptNo + '/3 phiên #' + sid + '.', 'error');
      }
      if (attemptNo < 3) {
        t.retryTimer = setTimeout(() => {
          if (t.pendingBet && sameSid(t.pendingBet.session, sidKey) && s.autoEnabled) {
            dispatchBetAttempt(attemptNo + 1);
          }
        }, 2200);
      } else {
        t.retryTimer = setTimeout(() => {
          if (t.pendingBet && sameSid(t.pendingBet.session, sidKey)) {
            t.pendingBet = null;
            s.status = s.autoEnabled ? 'running' : 'connected';
            autoLog(s, tag + ' Đã thử đủ 3 lần nhưng chưa nhận được xác nhận phiên #' + sid + '.', 'error');
          }
        }, 2600);
      }
    };
    dispatchBetAttempt(1);
  } finally {
    t.processingSessions.delete(sidKey);
  }
}

function connectSingleTableSocket(s, mode, token) {
  const tables = ensureAutoTables(s);
  const t = tables[mode];
  if (t.socket) { try { t.socket.removeAllListeners(); t.socket.disconnect(); } catch (e) {} }
  t.connected = false;
  const endpoint = mode === 'tx' ? 'https://wtx.tele68.com/tx' : 'https://wtxmd52.tele68.com/txmd5';
  const sockPath = mode === 'tx' ? '/tx/' : '/txmd5/';
  const origin = mode === 'tx' ? 'https://lc79c.vin' : 'https://lc79b.bet';
  const tag = mode === 'tx' ? '[BÀN HŨ]' : '[BÀN MD5]';

  const socket = socketIoClient(endpoint, {
    path: sockPath, transports: ['websocket'], auth: { token },
    reconnection: true, reconnectionAttempts: 99999, reconnectionDelay: 3000, timeout: 12000,
    extraHeaders: { 'User-Agent': 'Mozilla/5.0', 'Origin': origin }
  });
  t.socket = socket;
  socket.on('connect', () => {
    t.connected = true;
    s.connected = !!(tables.md5.connected || tables.tx.connected);
    s.status = s.autoEnabled ? 'running' : 'connected';
    s.lastEventAt = Date.now();
    autoLog(s, tag + ' Đã kết nối máy chủ LC79.', 'success');
  });
  socket.on('disconnect', () => {
    t.connected = false;
    s.connected = !!(tables.md5.connected || tables.tx.connected);
    if (!s.connected) s.status = 'disconnected';
    autoLog(s, tag + ' Đã ngắt kết nối.', 'warn');
  });
  socket.on('connect_error', () => {
    t.connected = false;
    s.connected = !!(tables.md5.connected || tables.tx.connected);
    autoLog(s, tag + ' Lỗi kết nối, đang thử lại…', 'error');
  });
  socket.on('new-session', async (d) => {
    s.lastEventAt = Date.now();
    const sid = autoSid(d);
    if (sid !== null) t.expectedSession = sid;
    if (s.autoEnabled) {
      try { await refreshFeed('lc79', mode, true); } catch (e) {}
    }
  });
  socket.on('tick-update', (d) => {
    s.lastEventAt = Date.now();
    if (d && String(d.state || '').toUpperCase() === 'BETTING') attemptAutoBetForTable(s, mode, d).catch(() => {});
  });
  socket.on('bet-result', (d) => {
    s.lastEventAt = Date.now();
    const pending = t.pendingBet;
    if (!pending) return;
    const eventSid = autoSid(d);
    if (eventSid !== null && !sameSid(eventSid, pending.session)) return;
    const success = autoBetSucceeded(d || {});
    const bal = autoEventBalance(d);
    if (bal !== null) s.balance = bal;
    if (success === true) {
      if (bal === null) s.balance = Math.max(0, Number(pending.balanceBefore || s.balance || 0) - Number(pending.amount || 0));
      if (t.retryTimer) { clearTimeout(t.retryTimer); t.retryTimer = null; }
      t.lastConfirmedBet = pending;
      t.pendingBet = null; s.status = 'bet-confirmed';
      autoLog(s, tag + ' Phiên #' + pending.session + ' · XÁC NHẬN CƯỢC ' + pending.prediction + ' · ' + pending.amount.toLocaleString('vi-VN') + 'đ · Số dư: ' + Number(s.balance || 0).toLocaleString('vi-VN') + 'đ.', 'success');
      refreshAutoBetBalance(s, 'bet').catch(() => {});
    } else if (success === false) {
      const errMsg = String(d && (d.message || d.msg || d.error) || 'lệnh bị từ chối').slice(0, 100);
      const curAttempt = Number(pending.attempt || 1);
      if (curAttempt < 3 && s.autoEnabled && t.socket && t.socket.connected && !/không đủ|insufficient|balance/i.test(errMsg)) {
        if (t.retryTimer) { clearTimeout(t.retryTimer); t.retryTimer = null; }
        autoLog(s, tag + ' Lần ' + curAttempt + '/3 chưa được nhận (' + errMsg + ') -> gửi lại...', 'warn');
        t.retryTimer = setTimeout(() => {
          if (t.pendingBet && sameSid(t.pendingBet.session, pending.session) && s.autoEnabled && t.socket && t.socket.connected) {
            t.pendingBet.attempt = curAttempt + 1;
            try {
              t.socket.emit('bet', { type: pending.prediction, amount: pending.amount });
              autoLog(s, tag + ' Thử gửi lại lệnh lần ' + (curAttempt + 1) + '/3 (' + pending.prediction + ' · #' + pending.session + ').', 'warn');
            } catch (e) {}
          }
        }, 650);
      } else {
        if (t.retryTimer) { clearTimeout(t.retryTimer); t.retryTimer = null; }
        t.pendingBet = null; s.status = s.autoEnabled ? 'running' : 'connected';
        autoLog(s, tag + ' Từ chối cược #' + pending.session + ': ' + errMsg, 'error');
      }
    }
  });
  socket.on('session-result', (d) => {
    s.lastEventAt = Date.now();
    const sid = autoSid(d) || t.expectedSession;
    const actual = String(d && d.resultTruyenThong || '').toUpperCase();
    if (actual === 'TAI' || actual === 'XIU') autoSettleTable(s, t, mode, sid, actual, d);
    const bal = autoEventBalance(d);
    if (bal !== null) s.balance = bal;
    setTimeout(() => { refreshAutoBetBalance(s, 'session').catch(() => {}); }, 1200);
  });
  return socket;
}

function connectAutoBetSocket(s, token) {
  if (!socketIoClient) throw new Error('socket-client-missing');
  s.lc79Jwt = token;
  s.connected = false;
  s.status = 'connecting';
  connectSingleTableSocket(s, 'md5', token);
  connectSingleTableSocket(s, 'tx', token);
  s.socket = s.tables.md5.socket;
  return s.socket;
}
function validAutoSettings(input) {
  const x = input && typeof input === 'object' ? input : {};
  const strategies = new Set(['auto_pro', 'flat', 'martingale_1_5', 'martingale_2', 'fibonacci']);
  const dirs = new Set(['ai', 'invert', 'tai_only', 'xiu_only']);
  const out = {
    stake: Math.round(Number(x.stake)),
    takeProfit: Math.round(Number(x.takeProfit)),
    stopLoss: Math.round(Number(x.stopLoss)),
    maxStake: Math.round(Number(x.maxStake)),
    minConfidence: Math.max(50, Math.min(90, Math.round(Number(x.minConfidence || 55)))),
    minAgreement: 50,
    strategy: strategies.has(x.strategy) ? x.strategy : 'auto_pro',
    betDirection: dirs.has(x.betDirection) ? x.betDirection : 'ai',
    maxLossStreak: Math.max(0, Math.min(10, Math.round(Number(x.maxLossStreak || 0)))),
    warmupRequired: 0,
    tableMode: ['md5', 'tx', 'both'].includes(x.tableMode) ? x.tableMode : 'md5'
  };
  if (!Number.isFinite(out.stake) || out.stake < 1000 || out.stake > 1000000000 ||
      !Number.isFinite(out.maxStake) || out.maxStake < out.stake || out.maxStake > 1000000000 ||
      !Number.isFinite(out.takeProfit) || out.takeProfit < 0 || out.takeProfit > 10000000000 ||
      !Number.isFinite(out.stopLoss) || out.stopLoss < 0 || out.stopLoss > 10000000000) return null;
  return out;
}
function closeAutoBetSession(s) {
  if (!s) return;
  s.autoEnabled = false;
  if (s.tables) {
    ['md5', 'tx'].forEach((m) => {
      const t = s.tables[m];
      if (!t) return;
      if (t.socket) { try { t.socket.removeAllListeners(); t.socket.disconnect(); } catch (e) {} }
      t.socket = null; t.connected = false; t.pendingBet = null; t.lastConfirmedBet = null; t.expectedSession = null;
      if (t.processingSessions) t.processingSessions.clear();
      if (t.sentSessions) t.sentSessions.clear();
      if (t.settledSessions) t.settledSessions.clear();
    });
  }
  s.socket = null; s.connected = false; s.loggedIn = false; s.status = 'disconnected';
  s.pendingBet = null; s.lastConfirmedBet = null; s.expectedSession = null;
}


/* ---------------- router ---------------- */
const server = http.createServer(async (req, res) => {
  applySecurityHeaders(req, res);
  const parsed = url.parse(req.url, true);
  let p = parsed.pathname;
  const q = parsed.query || {};
  let body = {};
  if (req.method === 'POST' && (p === '/api/key/check' || p.startsWith('/api/auth/') || p.startsWith('/api/wallet/') || p.startsWith('/api/admin/') || p.startsWith('/api/autobet/') || p.startsWith('/api/bdsd/'))) {
    try { body = await readJsonBody(req, 16384); } catch (e) { return json(res, e.message === 'body-too-large' ? 413 : 400, { ok: false, error: 'invalid-request' }, req); }
  }
  if (p === '/json' || p.startsWith('/json/')) p = '/api' + p.slice(5);

  if (p.startsWith('/api/') && (!antiDdosAllowed(req) || !rateAllowed(req, 'api-global', 240, 60 * 1000))) return json(res, 429, { ok: false, error: 'too-many-requests' }, req);

  if (req.method === 'OPTIONS') {
    const allowedOrigin = String(process.env.CORS_ORIGIN || '');
    const origin = String(req.headers.origin || '');
    if (allowedOrigin && origin === allowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept, X-TT-Key, X-TT-Device');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    }
    res.writeHead(204); return res.end();
  }

  try {
    if (p === '/health' || p === '/api/health') {
      return json(res, 200, { ok: true, engine: ENGINE_VER, uptime: Math.round(process.uptime()), time: Date.now(), bdsdConnected: !!bdsdStatus.connected }, req);
    }
    if (p === '/api/session/seal' && req.method === 'GET') {
      if (!validRequestKey(req)) return json(res, 401, { ok: false, error: 'license-required' }, req);
      return json(res, 200, { ok: true, k: getSealKeyForReq(req).toString('base64'), ttl: 1800 }, req);
    }

    if (p === '/api/bdsd/webhook' && req.method === 'POST') {
      if (!rateAllowed(req, 'bdsd-webhook', 60, 60 * 1000)) return json(res, 429, { ok: false, error: 'too-many-requests' }, req);
      const expectedSecret = String(process.env.BDSD_WEBHOOK_SECRET || KEY_SECRET || '').trim();
      if (!expectedSecret) return json(res, 503, { ok: false, error: 'secret-not-configured' }, req);
      const provided = String(req.headers['x-bdsd-secret'] || body.secret || '').trim();
      const a = Buffer.from(provided), b = Buffer.from(expectedSecret);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return json(res, 401, { ok: false, error: 'unauthorized' }, req);
      const chatId = body.chatId != null ? String(body.chatId).trim() : TG_BDSD_CHAT_ID;
      if (TG_BDSD_CHAT_ID && chatId !== TG_BDSD_CHAT_ID) return json(res, 403, { ok: false, error: 'invalid-chat-id' }, req);
      const result = await processBdsdText(String(body.text || ''), { chatId, messageId: body.messageId || ('wh-' + Date.now()) });
      return json(res, 200, result, req);
    }

    /* --- trạng thái nhẹ cho UI --- */
    if (p.startsWith('/api/autobet/')) {
      if (!validRequestKey(req)) return json(res, 401, { ok: false, error: 'license-required' }, req);
      const abUser = getUserSession(req);
      if (abUser && String(abUser.user.planCode || '1') === '0') return json(res, 403, { ok: false, error: 'autobet-requires-pro' }, req);
      if (req.method === 'POST' && !sameOrigin(req)) return json(res, 403, { ok: false, error: 'forbidden-origin' }, req);
      const s = getAutoBetSession(req, req.method === 'POST' || p.endsWith('/state'));
      if (p === '/api/autobet/state' && req.method === 'GET') {
        if (s && s.loggedIn && s.connected && Date.now() - (s.lastBalanceSyncAt || 0) >= 3000) {
          refreshAutoBetBalance(s, null).catch(() => {});
        }
        return jsonSealed(res, 200, autoPublicState(s), req);
      }
      if (p === '/api/autobet/login' && req.method === 'POST') {
        if (!rateAllowed(req, 'autobet-login', 5, 15 * 60 * 1000)) return json(res, 429, { ok: false, error: 'too-many-login-attempts' }, req);
        const username = String(body.username || '').trim();
        const password = String(body.password || '');
        if (!username || username.length > 80 || !password || password.length > 160) return json(res, 400, { ok: false, error: 'invalid-credentials' }, req);
        if (!socketIoClient) return json(res, 503, { ok: false, error: 'socket-client-not-installed' }, req);
        try {
          if (s.socket) closeAutoBetSession(s);
          const auth = await lc79Login(username, password);
          s.nickname = auth.nickname; s.balance = auth.balance; s.lc79AccessToken = auth.accessToken; s.lastBalanceSyncAt = Date.now(); s.loggedIn = true; s.status = 'connecting';
          s.profit = 0; s.lastRoundProfit = null; s.lossStreak = 0; s.totalBets = 0; s.winBets = 0; s.loseBets = 0;
          s.log = []; s.autoEnabled = false; s.warmupCount = 0;
          s.warmupSessions = new Set(); s.sentSessions = new Set(); s.settledSessions = new Set();
          s.pendingBet = null; s.lastConfirmedBet = null;
          connectAutoBetSocket(s, auth.token);
          const saved = persistAutoSession(s, auth.token);
          autoLog(s, 'Đăng nhập LC79 thành công · tài khoản ' + auth.nickname + '. Đang kết nối bàn MD5.', 'success');
          autoLog(s, saved ? 'Phiên đăng nhập đã lưu bằng AES-256-GCM.' : 'Chưa lưu phiên: kiểm tra AUTO_BET_STORE_SECRET và Persistent Disk.', saved ? 'success' : 'warn');
          return json(res, 200, { ok: true, nickname: s.nickname, balance: s.balance, socketStatus: s.status }, req);
        } catch (e) {
          s.loggedIn = false; s.connected = false; s.status = 'login-error';
          autoLog(s, e.message === 'account-rejected' ? 'LC79 từ chối tài khoản hoặc mật khẩu.' : 'Không thể xác thực/kết nối tài khoản LC79.', 'error');
          const code = e.message === 'account-rejected' ? 401 : 502;
          return json(res, code, { ok: false, error: e.message === 'account-rejected' ? 'account-rejected' : 'upstream-login-failed' }, req);
        }
      }
      if (p === '/api/autobet/telegram' && req.method === 'POST') {
        const enabled = body.enabled !== false;
        const token = String(body.token || '').trim().slice(0, 120);
        const chatId = String(body.chatId || '').trim().slice(0, 40);
        if (enabled) {
          if (!token && !(s.tgNotify && s.tgNotify.token)) return json(res, 400, { ok: false, error: 'missing-token' }, req);
          if (!chatId) return json(res, 400, { ok: false, error: 'missing-chat-id' }, req);
          s.tgNotify = {
            enabled: true,
            token: token || s.tgNotify.token,
            chatId
          };
          const testRes = await tgApi(s.tgNotify.token, 'sendMessage', {
            chat_id: s.tgNotify.chatId,
            text: '✅ Đã kết nối thông báo Auto Cược TUNG METSI!\n• Chế độ: Chỉ nhận log & số dư (điều khiển qua Web).\n• Số dư hiện tại: ' + Number(s.balance || 0).toLocaleString('vi-VN') + 'đ'
          });
          if (!testRes || !testRes.ok) {
            s.tgNotify.enabled = false;
            return json(res, 400, { ok: false, error: 'telegram-send-failed' }, req);
          }
          autoLog(s, 'Đã bật thông báo log Auto về Bot Telegram.', 'success');
        } else {
          s.tgNotify = { enabled: false, token: '', chatId: '' };
          autoLog(s, 'Đã tắt thông báo Auto về Telegram.', 'info');
        }
        return jsonSealed(res, 200, autoPublicState(s), req);
      }
      if (p === '/api/autobet/settings' && req.method === 'POST') {
        const settings = validAutoSettings(body);
        if (!settings) return json(res, 400, { ok: false, error: 'invalid-settings' }, req);
        s.settings = settings;
        persistAutoSession(s);
        autoLog(s, 'Đã cập nhật vốn mỗi lệnh và giới hạn chốt lãi/dừng lỗ.', 'info');
        return jsonSealed(res, 200, autoPublicState(s), req);
      }
      if (p === '/api/autobet/start' && req.method === 'POST') {
        if (!s || !s.loggedIn || !s.connected) return json(res, 409, { ok: false, error: 'lc79-not-connected' }, req);
        if (body.confirmed !== true) return json(res, 400, { ok: false, error: 'explicit-confirmation-required' }, req);
        if (s.balance < s.settings.stake) return json(res, 409, { ok: false, error: 'insufficient-balance' }, req);
        s.autoEnabled = true; s.warmupCount = 0; s.warmupSessions = new Set();
        s.expectedSession = null; s.sentSessions = new Set(); s.processingSessions = new Set(); s.pendingBet = null;
        s.status = 'running';
        autoLog(s, 'Đã bật Auto LC79 MD5. Vào lệnh ngay từ phiên mở cược tiếp theo!', 'success');
        return jsonSealed(res, 200, autoPublicState(s), req);
      }
      if (p === '/api/autobet/stop' && req.method === 'POST') {
        if (s) { s.autoEnabled = false; s.status = s.connected ? 'connected' : 'disconnected'; autoLog(s, 'Đã dừng Auto theo yêu cầu.', 'warn'); }
        return jsonSealed(res, 200, autoPublicState(s), req);
      }
      if (p === '/api/autobet/logout' && req.method === 'POST') {
        if (s) {
          closeAutoBetSession(s);
          deleteAutoSessionStore(s);
          s.nickname = ''; s.balance = 0; s.lc79AccessToken = ''; s.lc79Jwt = '';
          s.profit = 0; s.lastRoundProfit = null; s.lossStreak = 0; s.totalBets = 0; s.winBets = 0; s.loseBets = 0;
          s.log = []; s.tgNotify = { enabled: false, token: '', chatId: '' };
          autoBetSessions.delete(s.id);
        }
        return json(res, 200, autoPublicState(null), req);
      }
      return json(res, 404, { ok: false, error: 'khong-co-endpoint' }, req);
    }

    if (p === '/api/baccarat') {
      if (!validRequestKey(req)) return json(res, 401, { ok: false, error: 'license-required' }, req);
      await refreshBaccarat(q.force === '1');
      return jsonSealed(res, 200, {
        ok: true,
        tables: baccaratCache.tables,
        latencyMs: baccaratCache.latencyMs,
        lastOk: baccaratCache.lastOk,
        error: baccaratCache.error ? 'upstream-unavailable' : null
      }, req);
    }

    if (p === '/api/xoso') {
      if (!validRequestKey(req)) return json(res, 401, { ok: false, error: 'license-required' }, req);
      await refreshXoSo(q.force === '1');
      return jsonSealed(res, 200, {
        ok: true,
        xoso: xosoCache.data,
        latencyMs: xosoCache.latencyMs,
        lastOk: xosoCache.lastOk,
        error: xosoCache.error ? 'upstream-unavailable' : null
      }, req);
    }

    if (p === '/api/state') {
      if (!validRequestKey(req)) return json(res, 401, { ok: false, error: 'license-required' }, req);
      const game = String(q.game || 'lc79');
      const mode = String(q.mode || 'md5');
      const g = GAMES[game];
      if (!g || !g.feeds || !g.feeds[mode]) return json(res, 400, { ok: false, error: 'game-khong-ho-tro' }, req);
      const st = loadStore(game, mode);
      const refreshPromise = refreshFeed(game, mode, q.force === '1');
      if (st.sessions.length > 0 && q.force !== '1') {
        await Promise.race([refreshPromise, new Promise((r) => setTimeout(r, 1100))]);
      } else {
        await refreshPromise;
      }
      return jsonSealed(res, 200, statePayload(game, mode), req);
    }

    /* Raw sessions and history are not public; use /api/admin/history. */
    if (p === '/api/feed' || p === '/api/history') return json(res, 403, { ok: false, error: 'admin-only' }, req);

    /* --- API dự đoán (không trả lịch sử hoặc thống kê công khai) --- */
    if (p === '/api/predict') {
      if (!validRequestKey(req)) return json(res, 401, { ok: false, error: 'license-required' }, req);
      const game = String(q.game || 'lc79'), mode = String(q.mode || 'tx');
      const g = GAMES[game];
      if (!g || !g.feeds || !g.feeds[mode]) return json(res, 400, { ok: false, error: 'game-khong-ho-tro' }, req);
      await refreshFeed(game, mode, false);
      const st = loadStore(game, mode), latestSid = st.sessions.length ? st.sessions[st.sessions.length - 1].sid : 0;
      const stored = st.preds[st.preds.length - 1], np = stored && Number(stored.sid) > Number(latestSid) ? stored : null;
      return jsonSealed(res, 200, { ok: true, tool: 'TUNG METSI', engine: ENGINE_VER, game, mode,
        session: np ? np.sid : null, pick: np ? np.pick : null,
        result: np ? (np.pick === 'T' ? 'TAI' : 'XIU') : null,
        confidence: np ? np.pct : null, skip: np ? !!np.skip : false,
        updated: new Date().toISOString()
      }, req);
    }

    /* --- phiên bản và trạng thái cập nhật --- */
    if (p === '/api/site-config') {
      const sc = readSiteConfig();
      return json(res, 200, {
        ok: true,
        site: {
          support: sc.support, supportUrl: sc.supportUrl, tickerText: sc.tickerText,
          contactEmail: sc.contactEmail, contactAddress: sc.contactAddress,
          tgBotUsername: sc.tgBotUsername || ''
        }
      }, req);
    }
    if (p === '/api/visit' && req.method === 'POST') {
      if (!rateAllowed(req, 'visit', 20, 60 * 1000)) return json(res, 200, { ok: true }, req);
      const sc = readSiteConfig();
      if (sc.notifyOnVisit) {
        sendTelegramAdmin('👀 Có khách vừa truy cập web TUNG METSI lúc ' + new Date().toLocaleTimeString('vi-VN')).catch(() => {});
      }
      return json(res, 200, { ok: true }, req);
    }
    if (p === '/api/version') return json(res, 200, { ok: true, version: ENGINE_VER, updatedAt: Date.now(), updateMessage: 'Đã có phiên bản mới' }, req);

    /* --- danh sách sảnh --- */
    if (p === '/api/games') return json(res, 200, { ok: true, games: publicGames() }, req);

    /* --- sức khoẻ hệ thống --- */
    if (p === '/api/status') {
      const list = [];
      Object.keys(GAMES).forEach((g) => Object.keys(GAMES[g].feeds || {}).forEach((m) => {
        const meta = feedMeta.get(keyOf(g, m)) || {};
        const st = loadStore(g, m);
        list.push({
          game: g, mode: m,
          lastOk: meta.lastOk || 0, age: meta.lastOk ? Math.round((Date.now() - meta.lastOk) / 1000) : -1,
          sourceStatus: meta.lastOk ? (Date.now() - meta.lastOk <= Math.max(POLL_MS * 3, 90000) ? 'live' : 'stale') : 'offline',
          latencyMs: meta.latencyMs || null,
          sessions: st.sessions.length,
          error: meta.error ? 'upstream-unavailable' : null
        });
      }));
      return json(res, 200, {
        ok: true, engine: ENGINE_VER, uptime: Math.round(process.uptime()),
        pollMs: POLL_MS, feeds: list
      }, req);
    }

    /* --- notifications (public read) --- */
    if (p === '/api/notifications' && req.method === 'GET') {
      return json(res, 200, { ok: true, notifications: readNotifs().slice().reverse() }, req);
    }

    /* --- per-user wallet, QR top-up & package store --- */
    if (p.startsWith('/api/wallet/')) {
      const us = getUserSession(req);
      if (!us) return json(res, 401, { ok: false, error: 'login-required' }, req);
      if (req.method === 'POST' && !sameOrigin(req)) return json(res, 403, { ok: false, error: 'forbidden-origin' }, req);

      if (p === '/api/wallet/info' && req.method === 'GET') {
        const allOrders = readOrders();
        if (expirePendingOrders(allOrders)) writeOrders(allOrders);
        const orders = allOrders.filter((o) => o.username === us.user.username).slice(-20).reverse();
        return json(res, 200, {
          ok: true,
          user: safeUserView(us.user),
          bank: readBankConfig(),
          packages: getPackages(),
          orders
        }, req);
      }
      if (p === '/api/wallet/notify-paid' && req.method === 'POST') {
        const code = String(body.code || '').trim().toUpperCase();
        const orders = readOrders();
        if (expirePendingOrders(orders)) writeOrders(orders);
        const ord = orders.find((o) => o.code === code && o.username === us.user.username);
        if (!ord) return json(res, 404, { ok: false, error: 'order-not-found' }, req);
        if (ord.status === 'expired') return json(res, 400, { ok: false, error: 'order-expired' }, req);
        if (ord.status !== 'pending') return json(res, 400, { ok: false, error: 'order-already-processed' }, req);
        ord.userConfirmedPaidAt = Date.now();
        writeOrders(orders);
        const view = safeUserView(us.user, req);
        const msg = [
          '💳 ĐƠN NẠP TIỀN CHỜ DUYỆT (TUNG METSI)',
          '• Tài khoản: @' + view.username + ' (UID: ' + view.uid6 + ')',
          '• Mã nội dung: ' + ord.code,
          '• Số tiền: ' + Number(ord.amount || 0).toLocaleString('vi-VN') + 'đ',
          '• Thời gian: ' + new Date().toLocaleString('vi-VN')
        ].join('\n');
        const notified = await sendTelegramAdmin(msg);
        return json(res, 200, { ok: true, notified, code: ord.code }, req);
      }
      if (p === '/api/wallet/create-order' && req.method === 'POST') {
        if (!rateAllowed(req, 'wallet-order', 15, 10 * 60 * 1000)) return json(res, 429, { ok: false, error: 'too-many-requests' }, req);
        const amount = Math.round(Number(body.amount || 0));
        if (!Number.isFinite(amount) || amount < 14999 || amount > 50000000) return json(res, 400, { ok: false, error: 'invalid-amount' }, req);
        const bank = readBankConfig();
        const memoLetters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
        const memoDigits = '23456789';
        const memoAll = memoLetters + memoDigits;
        const existingPendingCodes = new Set(readOrders().filter((o) => o && o.status === 'pending' && o.code).map((o) => String(o.code).toUpperCase()));
        let code = '';
        for (let attempt = 0; attempt < 20; attempt++) {
          const chars = [
            memoLetters[crypto.randomInt(0, memoLetters.length)],
            memoDigits[crypto.randomInt(0, memoDigits.length)]
          ];
          for (let i = 0; i < 4; i++) chars.push(memoAll[crypto.randomInt(0, memoAll.length)]);
          for (let i = chars.length - 1; i > 0; i--) {
            const j = crypto.randomInt(0, i + 1);
            const tmp = chars[i]; chars[i] = chars[j]; chars[j] = tmp;
          }
          const cand = chars.join('');
          if (!existingPendingCodes.has(cand)) { code = cand; break; }
        }
        if (!code) code = crypto.randomBytes(3).toString('hex').toUpperCase();
        const orderId = 'ORD-' + Date.now() + '-' + crypto.randomBytes(2).toString('hex').toUpperCase();
        const sigSha256 = hmacSha256(orderId + '|' + us.user.username + '|' + amount + '|' + code);
        const checksumMd5 = md5Hex(orderId + ':' + code + ':' + amount);
        const qrUrl = 'https://img.vietqr.io/image/' + encodeURIComponent(bank.bankId) + '-' + encodeURIComponent(bank.accountNo) +
          '-compact2.png?amount=' + amount + '&addInfo=' + encodeURIComponent(code) + '&accountName=' + encodeURIComponent(bank.accountName);
        const now = Date.now();
        const order = {
          id: orderId, username: us.user.username, amount, code, bank, qrUrl,
          checksumMd5, sigSha256, status: 'pending', createdAt: now, expiresAt: now + ORDER_TTL_MS
        };
        const orders = readOrders();
        orders.push(order);
        writeOrders(orders);
        return json(res, 200, { ok: true, order }, req);
      }
      if (p === '/api/wallet/buy-package' && req.method === 'POST') {
        const pkg = getPackages().find((x) => x.id === String(body.packageId || ''));
        if (!pkg) return json(res, 400, { ok: false, error: 'invalid-package' }, req);
        const users = readUsers();
        const u = users.find((x) => x.username === us.user.username);
        if (!u) return json(res, 404, { ok: false, error: 'user-not-found' }, req);
        const bal = Math.round(Number(u.walletBalance || 0));
        if (bal < pkg.price) return json(res, 409, { ok: false, error: 'insufficient-balance' }, req);

        u.walletBalance = bal - pkg.price;
        u.totalSpent = Math.round(Number(u.totalSpent || 0)) + pkg.price;
        const curExp = u.expiresAt ? new Date(u.expiresAt).getTime() : 0;
        const base = new Date(curExp > Date.now() ? curExp : Date.now());
        base.setDate(base.getDate() + pkg.days);
        base.setHours(23, 59, 59, 999);
        u.expiresAt = base.toISOString();
        u.planCode = pkg.planCode;
        const newKey = makeKey();
        u.key = newKey;

        const issued = readIssuedKeys();
        issued.push({
          key: newKey, planCode: pkg.planCode, days: pkg.days,
          note: 'Mua gói ' + pkg.name + ' (@' + u.username + ')',
          boundUser: u.username, deviceId: 'USER:' + u.username.toUpperCase(),
          createdAt: Date.now(), boundAt: Date.now(), expiresAt: u.expiresAt
        });
        writeIssuedKeys(issued);
        writeUsers(users);

        const txId = 'PUR-' + Date.now();
        const orders = readOrders();
        orders.push({
          id: txId, username: u.username, amount: pkg.price, code: pkg.name,
          checksumMd5: md5Hex(txId + ':' + u.username + ':' + pkg.price),
          sigSha256: hmacSha256(txId + '|' + u.username + '|' + newKey),
          status: 'purchased', key: newKey, createdAt: Date.now()
        });
        writeOrders(orders);
        return json(res, 200, { ok: true, user: safeUserView(u), key: newKey, package: pkg }, req);
      }
      return json(res, 404, { ok: false, error: 'khong-co-endpoint' }, req);
    }

    /* --- user accounts: register, login, logout, me, bind-key, change-password --- */
    if (p.startsWith('/api/auth/')) {
      if (req.method === 'POST' && !sameOrigin(req)) return json(res, 403, { ok: false, error: 'forbidden-origin' }, req);
      if (p === '/api/auth/captcha' && req.method === 'GET') {
        if (!rateAllowed(req, 'auth-cap', 30, 60 * 1000)) return json(res, 429, { ok: false, error: 'too-many-requests' }, req);
        const cap = generateHardCaptcha(clientAddress(req));
        return json(res, 200, { ok: true, id: cap.id, image: cap.image }, req);
      }
      if (p === '/api/auth/register' && req.method === 'POST') {
        if (!rateAllowed(req, 'auth-reg', 5, 30 * 60 * 1000)) return json(res, 429, { ok: false, error: 'too-many-requests' }, req);
        const capId = String(body.captchaId || '').trim();
        const capCode = String(body.captchaCode || '').trim().toUpperCase();
        const capRec = capId ? captchaStore.get(capId) : null;
        if (capId) captchaStore.delete(capId);
        if (!capRec || capRec.expires < Date.now() || capRec.code !== capCode) {
          return json(res, 400, { ok: false, error: 'invalid-captcha' }, req);
        }
        const username = String(body.username || '').trim().toLowerCase();
        const password = String(body.password || '');
        const key = String(body.key || '').trim().toUpperCase();
        if (!/^[a-z0-9_]{4,24}$/.test(username)) return json(res, 400, { ok: false, error: 'invalid-username' }, req);
        if (password.length < 8 || password.length > 128) return json(res, 400, { ok: false, error: 'invalid-password' }, req);
        const users = readUsers();
        if (users.some((u) => u.username === username)) return json(res, 409, { ok: false, error: 'username-exists' }, req);

        const regIp = clientAddress(req);
        const rawDev = String(req.headers['x-tt-device'] || body.deviceId || '').trim().toUpperCase();
        const devKey = /^[A-Z0-9-]{8,80}$/.test(rawDev) ? rawDev : ('IP:' + regIp);
        const reg = readDeviceRegistry();
        const devRec = reg.devices[devKey] || { accounts: [], maxAccounts: 3, trialGranted: false, blocked: false, lastIp: regIp, createdAt: Date.now() };
        const ipRec = reg.ips[regIp] || { accounts: [], trialGranted: false, createdAt: Date.now() };
        if (devRec.blocked) return json(res, 403, { ok: false, error: 'device-blocked' }, req);
        const limitMax = Number(devRec.maxAccounts || 3);
        if (devRec.accounts.length >= limitMax) {
          return json(res, 403, { ok: false, error: 'device-account-limit', max: limitMax }, req);
        }

        let planCode = '1', expiresAt = null, boundKey = null;
        let trialGrantedNow = false, trialBlockedReason = '';
        if (key) {
          const info = parseKey(key);
          if (!info || !info.valid) return json(res, 400, { ok: false, error: 'invalid-key' }, req);
          const issued = readIssuedKeys();
          const rec = issued.find((r) => String(r.key || '').toUpperCase() === key);
          if (rec && (rec.deviceId || rec.boundUser)) return json(res, 403, { ok: false, error: 'key-already-used' }, req);
          if (rec) {
            rec.boundUser = username;
            rec.deviceId = 'USER:' + username.toUpperCase();
            rec.boundAt = Date.now();
            writeIssuedKeys(issued);
          }
          planCode = info.planCode;
          expiresAt = info.exp;
          boundKey = key;
        }
        if (!boundKey && (devRec.tgTrialGranted || ipRec.tgTrialGranted)) {
          trialBlockedReason = 'duplicate-device-or-ip';
        }
        devRec.lastIp = regIp;
        if (!devRec.accounts.includes(username)) devRec.accounts.push(username);
        if (!ipRec.accounts.includes(username)) ipRec.accounts.push(username);
        reg.devices[devKey] = devRec;
        reg.ips[regIp] = ipRec;
        writeDeviceRegistry(reg);

        const pwHash = hashPassword(password);
        const newUser = {
          username, displayName: username, avatar: '😎',
          salt: pwHash.salt, hash: pwHash.hash,
          planCode, expiresAt, key: boundKey, blocked: false,
          deviceId: devKey, regIp, trialGranted: trialGrantedNow, tgTrialGranted: false,
          createdAt: Date.now(), lastLoginAt: Date.now(), loginHistory: []
        };
        recordLoginEvent(newUser, req);
        users.push(newUser);
        writeUsers(users);
        const token = crypto.randomBytes(32).toString('hex');
        userSessions.set(token, { username, expires: Date.now() + USER_SESSION_MS });
        setUserCookie(req, res, token, false);
        const view = safeUserView(newUser, req);
        const sc = readSiteConfig();
        if (sc.notifyOnRegister !== false) {
          const regIp = clientAddress(req);
          const regDev = parseDeviceLabel(req.headers['user-agent']);
          const devMeta = body.deviceInfo && typeof body.deviceInfo === 'object' ? body.deviceInfo : {};
          const devExtra = [devMeta.platform, devMeta.screen].filter(Boolean).map((x) => String(x).slice(0, 40)).join(' · ');
          const tz = devMeta.tz ? String(devMeta.tz).slice(0, 50) : '';
          lookupIpGeo(regIp).then((geo) => {
            const locStr = geo.location + (geo.isp ? ' (' + geo.isp + ')' : '') + (tz ? ' · ' + tz : '');
            const msg = [
              '🆕 ĐĂNG KÝ TÀI KHOẢN MỚI',
              '• Tên TK: @' + view.username + ' (UID: ' + view.uid6 + ')',
              '• IP mạng: ' + regIp,
              '• Thiết bị: ' + regDev + (devExtra ? ' (' + devExtra + ')' : ''),
              '• Vị trí thiết bị: ' + locStr,
              '• Thời gian: ' + new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
            ].join('\n');
            sendTelegramAdmin(msg).catch(() => {});
          }).catch(() => {});
        }
        return json(res, 200, { ok: true, user: view, trialGranted: trialGrantedNow, trialBlockedReason }, req);
      }
      if (p === '/api/auth/login' && req.method === 'POST') {
        if (!rateAllowed(req, 'login', 12, 15 * 60 * 1000)) return json(res, 429, { ok: false, error: 'too-many-requests' }, req);
        const username = String(body.username || '').trim().toLowerCase();
        const password = String(body.password || '');
        const users = readUsers();
        const user = users.find((u) => u.username === username);
        if (!user || !verifyPassword(password, user)) { recordFailedLogin(req); return json(res, 401, { ok: false, error: 'invalid-credentials' }, req); }
        if (user.blocked) return json(res, 403, { ok: false, error: 'account-blocked' }, req);
        const prevIp = String(user.lastIp || '');
        const curIp = clientAddress(req);
        recordLoginEvent(user, req);
        writeUsers(users);
        const token = crypto.randomBytes(32).toString('hex');
        userSessions.set(token, { username, expires: Date.now() + USER_SESSION_MS });
        setUserCookie(req, res, token, false);

        if (user.telegramChatId) {
          const cfg = activeTgBot();
          const sc = readSiteConfig();
          if (cfg.token) {
            const ua = String(req.headers['user-agent'] || 'Unknown').slice(0, 140);
            const nowStr = new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
            const isStrangeIp = !!(prevIp && curIp && prevIp !== curIp);
            const msgText = isStrangeIp ? [
              '❗ <b>CẢNH BÁO BẢO MẬT: ĐĂNG NHẬP TỪ IP LẠ</b>',
              '<blockquote>• Tài khoản Web: <b>' + escHtmlTg(user.username) + '</b>',
              '• IP trước đó: <code>' + escHtmlTg(prevIp) + '</code>',
              '• IP vừa đăng nhập: <code>' + escHtmlTg(curIp) + '</code>',
              '• Thiết bị: <i>' + escHtmlTg(ua) + '</i>',
              '• Thời gian: <b>' + escHtmlTg(nowStr) + '</b></blockquote>',
              '⚠️ <i>Nếu không phải bạn thực hiện, hãy đổi mật khẩu ngay lập tức.</i>'
            ].join('\n') : [
              '💜 <b>THÔNG BÁO ĐĂNG NHẬP TÀI KHOẢN</b>',
              '<blockquote>• Tài khoản Web: <b>' + escHtmlTg(user.username) + '</b>',
              '• Địa chỉ IP: <code>' + escHtmlTg(curIp) + '</code>',
              '• Thiết bị: <i>' + escHtmlTg(ua) + '</i>',
              '• Thời gian: <b>' + escHtmlTg(nowStr) + '</b></blockquote>'
            ].join('\n');
            const kb = [];
            if (sc.webUrl && /^https?:\/\//i.test(sc.webUrl)) {
              if (isStrangeIp) kb.push([{ text: '⚠️ Đổi Mật Khẩu Ngay', url: sc.webUrl }]);
              kb.push([{ text: '🌐 Mở Website TUNG METSI', url: sc.webUrl }]);
            }
            const pl = { chat_id: user.telegramChatId, text: msgText, parse_mode: 'HTML', disable_web_page_preview: true };
            if (kb.length) pl.reply_markup = { inline_keyboard: kb };
            tgApi(cfg.token, 'sendMessage', pl).catch(() => {});
          }
        }
        return json(res, 200, { ok: true, user: safeUserView(user, req) }, req);
      }
      if (p === '/api/auth/forgot-password' && req.method === 'POST') {
        if (!rateAllowed(req, 'auth-otp', 10, 15 * 60 * 1000)) return json(res, 429, { ok: false, error: 'too-many-requests' }, req);
        const username = String(body.username || '').trim().toLowerCase();
        const u = readUsers().find((x) => x.username === username);
        if (!u) return json(res, 404, { ok: false, error: 'user-not-found' }, req);
        const cfg = activeTgBot();
        const botUser = cfg.username;
        const link = botUser ? ('https://t.me/' + encodeURIComponent(botUser) + '?start=OTP_' + encodeURIComponent(username)) : '';
        return json(res, 200, { ok: true, botUsername: botUser, botLink: link }, req);
      }
      if (p === '/api/auth/reset-password-otp' && req.method === 'POST') {
        if (!rateAllowed(req, 'auth-reset', 10, 15 * 60 * 1000)) return json(res, 429, { ok: false, error: 'too-many-requests' }, req);
        const username = String(body.username || '').trim().toLowerCase();
        const otp = String(body.otp || '').trim();
        const newPw = String(body.newPassword || '');
        if (newPw.length < 8 || newPw.length > 128) return json(res, 400, { ok: false, error: 'invalid-password' }, req);
        const rec = otpStore.get(username);
        if (!rec || rec.expires < Date.now()) { otpStore.delete(username); return json(res, 400, { ok: false, error: 'invalid-or-expired-otp' }, req); }
        if (rec.otp !== otp) {
          rec.attempts = (rec.attempts || 0) + 1;
          if (rec.attempts >= 5) otpStore.delete(username);
          return json(res, 400, { ok: false, error: 'invalid-or-expired-otp' }, req);
        }
        otpStore.delete(username);
        const users = readUsers();
        const u = users.find((x) => x.username === username);
        if (!u) return json(res, 404, { ok: false, error: 'user-not-found' }, req);
        const pwHash = hashPassword(newPw);
        u.salt = pwHash.salt; u.hash = pwHash.hash;
        writeUsers(users);
        const token = crypto.randomBytes(32).toString('hex');
        userSessions.set(token, { username: u.username, expires: Date.now() + USER_SESSION_MS });
        setUserCookie(req, res, token, false);
        return json(res, 200, { ok: true, user: safeUserView(u, req) }, req);
      }
      if (p === '/api/auth/logout' && req.method === 'POST') {
        const us = getUserSession(req);
        if (us) userSessions.delete(us.token);
        setUserCookie(req, res, '', true);
        return json(res, 200, { ok: true }, req);
      }
      const us = getUserSession(req);
      if (!us) return json(res, 401, { ok: false, error: 'unauthorized' }, req);
      if (p === '/api/auth/verify-telegram-link' && req.method === 'POST') {
        const otp = String(body.otp || '').trim();
        const rec = linkOtpStore.get(us.user.username);
        if (!rec || rec.expires < Date.now()) {
          linkOtpStore.delete(us.user.username);
          return json(res, 400, { ok: false, error: 'invalid-or-expired-otp' }, req);
        }
        if (rec.otp !== otp) {
          rec.attempts = (rec.attempts || 0) + 1;
          if (rec.attempts >= 5) linkOtpStore.delete(us.user.username);
          return json(res, 400, { ok: false, error: 'invalid-or-expired-otp' }, req);
        }
        linkOtpStore.delete(us.user.username);
        const users = readUsers();
        const u = users.find((x) => x.username === us.user.username);
        if (!u) return json(res, 404, { ok: false, error: 'user-not-found' }, req);
        const curIp = clientAddress(req);
        const rawDev = String(req.headers['x-tt-device'] || body.deviceId || u.deviceId || '').trim().toUpperCase();
        const devKey = /^[A-Z0-9-]{8,80}$/.test(rawDev) ? rawDev : ('IP:' + curIp);
        const reg = readDeviceRegistry();
        const devRec = reg.devices[devKey] || { accounts: [u.username], maxAccounts: 3, trialGranted: false, tgTrialGranted: false };
        const ipRec = reg.ips[curIp] || { accounts: [u.username], trialGranted: false, tgTrialGranted: false };
        const tgRec = reg.tgIds[String(rec.chatId)] || { accounts: [], tgTrialGranted: false };

        let granted1h = false;
        if (!u.tgTrialGranted && !devRec.tgTrialGranted && !ipRec.tgTrialGranted && !tgRec.tgTrialGranted) {
          const nowMs = Date.now();
          const curExpMs = u.expiresAt ? new Date(u.expiresAt).getTime() : 0;
          const targetExp = Math.max(curExpMs, nowMs) + 60 * 60 * 1000;
          u.planCode = '2'; // PRO MAX
          u.expiresAt = new Date(targetExp).toISOString();
          if (!u.key) u.key = 'TMTRIAL-' + makeKey().slice(0, 10);
          u.tgTrialGranted = true;
          devRec.tgTrialGranted = true;
          ipRec.tgTrialGranted = true;
          tgRec.tgTrialGranted = true;
          granted1h = true;
        }
        if (!tgRec.accounts.includes(u.username)) tgRec.accounts.push(u.username);
        reg.devices[devKey] = devRec;
        reg.ips[curIp] = ipRec;
        reg.tgIds[String(rec.chatId)] = tgRec;
        writeDeviceRegistry(reg);

        u.telegramChatId = rec.chatId;
        u.telegramUsername = rec.tgUser;
        u.phone = rec.phone;
        writeUsers(users);
        const view = safeUserView(u, req);
        const cfg = activeTgBot();
        if (cfg.token) {
          const nowStr = new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
          const expStr = view.exp ? new Date(view.exp).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '—';
          const msg = granted1h ? [
            '💜 <b>LIÊN KẾT TELEGRAM &amp; NHẬN KEY PRO MAX 1 GIỜ THÀNH CÔNG</b>',
            '<blockquote>• Tài khoản Web: <b>' + escHtmlTg(view.username) + '</b>',
            '• UID Web: <code>' + escHtmlTg(view.uid) + '</code>',
            '• Telegram ID: <code>' + escHtmlTg(rec.chatId) + '</code>' + (rec.tgUser ? ' (@' + escHtmlTg(rec.tgUser) + ')' : ''),
            '🔑 Mã Key PRO MAX: <code>' + escHtmlTg(u.key) + '</code>',
            '• Hạn dùng: <b>' + escHtmlTg(expStr) + '</b>',
            '• IP liên kết: <code>' + escHtmlTg(curIp) + '</code>',
            '• Thời gian: <b>' + escHtmlTg(nowStr) + '</b></blockquote>'
          ].join('\n') : [
            '✅ <b>ĐÃ LIÊN KẾT TELEGRAM THÀNH CÔNG</b>',
            '<blockquote>• Tài khoản Web: <b>' + escHtmlTg(view.username) + '</b>',
            '• UID Web: <code>' + escHtmlTg(view.uid) + '</code>',
            '• Telegram ID: <code>' + escHtmlTg(rec.chatId) + '</code>',
            '• Lưu ý: Thiết bị/IP/Telegram này đã nhận ưu đãi dùng thử trước đó.</blockquote>'
          ].join('\n');
          const pl = { chat_id: rec.chatId, text: msg, parse_mode: 'HTML', disable_web_page_preview: true };
          if (cfg.webUrl && /^https?:\/\//i.test(cfg.webUrl)) {
            pl.reply_markup = { inline_keyboard: [[{ text: '🌐 Vào Website TUNG METSI', url: cfg.webUrl }]] };
          }
          tgApi(cfg.token, 'sendMessage', pl).catch(() => {});
        }
        return json(res, 200, { ok: true, user: view, granted1h }, req);
      }
      if (p === '/api/auth/telegram-link-token' && req.method === 'POST') {
        const cfg = activeTgBot();
        const tok = makeTgLinkToken(us.user.username);
        const link = cfg.username ? ('https://t.me/' + encodeURIComponent(cfg.username) + '?start=' + tok) : '';
        return json(res, 200, { ok: true, token: tok, botUsername: cfg.username, botLink: link }, req);
      }
      if (p === '/api/auth/me' && req.method === 'GET') {
        return json(res, 200, { ok: true, user: safeUserView(us.user, req) }, req);
      }
      if (p === '/api/auth/profile' && req.method === 'POST') {
        return json(res, 403, { ok: false, error: 'profile-locked' }, req);
      }
      if (p === '/api/auth/security-audit' && req.method === 'GET') {
        const view = safeUserView(us.user, req);
        return json(res, 200, {
          ok: true,
          audit: {
            uid6: view.uid6,
            uidHash: view.uid,
            sessionFingerprint: sha256(us.token).slice(0, 24).toUpperCase(),
            integrityMd5: view.integrityMd5,
            integritySig: view.integritySig,
            passwordAlgo: 'scrypt (N=16384, 64B)',
            cookiePolicy: 'HttpOnly; SameSite=Lax',
            loginHistory: view.loginHistory
          }
        }, req);
      }
      if (p === '/api/auth/bind-key' && req.method === 'POST') {
        const key = String(body.key || '').trim().toUpperCase();
        const info = parseKey(key);
        if (!info || !info.valid) return json(res, 400, { ok: false, error: 'invalid-key' }, req);
        const issued = readIssuedKeys();
        const rec = issued.find((r) => String(r.key || '').toUpperCase() === key);
        if (rec && (rec.deviceId || rec.boundUser) && rec.boundUser !== us.user.username) {
          return json(res, 403, { ok: false, error: 'key-already-used' }, req);
        }
        if (rec) {
          rec.boundUser = us.user.username;
          rec.deviceId = 'USER:' + us.user.username.toUpperCase();
          rec.boundAt = Date.now();
          writeIssuedKeys(issued);
        }
        const users = readUsers();
        const u = users.find((x) => x.username === us.user.username);
        if (u) {
          u.planCode = info.planCode;
          u.expiresAt = info.exp;
          u.key = key;
          writeUsers(users);
          return json(res, 200, { ok: true, user: safeUserView(u) }, req);
        }
        return json(res, 404, { ok: false, error: 'user-not-found' }, req);
      }
      if (p === '/api/auth/change-password' && req.method === 'POST') {
        const oldPw = String(body.oldPassword || '');
        const newPw = String(body.newPassword || '');
        if (newPw.length < 8 || newPw.length > 128) return json(res, 400, { ok: false, error: 'invalid-password' }, req);
        const users = readUsers();
        const u = users.find((x) => x.username === us.user.username);
        if (!u || !verifyPassword(oldPw, u)) return json(res, 401, { ok: false, error: 'wrong-password' }, req);
        const pwHash = hashPassword(newPw);
        u.salt = pwHash.salt; u.hash = pwHash.hash;
        writeUsers(users);
        userSessions.delete(us.token);
        const newTok = crypto.randomBytes(32).toString('hex');
        userSessions.set(newTok, { username: u.username, expires: Date.now() + USER_SESSION_MS });
        setUserCookie(req, res, newTok, false);
        return json(res, 200, { ok: true, rotated: true }, req);
      }
      return json(res, 404, { ok: false, error: 'khong-co-endpoint' }, req);
    }

    /* --- key: signed and verified only on server; never expose KEY_SECRET to browser --- */
    if (p === '/api/key/check') {
      if (req.method !== 'POST' || !rateAllowed(req, 'key-check', 24, 60 * 1000)) return json(res, 429, { ok: false, error: 'too-many-requests' }, req);
      const key = String(body.key || '').trim().toUpperCase();
      const info = parseKey(key);
      if (!info || !info.valid) return json(res, 400, { ok: false, error: secretReady() ? 'key-khong-hop-le' : 'secret-not-configured' }, req);
      // Bind the first successful activation to this browser installation ID.
      // This is not a hardware fingerprint; clearing browser storage can create a new ID,
      // but the server-side binding then correctly rejects the reactivation.
      const deviceId = String(body.device_id || '').trim().toUpperCase();
      if (!/^[A-Z0-9-]{12,80}$/.test(deviceId)) return json(res, 400, { ok: false, error: 'device-id-khong-hop-le' }, req);
      const issued = readIssuedKeys();
      let record = issued.find((row) => String(row.key || '').toUpperCase() === key);
      if (!record && info.opaque) return json(res, 400, { ok: false, error: 'key-khong-hop-le' }, req);
      if (!record) {
        record = { key, createdAt: Date.now(), expiresAt: info.exp, note: 'Key cũ đã kích hoạt' };
        issued.push(record);
      }
      if (record.deviceId && record.deviceId !== deviceId) return json(res, 403, { ok: false, error: 'key-bi-khoa' }, req);
      if (!record.deviceId) {
        record.deviceId = deviceId;
        record.boundAt = Date.now();
        writeIssuedKeys(issued);
      }
      const plans = { '0': ['DÙNG THỬ', '#8b93a7'], '1': ['GÓI THÁNG', '#2edeb0'], '2': ['GÓI QUÝ', '#7c9cff'], '3': ['GÓI NĂM', '#f6c453'], '9': ['NỘI BỘ', '#ff5f7e'] };
      const plan = plans[info.planCode] || plans['1'];
      return json(res, 200, { ok: true, planCode: info.planCode, plan: plan[0], color: plan[1], exp: info.exp, valid: true }, req);
    }

    /* --- admin: HttpOnly session cookie, POST body, same-origin checks --- */
    if (p.startsWith('/api/admin/')) {
      if (p === '/api/admin/login' && req.method === 'POST') {
        if (!rateAllowed(req, 'login', 10, 15 * 60 * 1000)) return json(res, 429, { ok: false, error: 'too-many-requests' }, req);
        const pass = String(body.password || '');
        if (!passwordMatches(pass)) { recordFailedLogin(req); return json(res, 401, { ok: false, error: 'sai-mat-khau' }, req); }
        const token = crypto.randomBytes(32).toString('hex');
        adminSessions.set(token, { created: Date.now(), expires: Date.now() + ADMIN_SESSION_MS });
        setAdminCookie(req, res, token, false);
        return json(res, 200, { ok: true, expiresIn: ADMIN_SESSION_MS }, req);
      }
      const session = getAdminSession(req);
      if (!session) return json(res, 401, { ok: false, error: 'unauthorized' }, req);
      if (req.method === 'POST' && !sameOrigin(req)) return json(res, 403, { ok: false, error: 'forbidden-origin' }, req);
      if (p === '/api/admin/me' && req.method === 'GET') return json(res, 200, { ok: true }, req);
      if (p === '/api/admin/logout' && req.method === 'POST') {
        adminSessions.delete(session.token); setAdminCookie(req, res, '', true);
        return json(res, 200, { ok: true }, req);
      }
      if (p === '/api/admin/summary' && req.method === 'GET') {
        const games = Object.keys(GAMES).filter((g) => Object.keys(GAMES[g].feeds).length).map((g) => {
          const modes = Object.keys(GAMES[g].feeds).map((m) => {
            const st = loadStore(g, m);
            return { mode: m, sessions: st.sessions.length, ...summarise(st, 200) };
          });
          return { game: g, modes };
        });
        return json(res, 200, { ok: true, games }, req);
      }
      if (p === '/api/admin/history' && req.method === 'GET') {
        const game = String(q.game || 'lc79'), mode = String(q.mode || 'tx');
        const limit = Math.min(200, Math.max(1, parseInt(q.limit || '200', 10) || 200));
        const g = GAMES[game];
        if (!g || !g.feeds || !g.feeds[mode]) return json(res, 400, { ok: false, error: 'game-khong-ho-tro' }, req);
        return json(res, 200, { ok: true, game, mode, stats: summarise(loadStore(game, mode), 200), history: historyPayload(game, mode, limit) }, req);
      }
      if (p === '/api/admin/keys' && req.method === 'GET') return json(res, 200, { ok: true, keys: readIssuedKeys() }, req);
      if (p === '/api/admin/gen' && req.method === 'POST') {
        if (!secretReady()) return json(res, 503, { ok: false, error: 'secret-not-configured' }, req);
        const days = Math.min(3650, Math.max(1, parseInt(body.days || '30', 10) || 30));
        const qty = Math.min(50, Math.max(1, parseInt(body.qty || '1', 10) || 1));
        const note = String(body.note || '').trim().slice(0, 100);
        const rows = [];
        const planCode = days >= 365 ? '3' : days >= 90 ? '2' : '1';
        for (let i = 0; i < qty; i++) {
          const key = makeKey();
          const expires = new Date();
          expires.setDate(expires.getDate() + days);
          expires.setHours(23, 59, 59, 999);
          rows.push({ key, planCode, days, note, createdAt: Date.now(), expiresAt: expires.toISOString() });
        }
        const all = readIssuedKeys().concat(rows); writeIssuedKeys(all);
        return json(res, 200, { ok: true, keys: rows }, req);
      }
      if (p === '/api/admin/games' && req.method === 'GET') {
        return json(res, 200, { ok: true, games: publicGames(true) }, req);
      }
      if (p === '/api/admin/set-game' && req.method === 'POST') {
        const id = String(body.game || ''), play = String(body.play || '').trim();
        if (!GAMES[id]) return json(res, 400, { ok: false, error: 'sai-san' }, req);
        if (play && (!/^https:\/\//i.test(play) || play.length > 500)) return json(res, 400, { ok: false, error: 'url-khong-hop-le' }, req);
        const ov = readGameOverrides(); ov[id] = ov[id] || {};
        if (body.play !== undefined) ov[id].play = play;
        if (body.badge !== undefined) ov[id].badge = ['hot', 'new'].includes(String(body.badge)) ? String(body.badge) : '';
        if (body.maintenance !== undefined) ov[id].maintenance = !!body.maintenance;
        if (body.hidden !== undefined) ov[id].hidden = !!body.hidden;
        writeGameOverrides(ov);
        return json(res, 200, { ok: true, games: publicGames(true) }, req);
      }
      if (p === '/api/admin/password' && req.method === 'POST') {
        const password = String(body.password || '');
        if (password.length < 12 || password.length > 200) return json(res, 400, { ok: false, error: 'password-too-short' }, req);
        const salt = crypto.randomBytes(16);
        const hash = crypto.scryptSync(password, salt, 64);
        fs.writeFileSync(adminAuthFile(), JSON.stringify({ salt: salt.toString('hex'), hash: hash.toString('hex'), updatedAt: Date.now() }), { mode: 0o600 });
        return json(res, 200, { ok: true }, req);
      }
      if (p === '/api/admin/refresh-all' && req.method === 'POST') {
        const jobs = [];
        Object.keys(GAMES).forEach((g) => Object.keys(GAMES[g].feeds || {}).forEach((m) => {
          jobs.push(refreshFeed(g, m, true).catch(() => null));
        }));
        await Promise.all(jobs);
        return json(res, 200, { ok: true, refreshedAt: Date.now() }, req);
      }
      if (p === '/api/admin/backtest' && req.method === 'GET') {
        const game = String(q.game || 'lc79'), mode = String(q.mode || 'md5');
        const g = GAMES[game];
        if (!g || !g.feeds || !g.feeds[mode]) return json(res, 400, { ok: false, error: 'game-khong-ho-tro' }, req);
        const st = loadStore(game, mode);
        const bt = Engine.backtest(st.sessions, { game, mode });
        return json(res, 200, { ok: true, game, mode, sessionsCount: st.sessions.length, backtest: bt }, req);
      }
      if (p === '/api/admin/clear-history' && req.method === 'POST') {
        const game = String(body.game || ''), mode = String(body.mode || '');
        const g = GAMES[game];
        if (!g || !g.feeds || !g.feeds[mode]) return json(res, 400, { ok: false, error: 'game-khong-ho-tro' }, req);
        const st = loadStore(game, mode);
        st.preds = [];
        saveStore(game, mode, st);
        return json(res, 200, { ok: true }, req);
      }
      if (p === '/api/admin/key-action' && req.method === 'POST') {
        const key = String(body.key || '').trim().toUpperCase();
        const action = String(body.action || '').trim();
        const issued = readIssuedKeys();
        const idx = issued.findIndex((r) => String(r.key || '').toUpperCase() === key);
        if (idx < 0) return json(res, 404, { ok: false, error: 'key-not-found' }, req);
        if (action === 'delete') {
          issued.splice(idx, 1);
        } else if (action === 'reset-device') {
          delete issued[idx].deviceId;
          delete issued[idx].boundAt;
        } else if (action === 'toggle-block') {
          issued[idx].blocked = !issued[idx].blocked;
        } else if (action === 'extend') {
          const addDays = Math.min(3650, Math.max(1, parseInt(body.days || '30', 10) || 30));
          const curExp = new Date(issued[idx].expiresAt || Date.now());
          const base = curExp.getTime() > Date.now() ? curExp : new Date();
          base.setDate(base.getDate() + addDays);
          issued[idx].expiresAt = base.toISOString();
        } else {
          return json(res, 400, { ok: false, error: 'invalid-action' }, req);
        }
        writeIssuedKeys(issued);
        return json(res, 200, { ok: true, keys: issued }, req);
      }
      if (p === '/api/admin/orders' && req.method === 'GET') {
        return json(res, 200, { ok: true, bank: readBankConfig(), orders: readOrders().slice().reverse(), bdsd: bdsdStatus }, req);
      }
      if (p === '/api/admin/set-bank' && req.method === 'POST') {
        const bankId = String(body.bankId || '').trim().toUpperCase().slice(0, 20);
        const accountNo = String(body.accountNo || '').trim().slice(0, 30);
        const accountName = String(body.accountName || '').trim().toUpperCase().slice(0, 60);
        if (!bankId || !accountNo || !accountName) return json(res, 400, { ok: false, error: 'missing-bank-fields' }, req);
        const cfg = { bankId, accountNo, accountName };
        writeBankConfig(cfg);
        return json(res, 200, { ok: true, bank: cfg }, req);
      }
      if (p === '/api/admin/order-action' && req.method === 'POST') {
        const orderId = String(body.orderId || '');
        const action = String(body.action || '');
        const orders = readOrders();
        const ord = orders.find((o) => o.id === orderId);
        if (!ord || ord.status !== 'pending') return json(res, 404, { ok: false, error: 'order-not-pending' }, req);
        if (action === 'approve') {
          const users = readUsers();
          const u = users.find((x) => x.username === ord.username);
          if (!u) return json(res, 404, { ok: false, error: 'user-not-found' }, req);
          u.walletBalance = Math.round(Number(u.walletBalance || 0)) + Math.round(Number(ord.amount || 0));
          u.totalDeposited = Math.round(Number(u.totalDeposited || 0)) + Math.round(Number(ord.amount || 0));
          writeUsers(users);
          ord.status = 'approved';
          ord.approvedAt = Date.now();
          writeOrders(orders);
          const notifs = readNotifs();
          notifs.push({ id: 'dep-' + Date.now(), title: 'Nạp tiền thành công', message: 'Tài khoản @' + u.username + ' đã được cộng +' + Number(ord.amount).toLocaleString('vi-VN') + 'đ.', level: 'success', createdAt: Date.now() });
          writeNotifs(notifs);
          broadcastDepositSuccess(u, ord, Number(ord.amount || 0), 'Bank (Admin duyệt)').catch(() => {});
        } else if (action === 'reject') {
          ord.status = 'rejected';
          writeOrders(orders);
        } else {
          return json(res, 400, { ok: false, error: 'invalid-action' }, req);
        }
        return json(res, 200, { ok: true, orders: orders.slice().reverse() }, req);
      }
      if (p === '/api/admin/devices' && req.method === 'GET') {
        const reg = readDeviceRegistry();
        const list = Object.keys(reg.devices).map((id) => {
          const d = reg.devices[id];
          return {
            id, accounts: d.accounts || [], maxAccounts: Number(d.maxAccounts || 3),
            trialGranted: !!d.trialGranted, tgTrialGranted: !!d.tgTrialGranted,
            blocked: !!d.blocked, lastIp: d.lastIp || '', createdAt: d.createdAt || 0
          };
        });
        return json(res, 200, { ok: true, devices: list }, req);
      }
      if (p === '/api/admin/device-action' && req.method === 'POST') {
        const id = String(body.id || '').trim();
        const action = String(body.action || '').trim();
        const reg = readDeviceRegistry();
        const d = reg.devices[id];
        if (!d) return json(res, 404, { ok: false, error: 'device-not-found' }, req);
        if (action === 'unlock-limit') {
          d.blocked = false;
          d.maxAccounts = Math.max(Number(d.maxAccounts || 3), (d.accounts || []).length) + 3;
        } else if (action === 'toggle-block') {
          d.blocked = !d.blocked;
        } else if (action === 'reset-trial') {
          d.trialGranted = false;
          d.tgTrialGranted = false;
          if (d.lastIp && reg.ips[d.lastIp]) {
            reg.ips[d.lastIp].trialGranted = false;
            reg.ips[d.lastIp].tgTrialGranted = false;
          }
        } else {
          return json(res, 400, { ok: false, error: 'invalid-action' }, req);
        }
        reg.devices[id] = d;
        writeDeviceRegistry(reg);
        return json(res, 200, { ok: true, device: d }, req);
      }
      if (p === '/api/admin/users' && req.method === 'GET') {
        const list = readUsers().map((u) => Object.assign(safeUserView(u), {
          key: u.key || null, createdAt: u.createdAt || 0, lastLoginAt: u.lastLoginAt || 0
        }));
        return json(res, 200, { ok: true, users: list }, req);
      }
      if (p === '/api/admin/user-action' && req.method === 'POST') {
        const username = String(body.username || '').trim().toLowerCase();
        const action = String(body.action || '').trim();
        const users = readUsers();
        const idx = users.findIndex((u) => u.username === username);
        if (idx < 0) return json(res, 404, { ok: false, error: 'user-not-found' }, req);
        let tempPassword = null;
        if (action === 'delete') {
          users.splice(idx, 1);
        } else if (action === 'toggle-block') {
          users[idx].blocked = !users[idx].blocked;
        } else if (action === 'extend') {
          const addDays = Math.min(3650, Math.max(1, parseInt(body.days || '30', 10) || 30));
          const cur = users[idx].expiresAt ? new Date(users[idx].expiresAt).getTime() : 0;
          const base = new Date(cur > Date.now() ? cur : Date.now());
          base.setDate(base.getDate() + addDays);
          users[idx].expiresAt = base.toISOString();
        } else if (action === 'add-balance' || action === 'sub-balance') {
          const amt = Math.min(100000000, Math.max(1000, Math.round(Number(body.amount || 0))));
          const cur = Math.round(Number(users[idx].walletBalance || 0));
          users[idx].walletBalance = action === 'add-balance' ? (cur + amt) : Math.max(0, cur - amt);
        } else if (action === 'reset-password') {
          tempPassword = makeKey().slice(0, 10);
          const pwHash = hashPassword(tempPassword);
          users[idx].salt = pwHash.salt; users[idx].hash = pwHash.hash;
        } else {
          return json(res, 400, { ok: false, error: 'invalid-action' }, req);
        }
        writeUsers(users);
        return json(res, 200, { ok: true, tempPassword }, req);
      }
      if (p === '/api/admin/notify' && req.method === 'POST') {
        const title = String(body.title || '').trim().slice(0, 80);
        const message = String(body.message || '').trim().slice(0, 320);
        const level = ['info', 'success', 'warn'].includes(body.level) ? body.level : 'info';
        if (!title || !message) return json(res, 400, { ok: false, error: 'missing-fields' }, req);
        const list = readNotifs();
        list.push({ id: 'n-' + Date.now(), title, message, level, createdAt: Date.now() });
        writeNotifs(list);
        return json(res, 200, { ok: true, notifications: list.slice().reverse() }, req);
      }
      if (p === '/api/admin/notify-delete' && req.method === 'POST') {
        const id = String(body.id || '');
        const list = readNotifs().filter((n) => n.id !== id);
        writeNotifs(list);
        return json(res, 200, { ok: true, notifications: list.slice().reverse() }, req);
      }
      if (p === '/api/admin/site-config' && req.method === 'GET') {
        const scView = Object.assign({}, readSiteConfig());
        if (scView.tgBotToken) scView.tgBotToken = '••••••' + scView.tgBotToken.slice(-6);
        return json(res, 200, { ok: true, site: scView, packages: getPackages() }, req);
      }
      if (p === '/api/admin/site-config' && req.method === 'POST') {
        const cur = readSiteConfig();
        if (body.support != null) cur.support = String(body.support).trim().slice(0, 50) || cur.support;
        if (body.supportUrl != null) cur.supportUrl = String(body.supportUrl).trim().slice(0, 180) || cur.supportUrl;
        if (body.tickerText != null) cur.tickerText = String(body.tickerText).trim().slice(0, 220) || cur.tickerText;
        if (body.contactEmail != null) cur.contactEmail = String(body.contactEmail).trim().slice(0, 80) || cur.contactEmail;
        if (body.contactAddress != null) cur.contactAddress = String(body.contactAddress).trim().slice(0, 160) || cur.contactAddress;
        if (body.tgBotToken != null && !String(body.tgBotToken).startsWith('••••••')) cur.tgBotToken = String(body.tgBotToken).trim().slice(0, 120);
        if (body.tgBotUsername != null) cur.tgBotUsername = String(body.tgBotUsername).trim().replace(/^@/, '').slice(0, 64);
        if (body.tgAdminChatId != null) cur.tgAdminChatId = String(body.tgAdminChatId).trim().slice(0, 40);
        if (body.webUrl != null) cur.webUrl = String(body.webUrl).trim().slice(0, 180);
        if (body.notifyChatIds != null) cur.notifyChatIds = String(body.notifyChatIds).trim().slice(0, 500);
        if (body.notifyChannelUrl != null) cur.notifyChannelUrl = String(body.notifyChannelUrl).trim().slice(0, 180);
        if (body.notifyOnVisit != null) cur.notifyOnVisit = !!body.notifyOnVisit;
        if (body.notifyOnRegister != null) cur.notifyOnRegister = !!body.notifyOnRegister;
        if (body.pkgPrices && typeof body.pkgPrices === 'object') {
          cur.pkgPrices = Object.assign({}, cur.pkgPrices || {});
          ['1d', '3d', '30d', 'lifetime'].forEach((pid) => {
            const v = Number(body.pkgPrices[pid]);
            if (Number.isFinite(v) && v >= 1000 && v <= 50000000) cur.pkgPrices[pid] = Math.round(v);
          });
        }
        writeSiteConfig(cur);
        return json(res, 200, { ok: true, site: cur, packages: getPackages() }, req);
      }
      if (p === '/api/admin/autobets' && req.method === 'GET') {
        const list = Array.from(autoBetSessions.values()).map((s) => ({
          id: s.id.slice(0, 12),
          nickname: s.nickname || '—',
          balance: Number(s.balance || 0),
          profit: Number(s.profit || 0),
          loggedIn: !!s.loggedIn,
          connected: !!(s.socket && s.socket.connected),
          autoEnabled: !!s.autoEnabled,
          status: s.status,
          totalBets: Number(s.totalBets || 0),
          winBets: Number(s.winBets || 0),
          loseBets: Number(s.loseBets || 0),
          lastEventAt: s.lastEventAt || 0
        }));
        return json(res, 200, { ok: true, sessions: list }, req);
      }
      return json(res, 404, { ok: false, error: 'khong-co' }, req);
    }

    if (p.startsWith('/api/')) return json(res, 404, { error: 'khong-co-endpoint' }, req);
    return serveStatic(req, res, p);
  } catch (e) {
    return json(res, 500, { ok: false, error: 'server-error' }, req);
  }
});

/* ---------------- boot ---------------- */
process.on('uncaughtException', () => { process.exitCode = 1; });
process.on('SIGTERM', () => { for (const s of autoBetSessions.values()) closeAutoBetSession(s); process.exit(0); });
process.on('SIGINT', () => { for (const s of autoBetSessions.values()) closeAutoBetSession(s); process.exit(0); });
process.on('unhandledRejection', () => { /* no request secrets or personal data are logged */ });

server.maxConnections = 500;
server.requestTimeout = 25000;
server.headersTimeout = 15000;
server.keepAliveTimeout = 10000;

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of userSessions) if (v.expires < now) userSessions.delete(k);
  for (const [k, v] of adminSessions) if (v.expires < now) adminSessions.delete(k);
  for (const [k, v] of blockedUntil) if (v < now) blockedUntil.delete(k);
  for (const [k, v] of otpStore) if (v.expires < now) otpStore.delete(k);
  for (const [k, v] of linkOtpStore) if (v.expires < now) linkOtpStore.delete(k);
  for (const [k, v] of autoBetSessions) {
    if (!v.autoEnabled && !v.connected && now - (v.touchedAt || 0) > 24 * 60 * 60 * 1000) {
      autoBetSessions.delete(k);
    }
  }
}, 10 * 60 * 1000).unref();

async function startBdsdUserbot() {
  const apiId = parseInt(process.env.TG_API_ID || '0', 10);
  const apiHash = String(process.env.TG_API_HASH || '').trim();
  const sessionStr = String(process.env.TG_USER_SESSION || '').trim();
  bdsdStatus.configured = !!(apiId && apiHash && sessionStr && TG_BDSD_CHAT_ID);
  if (!bdsdStatus.configured) {
    bdsdStatus.lastError = 'missing-env (TG_API_ID / TG_API_HASH / TG_USER_SESSION)';
    return;
  }
  let TelegramClient, StringSession, NewMessage;
  try {
    ({ TelegramClient } = require('telegram'));
    ({ StringSession } = require('telegram/sessions'));
    ({ NewMessage } = require('telegram/events'));
  } catch (e) {
    bdsdStatus.lastError = 'telegram-package-missing';
    return;
  }
  try {
    const client = new TelegramClient(new StringSession(sessionStr), apiId, apiHash, { connectionRetries: 8 });
    client.setLogLevel('none');
    await client.connect();
    const authorized = await client.checkAuthorization().catch(() => true);
    if (!authorized) {
      bdsdStatus.connected = false;
      bdsdStatus.lastError = 'session-unauthorized';
      sendTelegramAdmin('⚠️ Userbot BDSD: TG_USER_SESSION hết hạn hoặc chưa đăng nhập. Hãy tạo lại session!').catch(() => {});
      return;
    }
    const me = await client.getMe().catch(() => null);
    bdsdStatus.connected = true;
    bdsdStatus.lastError = null;
    bdsdStatus.username = me ? (me.username || me.phone || String(me.id || 'OK')) : 'OK';

    let targetEntity = TG_BDSD_CHAT_ID;
    try {
      const dialogs = await client.getDialogs({ limit: 100 });
      const found = dialogs.find((d) => String(d.id || '') === TG_BDSD_CHAT_ID || (d.entity && d.entity.id && ('-100' + String(d.entity.id)) === TG_BDSD_CHAT_ID));
      if (found && found.inputEntity) targetEntity = found.inputEntity;
      else targetEntity = await client.getInputEntity(TG_BDSD_CHAT_ID).catch(() => TG_BDSD_CHAT_ID);
    } catch (e) {}

    sendTelegramAdmin('✅ Userbot BDSD đã kết nối (@' + bdsdStatus.username + ') và đang đọc nhóm ' + TG_BDSD_CHAT_ID).catch(() => {});

    const handleIncomingMsg = async (msg) => {
      const text = String((msg && (msg.message || msg.text)) || '').trim();
      if (!text) return;
      const msgTimeMs = msg.date ? Number(msg.date) * 1000 : Date.now();
      if (Date.now() - msgTimeMs > 15 * 60 * 1000) return; // ignore old messages > 15 min
      bdsdStatus.lastMsgAt = msgTimeMs;
      bdsdStatus.lastMsgPreview = text.slice(0, 90);
      await processBdsdText(text, { chatId: TG_BDSD_CHAT_ID, messageId: String(msg.id || msgTimeMs) });
    };

    client.addEventHandler(async (event) => {
      try {
        const msg = event && event.message;
        if (!msg) return;
        const rawChat = event.chatId != null ? String(event.chatId) : '';
        const chId = msg.peerId && msg.peerId.channelId ? ('-100' + String(msg.peerId.channelId)) : '';
        if (rawChat !== TG_BDSD_CHAT_ID && chId !== TG_BDSD_CHAT_ID) return;
        await handleIncomingMsg(msg);
      } catch (e) {}
    }, new NewMessage({}));

    // Reliable 3s polling fallback for supergroups / Render wakeups
    const pollGroup = async () => {
      try {
        bdsdStatus.lastPollAt = Date.now();
        const msgs = await client.getMessages(targetEntity, { limit: 10 });
        if (Array.isArray(msgs)) {
          for (const m of msgs.slice().reverse()) {
            await handleIncomingMsg(m);
          }
        }
        bdsdStatus.connected = true;
        bdsdStatus.lastError = null;
      } catch (e) {
        bdsdStatus.lastError = String((e && e.message) || e).slice(0, 120);
      } finally {
        setTimeout(pollGroup, 3000);
      }
    };
    setTimeout(pollGroup, 1500);
  } catch (e) {
    bdsdStatus.connected = false;
    bdsdStatus.lastError = String((e && e.message) || e).slice(0, 140);
    setTimeout(startBdsdUserbot, 15000);
  }
}

setInterval(() => {
  const now = Date.now();
  for (const s of autoBetSessions.values()) {
    if (s.loggedIn && s.connected && now - (s.lastBalanceSyncAt || 0) >= 4000) {
      refreshAutoBetBalance(s, null).catch(() => {});
    }
  }
}, 2500).unref();

startTelegramBotWorker();
startBdsdUserbot();
server.listen(PORT, () => {
  // No request, key, password, or user activity logs are emitted.

  const warm = async () => {
    const jobs = [];
    // Hydrate and backfill each isolated game/mode before waiting on slow external hosts.
    for (const g of Object.keys(GAMES)) {
      for (const m of Object.keys(GAMES[g].feeds || {})) {
        try { backfill(g, m); } catch (e) { /* keep startup quiet; admin status shows source health */ }
        jobs.push(refreshFeed(g, m, true).catch(() => null));
      }
    }
    await Promise.all(jobs);
  };
  setTimeout(warm, 800);
  setInterval(tick, Math.min(POLL_MS, 5000)).unref();
});
