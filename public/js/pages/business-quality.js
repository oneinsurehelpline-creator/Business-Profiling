// OneInsure Business Profiling Dashboard
// pages/business-quality.js
// Loaded as a classic script; globals are shared across files in load order (see index.html).

// ============ PAGE 4 — BUSINESS QUALITY ============
function pptBand(p){if(p==null)return null;if(p<=5)return'1–5 yrs';if(p<=10)return'6–10 yrs';if(p<=20)return'11–20 yrs';return'21+ yrs'}

const DRILL_LEVELS=[{k:'v',title:'Vertical'},{k:'b',title:'Branch'},{k:'sb',title:'Sub-Branch'},{k:'adv',title:'Advisor'}];
function drillAxis(){
  if(F.sb.length)return DRILL_LEVELS[3];
  if(F.b.length)return DRILL_LEVELS[2];
  if(F.v.length)return DRILL_LEVELS[1];
  return DRILL_LEVELS[0];
}
function renderP4(host,rows){
  host.innerHTML=pageShell(3,`<p>The stickiness of the book: how customers pay, for how long they commit, and how much of what is logged actually converts to issued policies.</p>`);
  const axis=drillAxis();
  // --- persistency risk: monthly-mode policies with no live auto-debit mandate ---
  const monthly=rows.filter(r=>D('mo',r[C.mo])==='Monthly');
  const noMandate=monthly.filter(r=>{const n=D('na',r[C.na]);return n!=='E-Nach'&&n!=='Physical Nach'});
  const nmShare=monthly.length?noMandate.length/monthly.length:0;
  const nmVal=noMandate.reduce((s,r)=>s+mv(r),0);
  document.getElementById('pgbody').innerHTML=`
    <div class="kpis">
      <div class="kpi"><div class="klabel">Monthly-mode policies</div><div class="kval">${num(monthly.length)}</div><div class="ksub">the book that depends on a recurring collection</div></div>
      <div class="kpi"><div class="klabel">No live mandate</div><div class="kval">${num(noMandate.length)}</div>${ragChip(nmShare<=.15?'g':nmShare<=.35?'a':'r',nmShare<=.15?'Contained':nmShare<=.35?'Watch':'High risk')}<div class="ksub">monthly policies without E-NACH or physical NACH</div></div>
      <div class="kpi"><div class="klabel">Premium at renewal risk</div><div class="kval">${inr(nmVal)}</div><div class="ksub">${metricName()} riding on manual collection</div></div>
      <div class="kpi"><div class="klabel">Share of monthly book</div><div class="kval">${pct(nmShare)}</div><div class="ksub">unmandated ÷ all monthly-mode</div></div>
    </div>
    <div class="grid g2">
      <div class="card"><h3>Payment mode — movement</h3><div class="csub">${metricName()} by mode, month on month</div><div class="chartbox"><canvas id="c1"></canvas></div></div>
      <div class="card"><h3>Payment mode — mix</h3><div class="csub">Share of ${metricName()} per month</div><div class="chartbox"><canvas id="c2"></canvas></div></div>
    </div>
    <div class="grid g2">
      <div class="card"><h3>Premium paying term (PPT) mix</h3><div class="csub">Share of ${metricName()} by commitment band — longer terms signal stickier business</div><div class="chartbox"><canvas id="c3"></canvas></div></div>
      <div class="card"><h3>NACH adoption</h3><div class="csub">Auto-debit registration among monthly-mode policies — a leading persistency indicator</div><div class="chartbox"><canvas id="c5"></canvas></div></div>
    </div>
    <div class="card"><h3>Log status funnel</h3><div class="csub">Where every logged case in the current view stands today</div><div id="funnel" style="padding-top:8px"></div></div>
    <div class="card"><h3>Conversion by ${axis.title}</h3><div class="csub">Issued (incl. Re-Issued) · To Be Issued (pipeline) · Dead — 100% stacked, sorted by highest % Issued first. Narrow the Vertical / Branch / Sub-Branch filter above to drill into Branch → Sub-Branch → Advisor.</div><div class="chartbox tall"><canvas id="c6"></canvas></div></div>
    <div class="card"><h3>Where cases die — leakage by insurer</h3><div class="csub">Insurers with 25+ logged cases, ranked by the share that ended dead (rejected, declined, withdrawn, cancelled, freelook, bounce). A high dead rate is either a slow/strict partner or a mis-set customer expectation at the point of sale.</div>
      <div class="tscroll" style="max-height:420px"><table class="tbl" id="leakTbl"></table></div></div>`;
  const modes=['Monthly','Quarterly','Half Yearly','Annually','Lumpsum / Single','Other / Invalid'];
  const modeColors=[PAL.blue,PAL.blueTint,PAL.blueSoft,PAL.amber,PAL.amberLight,'#C7D2E4'];
  const am=activeMonths(rows);
  const ds=modes.map((mo,i)=>({label:mo,data:am.map(x=>rows.filter(r=>r[C.m]===x.i&&D('mo',r[C.mo])===mo).reduce((s,r)=>s+mv(r),0)),backgroundColor:modeColors[i],borderRadius:3}));
  mkChart('c1',{type:'bar',data:{labels:am.map(x=>mLabel(x.m)),datasets:ds},options:{maintainAspectRatio:false,plugins:{tooltip:tipMoney},scales:{x:{stacked:true,grid:{display:false}},y:{stacked:true,...moneyAxis()}}}});
  stack100('c2',rows,r=>D('mo',r[C.mo]),modes,modeColors,false);
  const bands=['1–5 yrs','6–10 yrs','11–20 yrs','21+ yrs'];
  stack100('c3',rows.filter(r=>r[C.ppt]!=null&&r[C.ppt]>0),r=>pptBand(r[C.ppt]),bands,[PAL.amberLight,PAL.amber,PAL.blueSoft,PAL.navy],false);
  const nachr=monthly;
  stack100('c5',nachr,r=>{const n=D('na',r[C.na]);return n==='E-Nach'?'E-NACH':n==='Physical Nach'?'Physical NACH':n==='Non ECS'?'Non-ECS':'Not registered'},
    ['E-NACH','Physical NACH','Non-ECS','Not registered'],[PAL.green,PAL.blueSoft,PAL.amber,'#D7DFEC'],true);
  // funnel
  const st=groupCnt(rows,r=>D('st',r[C.st]));
  const order=['Issued','Re-Issued','With Insurer','With HO - Ok to log','With Branch Logged - Req','With Branch Logged - Med','With Branch Not Logged','Postponed','Rejected','Declined','Withdrawn','Freelook Cancellation','Cheque Bounce','Cancelled','Potential Cancelled','Non Disclosure Cancellation','Duplicate','Reversed','Renewal'];
  const tot=rows.length||1;
  const known=order.filter(k=>st[k]);
  const extras=Object.keys(st).filter(k=>!order.includes(k));
  const maxv=Math.max(...Object.values(st),1);
  document.getElementById('funnel').innerHTML=[...known,...extras].map(k=>{
    const v=st[k],w=Math.max(v/maxv*100,1.6);
    const col=ST_GOOD.has(k)?PAL.green:ST_PIPE.has(k)?PAL.amber:PAL.red;
    return`<div class="funnel-row"><div class="funnel-label">${esc(k)}</div>
      <div class="funnel-track"><div class="funnel-fill" style="width:${w}%;background:${col}">${v/tot>.06?pct(v/tot,1):''}</div></div>
      <div class="funnel-val">${num(v)} · ${pct(v/tot,1)}</div></div>`}).join('')+
    `<div class="note"><b>Read:</b> green = converted, amber = still in pipeline, red = lost. Combined loss (rejected, withdrawn, cancelled, freelook, bounce) is the quality leak to watch.</div>`;
  // conversion drill: Issued / To Be Issued / Dead by the level below the narrowest active v/b/sb filter
  const BUCKETS=['Issued','To Be Issued','Dead'];
  const byCat={};
  for(const r of rows){
    const cat=D(axis.k,r[C[axis.k]]);
    if(cat==null||cat==='Unknown')continue;
    const o=byCat[cat]||(byCat[cat]={Issued:0,'To Be Issued':0,Dead:0});
    o[stBucket(D('st',r[C.st]))]++;
  }
  let cats=Object.entries(byCat).map(([cat,o])=>{
    const total=o.Issued+o['To Be Issued']+o.Dead;
    return{cat,o,total,gPct:total?o.Issued/total:0};
  }).filter(x=>x.total>0).sort((a,b)=>b.total-a.total);
  let dropped=0;
  if(cats.length>15){
    dropped=cats.length-15;
    const rest=cats.slice(15);
    cats=cats.slice(0,15);
    const restO={Issued:0,'To Be Issued':0,Dead:0};
    rest.forEach(x=>BUCKETS.forEach(b=>restO[b]+=x.o[b]));
    const restTotal=restO.Issued+restO['To Be Issued']+restO.Dead;
    cats.push({cat:'Others ('+dropped+')',o:restO,total:restTotal,gPct:restTotal?restO.Issued/restTotal:0});
  }
  cats.sort((a,b)=>b.gPct-a.gPct);
  mkChart('c6',{type:'bar',data:{
    labels:cats.map(x=>x.cat),
    datasets:BUCKETS.map((b,i)=>({label:b,data:cats.map(x=>x.total?x.o[b]/x.total*100:0),
      backgroundColor:[PAL.green,PAL.amber,PAL.red][i],borderRadius:3,maxBarThickness:60}))
  },options:{
    maintainAspectRatio:false,
    plugins:{legend:{position:'bottom',labels:{font:{size:9.5},boxWidth:8,padding:8}},
      tooltip:{callbacks:{label:c=>{
        const x=cats[c.dataIndex];
        return ` ${c.dataset.label}: ${pct(c.parsed.y/100)} (${num(x.o[c.dataset.label])})`;
      }}}},
    scales:{
      x:{stacked:true,grid:{display:false},ticks:{autoSkip:false,maxRotation:cats.length>6?55:0,minRotation:cats.length>6?55:0,font:{size:10}}},
      y:{stacked:true,min:0,max:100,ticks:{callback:v=>v+'%'},grid:{color:PAL.grid}}
    }
  }});
  // ---- leakage by insurer ----
  const leak={};
  for(const r of rows){
    const ins=D('ins',r[C.ins]);
    const o=leak[ins]||(leak[ins]={n:0,Issued:0,'To Be Issued':0,Dead:0,deadVal:0});
    o.n++;o[stBucket(D('st',r[C.st]))]++;
    if(stBucket(D('st',r[C.st]))==='Dead')o.deadVal+=mv(r);
  }
  const leakRows=Object.entries(leak).filter(([,o])=>o.n>=25).map(([ins,o])=>({
    ins,n:o.n,iss:o.Issued/o.n,pipe:o['To Be Issued']/o.n,dead:o.Dead/o.n,deadN:o.Dead,deadVal:o.deadVal
  })).sort((a,b)=>b.dead-a.dead);
  renderSortTable('leakTbl',[
    {h:'Insurer',f:r=>esc(r.ins),k:'ins'},
    {h:'Cases logged',f:r=>num(r.n),k:'n',num:1},
    {h:'% Issued',f:r=>`<span class="chip ${r.iss>=.85?'g':r.iss>=.7?'a':'r'}">${pct(r.iss)}</span>`,k:'iss',num:1},
    {h:'% In pipeline',f:r=>pct(r.pipe),k:'pipe',num:1},
    {h:'% Dead',f:r=>`<span class="chip ${r.dead<=.1?'g':r.dead<=.2?'a':'r'}">${pct(r.dead)}</span>`,k:'dead',num:1},
    {h:'Dead cases',f:r=>num(r.deadN),k:'deadN',num:1},
    {h:`${metricName()} lost`,f:r=>inr(r.deadVal),k:'deadVal',num:1},
  ],leakRows);
  if(!leakRows.length)document.getElementById('leakTbl').innerHTML='<tr><td style="color:var(--muted);padding:20px">No insurer in the current view has 25+ logged cases — widen the filters to compare partners.</td></tr>';
}
