#!/usr/bin/env node
/**
 * OneInsure Business Profiling Dashboard — server.
 *
 * Serves the static UI from public/ and the dataset from data/dashboard-data.json, and
 * accepts a new tracker workbook over POST /api/upload. Uploads are cleaned with the same
 * pipeline the browser uses (public/js/core/transform.js), written atomically, and the
 * previous dataset is kept as a timestamped backup so a bad upload is one file-move away
 * from being undone.
 *
 * Config (environment):
 *   PORT=8080                 port to listen on
 *   HOST=0.0.0.0              interface to bind
 *   DATA_DIR=./data           where dashboard-data.json and backups/ live
 *   READ_ONLY=1               refuse uploads (viewer-only deployment)
 *   UPLOAD_TOKEN=<secret>     require `X-Upload-Token: <secret>` on uploads
 *   MAX_UPLOAD_MB=25          upload size ceiling
 *   TRUST_PROXY=1             honour X-Forwarded-* when behind nginx/ALB
 */
'use strict';

const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');

const { datasetFromBuffer } = require('../pipeline/build-dataset.js');
const auth = require('./auth.js');

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
const DATA_FILE = path.join(DATA_DIR, 'dashboard-data.json');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const READ_ONLY = /^(1|true|yes)$/i.test(process.env.READ_ONLY || '');
const UPLOAD_TOKEN = process.env.UPLOAD_TOKEN || '';
const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB || 25);

const app = express();
if (/^(1|true|yes)$/i.test(process.env.TRUST_PROXY || '')) app.set('trust proxy', true);
app.disable('x-powered-by');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024, files: 1 }
});

/* ------------------------------------------------------------------ dataset cache */
// The dataset is ~1.5 MB of JSON. Parsing it per request is pointless, so hold the raw
// string and serve it directly; it is only invalidated when an upload replaces the file.
let cache = { raw: null, mtimeMs: 0, meta: null };

function loadDataset() {
  if (!fs.existsSync(DATA_FILE)) { cache = { raw: null, mtimeMs: 0, meta: null }; return null; }
  const { mtimeMs } = fs.statSync(DATA_FILE);
  if (cache.raw && cache.mtimeMs === mtimeMs) return cache.raw;
  const raw = fs.readFileSync(DATA_FILE, 'utf8');
  let meta = null;
  try { meta = JSON.parse(raw).meta || null; } catch { /* served as-is; /api/meta reports the gap */ }
  cache = { raw, mtimeMs, meta };
  return raw;
}

function backupCurrent() {
  if (!fs.existsSync(DATA_FILE)) return null;
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dest = path.join(BACKUP_DIR, `dashboard-data.${stamp}.json`);
  fs.copyFileSync(DATA_FILE, dest);
  // Keep the ten most recent; older ones are just disk.
  const old = fs.readdirSync(BACKUP_DIR).filter(f => f.endsWith('.json')).sort().slice(0, -10);
  for (const f of old) fs.unlinkSync(path.join(BACKUP_DIR, f));
  return path.basename(dest);
}

function writeAtomic(file, contents) {
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, contents);
  fs.renameSync(tmp, file);               // atomic on the same filesystem
}

/* ------------------------------------------------------------------------- routes */
auth.mount(app, express);

app.get('/api/data', auth.requireAuth, (req, res) => {
  const raw = loadDataset();
  if (!raw) {
    return res.status(503).json({
      error: 'No dataset on the server yet.',
      hint: 'Run `npm run build-data -- <tracker.xlsx>`, or upload a workbook from the dashboard.'
    });
  }
  res.set('Cache-Control', 'no-store').type('application/json').send(raw);
});

app.get('/api/meta', auth.requireAuth, (req, res) => {
  loadDataset();
  res.json({
    hasData: Boolean(cache.raw),
    readOnly: READ_ONLY,
    uploadRequiresToken: Boolean(UPLOAD_TOKEN),
    maxUploadMb: MAX_UPLOAD_MB,
    dataset: cache.meta,
    updatedAt: cache.mtimeMs ? new Date(cache.mtimeMs).toISOString() : null
  });
});

app.get('/healthz', (req, res) => {
  const ok = Boolean(loadDataset());
  res.status(ok ? 200 : 503).json({ status: ok ? 'ok' : 'no-dataset', uptimeSec: Math.round(process.uptime()) });
});

app.post('/api/upload', auth.requireAuth, (req, res) => {
  if (READ_ONLY) return res.status(403).json({ error: 'This deployment is read-only (READ_ONLY is set).' });
  if (UPLOAD_TOKEN && req.get('X-Upload-Token') !== UPLOAD_TOKEN) {
    return res.status(401).json({ error: 'Missing or wrong X-Upload-Token.' });
  }
  upload.single('file')(req, res, err => {
    if (err) {
      const tooBig = err.code === 'LIMIT_FILE_SIZE';
      return res.status(tooBig ? 413 : 400)
        .json({ error: tooBig ? `File larger than ${MAX_UPLOAD_MB} MB.` : err.message });
    }
    if (!req.file) return res.status(400).json({ error: 'No file received (expected field "file").' });

    let ds;
    try {
      ds = datasetFromBuffer(req.file.buffer, { sourceName: req.file.originalname });
    } catch (e) {
      // A rejected workbook must not disturb what is already live.
      return res.status(422).json({ error: e.message });
    }

    try {
      const backup = backupCurrent();
      fs.mkdirSync(DATA_DIR, { recursive: true });
      writeAtomic(DATA_FILE, JSON.stringify(ds));
      cache = { raw: null, mtimeMs: 0, meta: null };   // force reload on next read
      loadDataset();
      console.log(`[upload] ${req.file.originalname} -> ${ds.rows.length} rows, ${ds.months.length} months` +
                  (backup ? ` (previous kept as ${backup})` : ''));
      res.json({ ok: true, rows: ds.rows.length, months: ds.months.length, meta: ds.meta, backup });
    } catch (e) {
      console.error('[upload] write failed:', e);
      res.status(500).json({ error: 'Cleaned the file but could not save it: ' + e.message });
    }
  });
});

/* ------------------------------------------------------------------------- static */
app.use(express.static(path.join(ROOT, 'public'), {
  index: 'index.html',
  setHeaders(res, filePath) {
    // Vendored libraries are version-pinned, so they can cache hard. App code must not:
    // a stale js/ file against a fresh dataset is the one failure mode worth preventing.
    if (/[\\/]vendor[\\/]/.test(filePath)) res.set('Cache-Control', 'public, max-age=31536000, immutable');
    else res.set('Cache-Control', 'no-cache');
  }
}));

app.use((req, res) => res.status(404).send('Not found'));

/* --------------------------------------------------------------------------- boot */
const server = app.listen(PORT, HOST, () => {
  const has = Boolean(loadDataset());
  console.log(`OneInsure dashboard  →  http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  console.log(`  data dir   ${DATA_DIR}`);
  console.log(`  dataset    ${has ? `${cache.meta?.rowsOut?.toLocaleString() ?? '?'} policies (built ${cache.meta?.builtAt ?? 'unknown'})` : 'NONE — run `npm run build-data -- <file.xlsx>`'}`);
  console.log(`  login      ${!auth.ENABLED ? 'DISABLED (AUTH_ENABLED=0)' : auth.MOCK ? 'employee ID + OTP — MOCK MODE, OTP 123456 (dev only)' : 'employee ID + OTP'}`);
  console.log(`  uploads   ${READ_ONLY ? 'disabled (READ_ONLY)' : UPLOAD_TOKEN ? 'require X-Upload-Token' : 'open'}`);
});

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => { console.log(`\n${sig} — shutting down.`); server.close(() => process.exit(0)); });
}

module.exports = app;
