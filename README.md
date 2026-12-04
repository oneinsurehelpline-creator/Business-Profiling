# OneInsure — Business Profiling Dashboard

Internal management dashboard for OneInsure (Robinhood Insurance Broker Ltd.): premium,
volume, business quality, sourcing, advisor productivity and concentration risk, read off
the monthly policy tracker.

Eight pages, two metric lenses (WAPI Excl ST / Adjusted WAPI), nine cross-filters. One
Node process, no database, no build step.

---

## Quick start

```bash
npm install                                        # also vendors the browser libraries
npm run build-data -- /path/to/tracker.xlsx        # tracker -> data/dashboard-data.json
npm start                                          # http://localhost:8080
```

With Docker:

```bash
docker compose up -d --build
```

The dataset lives in `data/`, mounted as a volume, so rebuilding the image never
discards the month someone just uploaded.

---

## How the data gets in

Two routes, both ending in the same `data/dashboard-data.json`:

```
tracker.xlsx ──┬── npm run build-data ──────────────┐
               │   (terminal, scriptable, cron-able) │
               │                                     ├──> data/dashboard-data.json ──> GET /api/data ──> charts
               └── "Load new month's data" ─────────┘
                   (browser, POST /api/upload)
```

Both call `buildDB()` in **`public/js/core/transform.js`**. That file is the single source
of truth for cleaning: the browser loads it as a plain script, and `pipeline/build-dataset.js`
`require()`s the same file in Node. Change a rule once and both paths follow — a workbook
ingested either way produces a byte-identical dataset.

An upload backs up the previous dataset to `data/backups/` (ten kept) and writes the new
one atomically. A workbook that fails cleaning is rejected with the reason and **does not
disturb what is already live**.

### Optional: the Excel cleaning step

```bash
pip install -r pipeline/requirements.txt
python3 pipeline/clean_logfile.py raw/Logfile_Nov26.xlsx           # -> *_CLEANED.xlsx
python3 pipeline/clean_logfile.py raw/Logfile_Nov26.xlsx --check   # validate only
```

The dashboard canonicalises everything it charts, so a raw export can go straight into
`build-data`. Run this when you want a tidy workbook for people to open in Excel, or the
audit trail — it writes a **Cleaning Log** sheet recording every transformation, and
aborts if a WAPI total moved during cleaning.

`--check` is worth running on any new export: it catches a `Reported Month` column holding
bare month names (`"February"` with no year), which is the one defect that makes the
dashboard reject a file outright.

---

## Layout

```
server/server.js              Express: static UI, /api/data, /api/upload, /healthz
pipeline/
  build-dataset.js            tracker.xlsx -> dashboard-data.json  (npm run build-data)
  clean_logfile.py            raw export -> tidy workbook + cleaning log   (optional)
  vendor-assets.js            node_modules -> public/vendor/       (npm run vendor)
  smoke-test.js               npm test
public/
  index.html                  shell; loads every module in dependency order
  css/dashboard.css           all styling
  assets/logo.png
  vendor/                     Chart.js, datalabels, SheetJS, Montserrat — generated
  js/core/
    config.js                 C column map, globals, palette      <- must load first
    format.js                 inr / num / pct / month labels / RAG chips
    data.js                   dictionary lookup, filtering, grouping
    charts.js                 Chart.js defaults, data labels, mkChart, "view data"
    table.js                  sortable tables
    filters.js                the cross-filter bar
    navigation.js             tabs, page dispatch, metric lens
    transform.js              cleaning + buildDB  <- shared with the Node pipeline
    upload.js                 upload modal, client-side ingest
    boot.js                   fetch /api/data, wire the UI   <- must load last
  js/pages/                   one file per tab
data/
  dashboard-data.json         generated; gitignored (holds PANs and customer names)
  backups/                    previous datasets, ten kept
deploy/                       nginx + systemd examples
```

### Why plain scripts, not a bundler

No webpack, no React, no transpile. The files load in order and share globals, which is
why `config.js` is first and `boot.js` is last — `npm test` asserts that ordering. The
tradeoff is deliberate: this dashboard is maintained by someone editing a file and
refreshing a browser, and a build step is a thing that breaks between the editing and
the refreshing. `pages/*.js` are independent; adding a tab means adding a file, a `PAGES`
entry, and a `<script>` tag.

### Nothing loads from a CDN

Chart.js, SheetJS and Montserrat are vendored into `public/vendor/`. On an internal
network with no outbound access, a CDN-linked dashboard loses its charts and falls back
to Times New Roman — which looks broken to the people being asked to trust its numbers.
`npm test` fails if an external URL reappears in `index.html`.

---

## Configuration

Environment variables (see `.env.example`):

| Variable | Default | Notes |
|---|---|---|
| `PORT` | `8080` | |
| `HOST` | `0.0.0.0` | `127.0.0.1` when nginx fronts it |
| `DATA_DIR` | `./data` | dataset + backups |
| `READ_ONLY` | unset | `1` refuses all uploads |
| `UPLOAD_TOKEN` | unset | if set, uploads need `X-Upload-Token` |
| `MAX_UPLOAD_MB` | `25` | |
| `TRUST_PROXY` | unset | `1` behind nginx/ALB |

### Endpoints

| Route | Purpose |
|---|---|
| `GET /api/data` | the dataset the charts render |
| `GET /api/meta` | row counts, build time, source file, upload policy |
| `GET /healthz` | `200` with data, `503` without — for your load balancer |
| `POST /api/upload` | multipart field `file`; cleans, backs up, replaces |

```bash
curl -F "file=@tracker.xlsx" http://localhost:8080/api/upload
curl -F "file=@tracker.xlsx" -H "X-Upload-Token: $UPLOAD_TOKEN" https://dashboard.internal/api/upload
```

---

## Security

**There is no login.** Anyone who can reach the page sees customer names and PANs, and —
unless you set `UPLOAD_TOKEN` or `READ_ONLY` — can replace the dataset. Put it behind the
VPN, an IP allowlist, or SSO at the reverse proxy; `deploy/nginx.conf.example` has the
hooks. `data/` is gitignored for the same reason: the dataset does not belong in version
control.

---

## Tests

```bash
npm test
```

Thirteen checks covering what actually breaks on a deploy: every module parses,
`index.html` loads all of them in the right order, no CDN references crept back in,
vendored files are present and non-truncated, the transform functions behave, and the
dataset's row arity and dictionary indexes line up with the `C` column map the UI uses.
Run it after every data refresh.

### The timezone bug, and why there is a test for it

The original single-file dashboard read dates with `getUTCMonth()`. SheetJS encodes a
cell's face value in **local** time, so in IST (UTC+5:30) every month shifted back by one:
Jul'26 was filed as Jun'26, silently, with no error. It only looked correct because the
dataset happened to be generated in a UTC environment — anyone uploading a workbook from a
browser in India would have mislabelled the entire book.

`excelDate()` now reads local parts and snaps to the nearest midnight (Excel serials are
floats, so SheetJS can land ~10 seconds short and tip 1 Feb back to 31 Jan). `npm test`
asserts the same month comes out across five timezones from Midway to Kiritimati.

---

## Updating each month

```bash
python3 pipeline/clean_logfile.py raw/Logfile_Dec26.xlsx --check   # optional sanity check
npm run build-data -- raw/Logfile_Dec26.xlsx
npm test
```

No restart needed — the server notices the file changed and reloads it on the next
request. Or just drop the workbook into **Load new month's data** in the browser, which
does the same thing over HTTP and keeps a backup.

To roll back: `cp data/backups/dashboard-data.<timestamp>.json data/dashboard-data.json`

---

## Notes on the numbers

- **MF rows are dropped** at ingest. This is an insurance dashboard; `/api/meta` reports
  how many were removed.
- **Two metric lenses.** WAPI (Excl ST) is gross; Adjusted WAPI is quality-weighted. Every
  figure on every page re-reads through whichever is selected.
- **"Complete months only"** drops the trailing month. The newest month is usually still
  being logged, which makes month-on-month reads look alarming for no reason — in the
  shipped dataset it turns a ▼53% July into a ▲110% June.
- **Lead Source runs ~21% Unknown.** Any sourcing cut is partial until that improves; the
  Drill-Through tab has a data-quality panel showing the Unknown rate per field.
- **Assisted/Non-Assisted was removed** — the source column carries a single value for
  every row, so it measured nothing. The column is still ingested (slot `as`) so row
  layout stays stable; nothing reads it.
