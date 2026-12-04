// OneInsure Business Profiling Dashboard
// pages/drill-through.js
// Loaded as a classic script; globals are shared across files in load order (see index.html).

// ============ PAGE 7 — DRILL-THROUGH ============
function renderP7(host,rows){
  host.innerHTML=pageShell(7,`<p>Row-level detail respecting every filter above. Showing the first 500 rows on screen — the export includes everything in view.</p>`);
  document.getElementById('pgbody').innerHTML=`
    <div class="card"><h3>Data quality — how much of each field is actually populated</h3>
      <div class="csub">Blank, "-" and unparseable values all land in a single Unknown bucket during cleaning. A high Unknown rate means any cut by that field is only telling you part of the story — read those charts with care. NACH is measured against monthly-mode policies alone, since "None" is the correct answer for annual and lumpsum cases.</div>
      <div class="tscroll"><table class="tbl" id="dqTbl"></table></div></div>
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <h3>${num(rows.length)} policies in view</h3>
        <button class="btn primary" onclick="exportCSV()">⬇ Export CSV (${num(rows.length)} rows)</button>
      </div>
      <div class="tscroll" style="max-height:560px"><table class="tbl" id="drillTbl"></table></div>
    </div>`;
  const DQ=[['Vertical','v'],['Branch','b'],['Sub-Branch','sb'],['Insurer','ins'],['Product Type','pt'],
            ['Product','pr'],['Lead Source','ls'],['Mode','mo'],['Log Status','st'],
            ['Online/Offline','oo'],['Advisor','adv']];
  const UNK={mo:'Unknown',oo:'Unknown'};
  const dq=DQ.map(([label,k])=>{
    const unkVal=UNK[k]||'Unknown';
    const bad=rows.filter(r=>D(k,r[C[k]])===unkVal).length;
    return{label,k,n:rows.length,bad,share:rows.length?bad/rows.length:0,distinct:new Set(rows.map(r=>D(k,r[C[k]]))).size};
  });
  // NACH is only expected on monthly-mode policies — measuring it across the whole book
  // would report a false gap, since "None" is the correct value for annual/lumpsum cases.
  const monthlyRows=rows.filter(r=>D('mo',r[C.mo])==='Monthly');
  const nachBad=monthlyRows.filter(r=>D('na',r[C.na])==='None').length;
  dq.push({label:'Nach Status (monthly-mode only)',k:'na',n:monthlyRows.length,bad:nachBad,
    share:monthlyRows.length?nachBad/monthlyRows.length:0,
    distinct:new Set(monthlyRows.map(r=>D('na',r[C.na]))).size});
  const panMissing=rows.filter(r=>!r[C.pan]).length;
  dq.push({label:'PAN',k:'pan',n:rows.length,bad:panMissing,share:rows.length?panMissing/rows.length:0,distinct:new Set(rows.filter(r=>r[C.pan]).map(r=>r[C.pan])).size});
  const pptMissing=rows.filter(r=>r[C.ppt]==null).length;
  dq.push({label:'PPT',k:'ppt',n:rows.length,bad:pptMissing,share:rows.length?pptMissing/rows.length:0,distinct:new Set(rows.filter(r=>r[C.ppt]!=null).map(r=>r[C.ppt])).size});
  dq.sort((a,b)=>b.share-a.share);
  renderSortTable('dqTbl',[
    {h:'Field',f:r=>esc(r.label),k:'label'},
    {h:'Distinct values',f:r=>num(r.distinct),k:'distinct',num:1},
    {h:'Unknown / blank',f:r=>num(r.bad),k:'bad',num:1},
    {h:'% Unknown',f:r=>`<span class="chip ${r.share<=.02?'g':r.share<=.10?'a':'r'}">${pct(r.share)}</span>`,k:'share',num:1},
    {h:'Usable for analysis',f:r=>r.share<=.02?'Yes — clean':r.share<=.10?'Mostly — note the gap':'Treat with caution',k:null},
  ],dq);
  const cols=[['Month',r=>mLabel(DB.months[r[C.m]])],['FY',r=>D('fy',r[C.fy]).replace('FY_','')],['Vertical',r=>D('v',r[C.v])],['Branch',r=>D('b',r[C.b])],['Sub-Branch',r=>D('sb',r[C.sb])],['Insurer',r=>D('ins',r[C.ins])],['Product Type',r=>D('pt',r[C.pt])],['Product',r=>D('pr',r[C.pr])],['Lead Source',r=>D('ls',r[C.ls])],['Mode',r=>D('mo',r[C.mo])],['Status',r=>D('st',r[C.st])],['Proposer',r=>r[C.nm]||'—'],['WAPI Excl ST',r=>inr(r[C.w])],['Adjusted WAPI',r=>inr(r[C.aw])]];
  let h='<thead><tr>'+cols.map(c=>`<th${['WAPI Excl ST','Adjusted WAPI'].includes(c[0])?' class="num"':''}>${c[0]}</th>`).join('')+'</tr></thead><tbody>';
  for(const r of rows.slice(0,500)){
    h+='<tr>'+cols.map(c=>`<td${['WAPI Excl ST','Adjusted WAPI'].includes(c[0])?' class="num"':''}>${esc(c[1](r))}</td>`).join('')+'</tr>';
  }
  document.getElementById('drillTbl').innerHTML=h+'</tbody>';
}
function exportCSV(){
  const rows=filteredRows();
  const head=['Month','FY','Vertical','Branch','Sub-Branch','Insurer','Product Type','Product','Lead Source','Mode','PPT','Nach Status','Status','Online/Offline','Advisor','Proposer','PAN','WAPI Excl ST','Adjusted WAPI'];
  const q=s=>'"'+String(s==null?'':s).replace(/"/g,'""')+'"';
  const lines=[head.join(',')];
  for(const r of rows){
    lines.push([DB.months[r[C.m]],D('fy',r[C.fy]),D('v',r[C.v]),D('b',r[C.b]),D('sb',r[C.sb]),D('ins',r[C.ins]),D('pt',r[C.pt]),D('pr',r[C.pr]),D('ls',r[C.ls]),D('mo',r[C.mo]),r[C.ppt]??'',D('na',r[C.na]),D('st',r[C.st]),D('oo',r[C.oo]),D('adv',r[C.adv]),r[C.nm]??'',r[C.pan]??'',r[C.w],r[C.aw]].map(q).join(','));
  }
  const blob=new Blob([lines.join('\n')],{type:'text/csv'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='oneinsure_drillthrough.csv';a.click();
}
