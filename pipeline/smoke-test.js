#!/usr/bin/env node
/**
 * `npm test` — checks the things that actually break on a deploy.
 *
 * No framework: a bad dataset or a mis-ordered <script> tag is what takes this dashboard
 * down, and both are cheap to assert directly. Run it after every data refresh and in CI.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;

function test(name, fn) {
  try { fn(); console.log(`  ok    ${name}`); pass++; }
  catch (e) { console.log(`  FAIL  ${name}\n          ${e.message}`); fail++; }
}

console.log('\nStatic checks');

test('every app script parses', () => {
  const files = [];
  for (const dir of ['public/js/core', 'public/js/pages']) {
    for (const f of fs.readdirSync(path.join(ROOT, dir))) {
      if (f.endsWith('.js')) files.push(path.join(dir, f));
    }
  }
  assert(files.length >= 15, `expected 15+ modules, found ${files.length}`);
  for (const f of files) new Function(fs.readFileSync(path.join(ROOT, f), 'utf8'));
});

test('index.html loads every module, in dependency order', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  const srcs = [...html.matchAll(/<script src="(js\/[^"]+)"><\/script>/g)].map(m => m[1]);
  for (const dir of ['public/js/core', 'public/js/pages']) {
    for (const f of fs.readdirSync(path.join(ROOT, dir))) {
      if (!f.endsWith('.js')) continue;
      const rel = `${dir.replace('public/', '')}/${f}`;
      assert(srcs.includes(rel), `${rel} exists but index.html never loads it`);
    }
  }
  assert(srcs.indexOf('js/core/config.js') === 0, 'config.js must load first — it declares the shared globals');
  assert(srcs.indexOf('js/core/boot.js') === srcs.length - 1, 'boot.js must load last');
  assert(srcs.indexOf('js/core/transform.js') < srcs.indexOf('js/core/upload.js'),
    'upload.js depends on transform.js');
});

test('no CDN references survive (must run behind a firewall)', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  const m = html.match(/https?:\/\/(?!www\.w3\.org)[^"'\s)]+/g);
  assert(!m, `external reference(s) found: ${m && m.join(', ')}`);
});

test('vendored libraries are present', () => {
  for (const f of ['chart.umd.min.js', 'chartjs-plugin-datalabels.min.js', 'xlsx.full.min.js', 'montserrat.css']) {
    const p = path.join(ROOT, 'public/vendor', f);
    assert(fs.existsSync(p), `public/vendor/${f} missing — run \`npm run vendor\``);
    assert(fs.statSync(p).size > 1000, `public/vendor/${f} looks truncated`);
  }
});

console.log('\nTransform / pipeline');

const T = require(path.join(ROOT, 'public/js/core/transform.js'));

test('excelDate reads the same month in every timezone', () => {
  const orig = process.env.TZ;
  const target = '2026-07';
  for (const tz of ['UTC', 'Asia/Kolkata', 'America/Los_Angeles', 'Pacific/Kiritimati', 'Pacific/Midway']) {
    process.env.TZ = tz;
    // 1 Jul 2026, as SheetJS hands it over: local midnight, a hair short through rounding.
    const local = new Date(2026, 6, 1, 0, 0, 0);
    const shy = new Date(local.getTime() - 10_000);
    assert.strictEqual(T.excelDate(local), target, `${tz}: local midnight`);
    assert.strictEqual(T.excelDate(shy), target, `${tz}: 10s before midnight`);
    assert.strictEqual(T.excelDate('2026-07-01'), target, `${tz}: ISO string`);
    assert.strictEqual(T.excelDate(46204), target, `${tz}: Excel serial`);
  }
  if (orig === undefined) delete process.env.TZ; else process.env.TZ = orig;
});

test('excelDate rejects what it cannot date', () => {
  for (const v of [null, undefined, '', '-', 'February', 'not a date', {}]) {
    assert.strictEqual(T.excelDate(v), null, `expected null for ${JSON.stringify(v)}`);
  }
});

test('lead sources consolidate', () => {
  assert.strictEqual(T.canonLead('  NEW TO ROBINHOOD  '), 'New to Robinhood Client');
  assert.strictEqual(T.canonLead('Active Defence DM - Lecture'), 'Active Defense DM - Lecture');
  assert.strictEqual(T.canonLead('12345'), 'Unknown');
  assert.strictEqual(T.canonLead('-'), 'Unknown');
});

test('product types canonicalise and MF stays identifiable', () => {
  assert.strictEqual(T.canonPT(' life '), 'Life');
  assert.strictEqual(T.canonPT('MF'), 'MF');
  assert.strictEqual(T.canonPT('HEALTH'), 'Health');
});

test('buildDB drops MF and undateable rows, keeps the rest', () => {
  const row = (RM, PT, W) => ({ RM, PT, W, AW: W, FY: 'FY_2026-27', V: 'X', B: 'Y', SB: 'Z',
    LS: 'Reference', INS: 'Ins', PR: 'P', MO: 'Monthly', PPT: 10, AS: 'Assisted',
    NA: 'E-Nach', ST: 'Issued', OO: 'Online', ADV: 'A', PAN: 'AAAAA1111A', NM: 'N' });
  const db = T.buildDB([
    row('2026-07', 'Life', 100), row('2026-07', 'MF', 999),
    row(null, 'Life', 50),       row('2026-08', 'Term', 200)
  ]);
  assert.strictEqual(db.rows.length, 2, 'should keep only the two dateable non-MF rows');
  assert.deepStrictEqual(db.months, ['2026-07', '2026-08']);
});

console.log('\nDataset');

const dataFile = path.join(process.env.DATA_DIR || path.join(ROOT, 'data'), 'dashboard-data.json');

test('dashboard-data.json exists and is well formed', () => {
  assert(fs.existsSync(dataFile), `${dataFile} missing — run \`npm run build-data -- <file.xlsx>\``);
  const d = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
  for (const k of ['months', 'dicts', 'rows', 'cols']) assert(d[k], `dataset has no "${k}"`);
  assert(d.rows.length > 0, 'dataset has no rows');
  assert(d.months.every(m => /^\d{4}-\d{2}$/.test(m)), 'a month is not YYYY-MM');
  assert.deepStrictEqual([...d.months].sort(), d.months, 'months are not in ascending order');
});

test('row shape matches the column map the UI indexes by', () => {
  const d = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
  const config = fs.readFileSync(path.join(ROOT, 'public/js/core/config.js'), 'utf8');
  const C = {}; new Function('C', config.match(/const C=\{[^}]+\}/)[0].replace('const C=', 'Object.assign(C,') + ')')(C);
  assert.strictEqual(d.cols.length, Object.keys(C).length, 'cols length != C length');
  d.cols.forEach((name, i) => assert.strictEqual(C[name], i, `column "${name}" is at ${C[name]}, dataset has it at ${i}`));
  for (const r of d.rows.slice(0, 500)) assert.strictEqual(r.length, d.cols.length, 'a row has the wrong arity');
});

test('dictionary indexes in rows all resolve', () => {
  const d = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
  const keyed = { 1: 'fy', 2: 'v', 3: 'b', 4: 'sb', 5: 'ls', 6: 'ins', 7: 'pr', 8: 'pt', 9: 'mo', 11: 'as', 12: 'na', 13: 'st', 14: 'oo', 15: 'adv' };
  for (const r of d.rows) {
    assert(r[0] >= 0 && r[0] < d.months.length, 'month index out of range');
    for (const i in keyed) {
      const dict = d.dicts[keyed[i]];
      assert(r[i] >= 0 && r[i] < dict.length, `${keyed[i]} index ${r[i]} out of range (dict size ${dict.length})`);
    }
  }
});

test('no Mutual Fund rows reached the dataset', () => {
  const d = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
  const mf = d.dicts.pt.indexOf('MF');
  if (mf !== -1) assert(!d.rows.some(r => r[8] === mf), 'MF rows present — insurance only');
});

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
