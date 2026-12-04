#!/usr/bin/env node
/**
 * Turns a tracker workbook into data/dashboard-data.json — the file the server serves
 * and the dashboard renders.
 *
 *   npm run build-data -- /path/to/tracker.xlsx
 *   npm run build-data -- /path/to/tracker.xlsx --out data/dashboard-data.json
 *   npm run build-data -- /path/to/tracker.xlsx --sheet DATA
 *
 * The cleaning rules live in public/js/core/transform.js and are loaded from there rather
 * than reimplemented here. That is deliberate: the browser's drag-and-drop path and this
 * server-side path run the SAME canonicalisation, so a workbook ingested either way yields
 * a byte-identical dataset. Change a rule once and both follow.
 */
const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

const ROOT = path.join(__dirname, '..');
const { norm, HEADMAP, excelDate, buildDB } = require(path.join(ROOT, 'public/js/core/transform.js'));

// Column order of each row array. Must match C in public/js/core/config.js.
const COLS = ['m','fy','v','b','sb','ls','ins','pr','pt','mo','ppt','as','na','st','oo','adv','w','aw','pan','nm'];

function parseArgs(argv) {
  const a = { file: null, out: path.join(ROOT, 'data/dashboard-data.json'), sheet: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out') a.out = path.resolve(argv[++i]);
    else if (argv[i] === '--sheet') a.sheet = argv[++i];
    else if (!a.file) a.file = path.resolve(argv[i]);
  }
  return a;
}

/** Workbook buffer -> dashboard dataset. Throws with a readable message on bad input. */
function datasetFromBuffer(buf, { sheet, sourceName } = {}) {
  const wb = XLSX.read(buf, { type: 'buffer', cellDates: true });
  const name = sheet || (wb.Sheets['DATA'] ? 'DATA' : wb.SheetNames[0]);
  const sh = wb.Sheets[name];
  if (!sh) throw new Error(`Sheet "${name}" not found. Sheets present: ${wb.SheetNames.join(', ')}`);

  const raw = XLSX.utils.sheet_to_json(sh, { defval: null });
  if (!raw.length) throw new Error(`Sheet "${name}" has no rows.`);

  const hmap = {};
  for (const h of Object.keys(raw[0])) { const k = HEADMAP[norm(h)]; if (k) hmap[h] = k; }

  const need = ['RM', 'PT', 'W', 'AW'];
  const have = new Set(Object.values(hmap));
  const missing = need.filter(k => !have.has(k));
  if (missing.length) {
    const label = { RM: 'Reported Month', PT: 'Product Type', W: 'WAPI Excld ST', AW: 'Adjusted WAPI' };
    throw new Error('Missing expected columns: ' + missing.map(k => label[k]).join(', '));
  }

  const parsed = raw.map(r => {
    const o = {};
    for (const h in hmap) o[hmap[h]] = r[h];
    o.RM = excelDate(o.RM);
    return o;
  });

  const unparseableDates = parsed.filter(p => !p.RM).length;
  const db = buildDB(parsed);

  if (!db.rows.length) {
    throw new Error(
      'No insurance rows survived cleaning (every row was Mutual Fund, or its Reported Month ' +
      'could not be read as a date). If Reported Month holds bare month names like "February", ' +
      'rebuild that column from Reported Date so it carries a year.'
    );
  }

  return {
    months: db.months,
    dicts: db.dicts,
    rows: db.rows,
    cols: COLS,
    meta: {
      builtAt: new Date().toISOString(),
      source: sourceName || null,
      sheet: name,
      rowsIn: raw.length,
      rowsOut: db.rows.length,
      droppedUnparseableDate: unparseableDates,
      droppedMutualFund: raw.length - unparseableDates - db.rows.length
    }
  };
}

function writeDataset(ds, outPath) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(ds));
  return fs.statSync(outPath).size;
}

if (require.main === module) {
  const { file, out, sheet } = parseArgs(process.argv.slice(2));
  if (!file) {
    console.error('Usage: npm run build-data -- <tracker.xlsx> [--out data/dashboard-data.json] [--sheet DATA]');
    process.exit(1);
  }
  if (!fs.existsSync(file)) { console.error(`File not found: ${file}`); process.exit(1); }

  try {
    const ds = datasetFromBuffer(fs.readFileSync(file), { sheet, sourceName: path.basename(file) });
    const bytes = writeDataset(ds, out);
    const m = ds.meta;
    console.log(`Read      ${m.rowsIn.toLocaleString()} rows from sheet "${m.sheet}"`);
    if (m.droppedUnparseableDate) console.log(`Dropped   ${m.droppedUnparseableDate.toLocaleString()} rows with an unreadable Reported Month`);
    if (m.droppedMutualFund > 0)  console.log(`Dropped   ${m.droppedMutualFund.toLocaleString()} Mutual Fund rows (insurance only)`);
    console.log(`Kept      ${m.rowsOut.toLocaleString()} policies across ${ds.months.length} months (${ds.months[0]} → ${ds.months[ds.months.length - 1]})`);
    console.log(`Wrote     ${path.relative(ROOT, out)} (${(bytes / 1024 / 1024).toFixed(2)} MB)`);
  } catch (err) {
    console.error(`\nBuild failed: ${err.message}`);
    process.exit(1);
  }
}

module.exports = { datasetFromBuffer, writeDataset, COLS };
