/**
 * Employee-ID + OTP authentication.
 *
 * Flow:  POST /api/auth/send-otp    { employeeId }        -> OTP delivered by the upstream API
 *        POST /api/auth/verify-otp  { employeeId, otp }   -> signed httpOnly session cookie
 *        GET  /api/auth/me                                -> { employeeId } or 401
 *        POST /api/auth/logout
 *
 * The OTP itself is issued and checked by the upstream OTP API — this server never sees or
 * stores one. The two functions marked ADAPTER below are the ONLY place that knows the
 * upstream's URL, request shape and response shape; fill them in once the API is available.
 *
 * Config (environment):
 *   AUTH_ENABLED=1            set 0 to switch the login gate off (local development)
 *   AUTH_API_URL=<base url>   upstream OTP API base, e.g. https://api.example.com
 *   AUTH_API_KEY=<secret>     optional credential the upstream expects
 *   AUTH_MOCK=1               DEV ONLY: no upstream; any valid employee ID, OTP is 123456
 *   SESSION_SECRET=<random>   signs the session cookie (required in production)
 *   SESSION_HOURS=12          session lifetime
 */
'use strict';

const crypto = require('crypto');

const ENABLED = !/^(0|false|no)$/i.test(process.env.AUTH_ENABLED || '1');
const API_URL = (process.env.AUTH_API_URL || '').replace(/\/+$/, '');
const API_KEY = process.env.AUTH_API_KEY || '';
const MOCK = /^(1|true|yes)$/i.test(process.env.AUTH_MOCK || '');
const SESSION_HOURS = Number(process.env.SESSION_HOURS || 12);
const COOKIE = 'oi_session';

let SECRET = process.env.SESSION_SECRET || '';
if (!SECRET) {
  // Sessions then die on restart, which is acceptable for dev and loudly visible in prod.
  SECRET = crypto.randomBytes(32).toString('hex');
  if (ENABLED) console.warn('[auth] SESSION_SECRET not set — using a random one; sessions reset on restart.');
}

const EMP_ID_RE = /^[A-Za-z0-9_-]{3,20}$/;
const OTP_RE = /^\d{4,8}$/;

/* ------------------------------------------------------------------ ADAPTER (fill in) */
/** Ask the upstream to send an OTP to the employee. Throw Error(message) on failure. */
async function sendOtp(employeeId) {
  if (MOCK) { console.log(`[auth:mock] OTP for ${employeeId} is 123456`); return; }
  if (!API_URL) throw httpError(501, 'OTP service is not configured (set AUTH_API_URL).');
  // TODO: replace with the real endpoint/payload once the API spec is shared.
  const r = await fetch(`${API_URL}/send-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(API_KEY && { Authorization: `Bearer ${API_KEY}` }) },
    body: JSON.stringify({ employeeId })
  });
  if (!r.ok) throw httpError(r.status === 404 ? 404 : 502, await upstreamMessage(r, 'Could not send OTP.'));
}

/** Return true if the upstream accepts this OTP for this employee. */
async function verifyOtp(employeeId, otp) {
  if (MOCK) return otp === '123456';
  if (!API_URL) throw httpError(501, 'OTP service is not configured (set AUTH_API_URL).');
  // TODO: replace with the real endpoint/payload/success check once the API spec is shared.
  const r = await fetch(`${API_URL}/verify-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(API_KEY && { Authorization: `Bearer ${API_KEY}` }) },
    body: JSON.stringify({ employeeId, otp })
  });
  if (r.status === 400 || r.status === 401 || r.status === 403) return false;
  if (!r.ok) throw httpError(502, await upstreamMessage(r, 'OTP verification failed.'));
  return true;
}
/* --------------------------------------------------------------------------------- */

function httpError(status, message) { return Object.assign(new Error(message), { status }); }
async function upstreamMessage(r, fallback) {
  try { const j = await r.json(); return j.message || j.error || fallback; } catch { return fallback; }
}

/* ---------------------------------------------------------------- signed session cookie */
const b64 = b => Buffer.from(b).toString('base64url');
const sign = s => crypto.createHmac('sha256', SECRET).update(s).digest('base64url');

function issueToken(employeeId) {
  const body = b64(JSON.stringify({ e: employeeId, x: Date.now() + SESSION_HOURS * 3600e3 }));
  return `${body}.${sign(body)}`;
}

function readSession(req) {
  const m = (req.headers.cookie || '').split(/;\s*/).find(c => c.startsWith(COOKIE + '='));
  if (!m) return null;
  const [body, sig] = decodeURIComponent(m.slice(COOKIE.length + 1)).split('.');
  if (!body || !sig) return null;
  const want = Buffer.from(sign(body)), got = Buffer.from(sig);
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    return p.x > Date.now() ? { employeeId: p.e } : null;
  } catch { return null; }
}

function setCookie(req, res, value, maxAgeSec) {
  const secure = req.secure || req.get('X-Forwarded-Proto') === 'https';
  res.append('Set-Cookie',
    `${COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure ? '; Secure' : ''}`);
}

/* -------------------------------------------------------------------------- throttling */
// In-memory, per employee ID and per IP. Enough to stop OTP guessing on a single instance.
const hits = new Map();
function throttled(key, max, windowMs) {
  const now = Date.now();
  const arr = (hits.get(key) || []).filter(t => now - t < windowMs);
  if (arr.length >= max) { hits.set(key, arr); return true; }
  arr.push(now); hits.set(key, arr); return false;
}
setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (!v.some(t => now - t < 900e3)) hits.delete(k); }, 600e3).unref();

/* ------------------------------------------------------------------------------ wiring */
function mount(app, express) {
  const json = express.json({ limit: '2kb' });
  const wrap = fn => (req, res) => fn(req, res).catch(e =>
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Authentication service error.' }));

  app.post('/api/auth/send-otp', json, wrap(async (req, res) => {
    const id = String((req.body || {}).employeeId || '').trim();
    if (!EMP_ID_RE.test(id)) return res.status(400).json({ error: 'Enter a valid employee ID.' });
    if (throttled(`send:${id.toLowerCase()}`, 3, 600e3) || throttled(`sendip:${req.ip}`, 20, 600e3)) {
      return res.status(429).json({ error: 'Too many OTP requests. Try again in a few minutes.' });
    }
    await sendOtp(id);
    res.json({ ok: true });
  }));

  app.post('/api/auth/verify-otp', json, wrap(async (req, res) => {
    const id = String((req.body || {}).employeeId || '').trim();
    const otp = String((req.body || {}).otp || '').trim();
    if (!EMP_ID_RE.test(id) || !OTP_RE.test(otp)) return res.status(400).json({ error: 'Enter your employee ID and the OTP.' });
    if (throttled(`verify:${id.toLowerCase()}`, 5, 600e3) || throttled(`verifyip:${req.ip}`, 30, 600e3)) {
      return res.status(429).json({ error: 'Too many attempts. Request a new OTP in a few minutes.' });
    }
    if (!(await verifyOtp(id, otp))) return res.status(401).json({ error: 'Incorrect or expired OTP.' });
    setCookie(req, res, issueToken(id), SESSION_HOURS * 3600);
    res.json({ ok: true, employeeId: id });
  }));

  app.get('/api/auth/me', (req, res) => {
    const s = ENABLED ? readSession(req) : { employeeId: 'local' };
    res.set('Cache-Control', 'no-store');
    s ? res.json({ ...s, authEnabled: ENABLED }) : res.status(401).json({ error: 'Not signed in.' });
  });

  app.post('/api/auth/logout', (req, res) => { setCookie(req, res, '', 0); res.json({ ok: true }); });
}

/** Middleware: 401 unless a valid session cookie is present. */
function require_(req, res, next) {
  if (!ENABLED) return next();
  const s = readSession(req);
  if (!s) return res.status(401).json({ error: 'Sign in required.' });
  req.user = s;
  next();
}

module.exports = { mount, requireAuth: require_, ENABLED, MOCK };
