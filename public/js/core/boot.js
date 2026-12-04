// OneInsure Business Profiling Dashboard
// core/boot.js
// Startup: fetch the dataset the server holds, then wire the UI.

const API = {
  data:   'api/data',
  upload: 'api/upload',
  meta:   'api/meta'
};

function bootError(msg, detail) {
  document.getElementById('pages').innerHTML =
    `<section class="page on"><div class="card" style="max-width:720px;margin:40px auto">
       <h3 style="color:var(--red)">Could not load the dataset</h3>
       <div class="csub">${esc(msg)}</div>
       ${detail ? `<pre style="font-size:11.5px;color:var(--muted);white-space:pre-wrap;margin-top:10px">${esc(detail)}</pre>` : ''}
       <div class="note" style="margin-top:14px">The server looks for <code>data/dashboard-data.json</code>.
       Generate it with <code>npm run build-data -- &lt;file.xlsx&gt;</code>, or use
       <b>Load new month's data</b> once the page is up.</div>
     </div></section>`;
}

async function loadDataset() {
  const res = await fetch(API.data, { cache: 'no-store' });
  if (res.status === 401) throw Object.assign(new Error('Session expired.'), { unauthorized: true });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  const d = await res.json();
  if (!d || !Array.isArray(d.rows) || !d.rows.length) throw new Error('Dataset is empty.');
  return { months: d.months, dicts: d.dicts, rows: d.rows, meta: d.meta || null };
}

function wireUploadUI() {
  const dz = document.getElementById('dropzone'), fi = document.getElementById('fileInput');
  dz.addEventListener('click', () => fi.click());
  fi.addEventListener('change', e => { if (e.target.files[0]) handleFile(e.target.files[0]); });
  ['dragover', 'dragenter'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('hover'); }));
  ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('hover'); }));
  dz.addEventListener('drop', e => { if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]); });
  document.getElementById('modalBg').addEventListener('click', e => { if (e.target.id === 'modalBg') closeUpload(); });
  document.getElementById('dataModalBg').addEventListener('click', e => { if (e.target.id === 'dataModalBg') closeDataModal(); });
}

window.addEventListener('DOMContentLoaded', async () => {
  wireUploadUI();
  wireLogin();
  try {
    showWhoami(await ensureSession());
    DB = await loadDataset();
    document.body.classList.remove('locked');
    stamp(DB.meta && DB.meta.source ? DB.meta.source : '');
    buildTabs(); buildFilterBar(); renderPage();
  } catch (err) {
    document.body.classList.remove('locked');
    if (err.unauthorized) { location.reload(); return; }
    bootError('The server did not return a usable dataset.', err.message);
  }
});
