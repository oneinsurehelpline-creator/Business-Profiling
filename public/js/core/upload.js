// OneInsure Business Profiling Dashboard
// core/upload.js
// Upload modal + client-side ingest. Uses core/transform.js for the actual cleaning.

function openUpload(){document.getElementById('modalBg').classList.add('on');document.getElementById('uploadStatus').textContent=''}
function closeUpload(){document.getElementById('modalBg').classList.remove('on')}

function handleFile(file){
  const st=document.getElementById('uploadStatus');
  st.className='upload-status';st.textContent='Reading '+file.name+' …';
  const rd=new FileReader();
  rd.onload=e=>{
    try{
      const wb=XLSX.read(new Uint8Array(e.target.result),{type:'array',cellDates:true});
      const sh=wb.Sheets['DATA']||wb.Sheets[wb.SheetNames[0]];
      const raw=XLSX.utils.sheet_to_json(sh,{defval:null});
      if(!raw.length)throw new Error('No rows found on the DATA sheet.');
      // map headers
      const hmap={};
      for(const h of Object.keys(raw[0])){const k=HEADMAP[norm(h)];if(k)hmap[h]=k}
      const need=['RM','PT','W','AW'];
      const have=new Set(Object.values(hmap));
      const missing=need.filter(k=>!have.has(k));
      if(missing.length)throw new Error('Missing expected columns: '+missing.map(k=>Object.keys(HEADMAP).find(h=>HEADMAP[h]===k)).join(', '));
      const parsed=raw.map(r=>{const o={};for(const h in hmap){o[hmap[h]]=r[h]}o.RM=excelDate(o.RM);return o});
      const db=buildDB(parsed);
      if(!db.rows.length)throw new Error('No insurance rows after cleaning (all MF or unparseable dates).');
      DB=db;selBranch=null;Object.keys(F).forEach(k=>F[k]=[]);
      stamp(file.name);buildFilterBar();renderPage();
      st.className='upload-status ok';
      st.textContent='✓ Loaded '+num(db.rows.length)+' policies across '+db.months.length+' months. Saving to the server…';
      persistToServer(file,db,st);
    }catch(err){st.className='upload-status err';st.textContent='✗ '+err.message}
  };
  rd.readAsArrayBuffer(file);
}

// The browser render is already live at this point. This pushes the same workbook to the
// server so the new month survives a reload and every other viewer sees it too. The server
// re-cleans it with the same core/transform.js, so its copy cannot drift from this one.
function persistToServer(file,db,st){
  const fd=new FormData();
  fd.append('file',file,file.name);
  fetch(API.upload,{method:'POST',body:fd})
    .then(r=>r.json().then(j=>({ok:r.ok,j:r.status===401?{error:'Your session expired — sign in again'}:j})))
    .catch(()=>({ok:false,j:{error:'Server unreachable.'}}))
    .then(({ok,j})=>{
      if(ok&&j.rows){
        st.className='upload-status ok';
        st.textContent=`✓ ${num(j.rows)} policies across ${j.months} months — saved to the server and live for everyone.`;
        setTimeout(closeUpload,1800);
      }else{
        st.className='upload-status err';
        st.textContent='Charts updated in this browser only — the server did not save it: '
          +((j&&j.error)||'unknown error')+'. A reload will show the previous dataset.';
      }
    });
}
function stamp(src){
  const ms=DB.months;
  document.getElementById('dataStamp').textContent=
    `Data: ${mLabel(ms[0])} – ${mLabel(ms[ms.length-1])} · ${num(DB.rows.length)} policies${src?' · '+src:''}`;
}
