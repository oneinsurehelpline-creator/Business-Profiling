// OneInsure Business Profiling Dashboard
// pages/concentration.js
// Loaded as a classic script; globals are shared across files in load order (see index.html).

function renderP6(host,rows){
  host.innerHTML=pageShell(6,`<p>How dependent the book is on a small set of customers and advisors — identified by PAN. A concentrated book is a fragile book: one exit can move the numbers.</p>`);
  const withPan=rows.filter(r=>r[C.pan]);
  const cov=rows.length?withPan.length/rows.length:0;
  const byPan=groupSum(withPan,r=>r[C.pan],mv);
  const panEntries=Object.entries(byPan).sort((a,b)=>b[1]-a[1]);
  const totM=panEntries.reduce((s,x)=>s+x[1],0)||1;
  const top10=panEntries.slice(0,10).reduce((s,x)=>s+x[1],0)/totM;
  const top100=panEntries.slice(0,100).reduce((s,x)=>s+x[1],0)/totM;
  const cnts=groupCnt(withPan,r=>r[C.pan]);
  const repeatPans=new Set(Object.keys(cnts).filter(p=>cnts[p]>1));
  const repShare=withPan.filter(r=>repeatPans.has(r[C.pan])).reduce((s,r)=>s+mv(r),0)/totM;
  document.getElementById('pgbody').innerHTML=`
    <div class="kpis">
      <div class="kpi"><div class="klabel">Total ${metricName()}</div><div class="kval">${inr(rows.reduce((s,r)=>s+mv(r),0))}</div><div class="ksub">whole book, current view</div></div>
      <div class="kpi"><div class="klabel">Total NOP</div><div class="kval">${num(rows.length)}</div><div class="ksub">policies, current view</div></div>
      <div class="kpi"><div class="klabel">PAN coverage</div><div class="kval">${pct(cov)}</div>${ragChip(cov>=.9?'g':cov>=.75?'a':'r',cov>=.9?'Reliable':'Partial view')}<div class="ksub">of policies in view carry a PAN</div></div>
      <div class="kpi"><div class="klabel">Unique customers</div><div class="kval">${num(panEntries.length)}</div><div class="ksub">distinct PANs</div></div>
      <div class="kpi"><div class="klabel">Top-10 customer share</div><div class="kval">${pct(top10)}</div>${ragChip(ragConc(top10),top10<.1?'Diversified':top10<=.2?'Watch':'Concentrated')}<div class="ksub">of ${metricName()}</div></div>
      <div class="kpi"><div class="klabel">Top-100 customer share</div><div class="kval">${pct(top100)}</div><div class="ksub">of ${metricName()}</div></div>
      <div class="kpi"><div class="klabel">Repeat-customer share</div><div class="kval">${pct(repShare)}</div><div class="ksub">premium from customers with 2+ policies</div></div>
    </div>
    <div class="grid g21">
      <div class="card"><h3>Concentration curve</h3><div class="csub">Cumulative share of ${metricName()} vs customers ranked largest-first. The faster it climbs, the more concentrated the book. Dotted line = perfectly even book.</div><div class="chartbox tall"><canvas id="c1"></canvas></div></div>
      <div class="card"><h3>Policies per customer</h3><div class="csub">Depth of relationship across the base</div><div class="chartbox tall"><canvas id="c2"></canvas></div>
      </div>
    </div>
    <div class="grid g21">
      <div class="card"><h3>New vs repeat business</h3><div class="csub">Each month's ${metricName()} split by whether the customer was already on the books. Growth from repeat business is cheaper and stickier than growth from constant acquisition.</div><div class="chartbox tall"><canvas id="c3"></canvas></div></div>
      <div class="card"><h3>Cross-sell velocity</h3><div class="csub">Gap between a customer's first and second policy</div><div class="chartbox tall"><canvas id="c4"></canvas></div></div>
    </div>
    <div class="card"><h3>Product affinity — what else do they buy?</h3><div class="csub">Of customers holding the product in each row, the share who also hold the product in each column. Read across a row: <i>"of everyone with Life, X% also have Health."</i> The diagonal is blanked out.</div>
      <div style="overflow:auto"><table class="hm" id="affinity"></table></div>
      <div class="note" id="affinityNote"></div></div>
    <div class="grid g2">
      <div class="card"><h3>Top 20 customers</h3><div class="csub">Largest relationships by ${metricName()} — PAN masked</div>
        <div class="tscroll" style="max-height:400px"><table class="tbl" id="custTbl"></table></div></div>
      <div class="card"><h3>Advisor key-person risk</h3><div class="csub">Advisors (5+ policies) where a single customer is over half their book — if the advisor or customer exits, that book is exposed</div>
        <div class="tscroll" style="max-height:400px"><table class="tbl" id="advTbl"></table></div></div>
    </div>
    <div class="note"><b>Coverage caveat:</b> concentration is computed only on policies with a valid PAN (${pct(cov)} of the current view). Motor and some group/travel cases may not carry PAN.</div>`;
  // Lorenz
  const N=panEntries.length||1;
  const steps=60;let cum=0,ci=0;const pts=[{x:0,y:0}];
  for(let s2=1;s2<=steps;s2++){
    const upto=Math.round(N*s2/steps);
    while(ci<upto){cum+=panEntries[ci][1];ci++}
    pts.push({x:s2/steps*100,y:cum/totM*100});
  }
  mkChart('c1',{type:'line',data:{datasets:[
      {label:'Actual book',data:pts,borderColor:accent(),backgroundColor:accent()+'22',fill:true,pointRadius:0,tension:.15},
      {label:'Perfectly even',data:[{x:0,y:0},{x:100,y:100}],borderColor:PAL.muted,borderDash:[5,5],pointRadius:0}]},
    options:{maintainAspectRatio:false,parsing:false,
      plugins:{tooltip:{callbacks:{label:c=>` Top ${c.parsed.x.toFixed(1)}% of customers → ${c.parsed.y.toFixed(1)}% of premium`}}},
      scales:{x:{type:'linear',max:100,ticks:{callback:v=>v+'%'},title:{display:true,text:'% of customers (largest first)'},grid:{color:PAL.grid}},
              y:{max:100,ticks:{callback:v=>v+'%'},title:{display:true,text:'% of '+metricName()},grid:{color:PAL.grid}}}}});
  // distribution
  const dist={'1 policy':0,'2 policies':0,'3 policies':0,'4+ policies':0};
  for(const p in cnts){const c2=cnts[p];if(c2===1)dist['1 policy']++;else if(c2===2)dist['2 policies']++;else if(c2===3)dist['3 policies']++;else dist['4+ policies']++}
  mkChart('c2',{type:'bar',data:{labels:Object.keys(dist),datasets:[{data:Object.values(dist),backgroundColor:[PAL.blueTint,PAL.blueSoft,PAL.blue,PAL.navy],borderRadius:6}]},
    options:{maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>` ${num(c.parsed.y)} customers`}}},scales:{y:{ticks:{callback:num},grid:{color:PAL.grid}},x:{grid:{display:false}}}}});
  // ---- new vs repeat business, month on month ----
  // "repeat" = this customer already had an earlier policy inside the current view
  const amC=activeMonths(rows);
  const firstSeen={};
  for(const r of withPan){const p=r[C.pan];if(firstSeen[p]==null||r[C.m]<firstSeen[p])firstSeen[p]=r[C.m]}
  const newVal=[],repVal=[];
  for(const x of amC){
    let nv=0,rv=0;
    for(const r of withPan){
      if(r[C.m]!==x.i)continue;
      if(firstSeen[r[C.pan]]===x.i)nv+=mv(r);else rv+=mv(r);
    }
    newVal.push(nv);repVal.push(rv);
  }
  mkChart('c3',{type:'bar',data:{labels:amC.map(x=>mLabel(x.m)),datasets:[
    {label:'New customer',data:newVal,backgroundColor:accentSoft(),borderRadius:3},
    {label:'Repeat customer',data:repVal,backgroundColor:PAL.green,borderRadius:3}]},
    options:{maintainAspectRatio:false,plugins:{tooltip:tipMoney},
      scales:{x:{stacked:true,grid:{display:false}},y:{stacked:true,...moneyAxis()}}}});
  // ---- cross-sell velocity: months between 1st and 2nd policy ----
  const byCust={};
  for(const r of withPan){(byCust[r[C.pan]]=byCust[r[C.pan]]||[]).push(r[C.m])}
  const gapBands=['Same month','1–3 months','4–6 months','7–12 months','12+ months'];
  const gapCounts=[0,0,0,0,0];
  let multi=0;
  for(const p in byCust){
    const ms=byCust[p].slice().sort((a,b)=>a-b);
    if(ms.length<2)continue;
    multi++;
    const g=ms[1]-ms[0];
    gapCounts[g===0?0:g<=3?1:g<=6?2:g<=12?3:4]++;
  }
  mkChart('c4',{type:'bar',data:{labels:gapBands,datasets:[{data:gapCounts,
    backgroundColor:[PAL.green,PAL.blue,PAL.blueSoft,PAL.amber,PAL.red],borderRadius:6,datalabels:{formatter:v=>num(v)}}]},
    options:{indexAxis:'y',maintainAspectRatio:false,plugins:{legend:{display:false},
      tooltip:{callbacks:{label:c=>` ${num(c.parsed.x)} customers (${pct(multi?c.parsed.x/multi:0)} of repeat buyers)`}}},
      scales:{x:{ticks:{callback:num},grid:{color:PAL.grid}},y:{grid:{display:false}}}}});
  // ---- product affinity matrix ----
  const ptsAll=DB.dicts.pt.filter(p=>p!=='MF');
  const held={};
  for(const r of withPan){(held[r[C.pan]]=held[r[C.pan]]||new Set()).add(D('pt',r[C.pt]))}
  const holders={};ptsAll.forEach(p=>holders[p]=0);
  const both={};
  for(const p of ptsAll){both[p]={};ptsAll.forEach(q=>both[p][q]=0)}
  for(const pan in held){
    const s=held[pan];
    for(const p of ptsAll){
      if(!s.has(p))continue;
      holders[p]++;
      for(const q of ptsAll)if(q!==p&&s.has(q))both[p][q]++;
    }
  }
  const present=ptsAll.filter(p=>holders[p]>0);
  let ah='<thead><tr><th>Holds ↓ · also holds →</th>'+present.map(p=>`<th class="num">${esc(p)}</th>`).join('')+'<th class="num">Customers</th></tr></thead><tbody>';
  for(const p of present){
    ah+=`<tr><td><b>${esc(p)}</b></td>`;
    for(const q of present){
      if(p===q){ah+='<td class="num" style="background:#F4F7FC;color:#C3CEE0">—</td>';continue}
      const sh=holders[p]?both[p][q]/holders[p]:0;
      const t=Math.min(sh/0.35,1);
      const base=LENS==='w'?[46,90,172]:[201,130,27];
      ah+=`<td class="num" style="background:rgba(${base[0]},${base[1]},${base[2]},${(t*.9).toFixed(2)});color:${t>.55?'#fff':'#1B2C4B'}">${pct(sh)}</td>`;
    }
    ah+=`<td class="num">${num(holders[p])}</td></tr>`;
  }
  document.getElementById('affinity').innerHTML=ah+'</tbody>';
  let bestPair=null;
  for(const p of present)for(const q of present){
    if(p===q||holders[p]<25)continue;
    const sh=both[p][q]/holders[p];
    if(!bestPair||sh>bestPair.sh)bestPair={p,q,sh};
  }
  const multiShare=panEntries.length?multi/panEntries.length:0;
  document.getElementById('affinityNote').innerHTML=
    `<b>Read:</b> ${pct(multiShare)} of customers hold more than one policy`
    +(bestPair?`, and the strongest pairing is <b>${esc(bestPair.p)} → ${esc(bestPair.q)}</b> at ${pct(bestPair.sh)}.`:'.')
    +` Low cells are the cross-sell gaps — they show which second product is <i>not</i> being attached today.`;
  // top-20 table
  const t20=panEntries.slice(0,20).map(([pan,m],i)=>{
    const rr=withPan.filter(r=>r[C.pan]===pan);
    const nm2=rr[0][C.nm]||'—';
    const prods=[...new Set(rr.map(r=>D('pt',r[C.pt])))].join(', ');
    return{i:i+1,nm:nm2,pan:pan.length>5?pan.slice(0,3)+'•••'+pan.slice(-2):pan,nop:rr.length,m,sh:m/totM,prods};
  });
  renderSortTable('custTbl',[
    {h:'#',f:r=>r.i,k:'i',num:1},
    {h:'Customer',f:r=>esc(r.nm),k:'nm'},
    {h:'PAN',f:r=>r.pan,k:null},
    {h:'NOP',f:r=>num(r.nop),k:'nop',num:1},
    {h:metricName(),f:r=>inr(r.m),k:'m',num:1},
    {h:'% of book',f:r=>`<span class="chip ${r.sh>.02?'r':r.sh>.01?'a':'g'}">${pct(r.sh)}</span>`,k:'sh',num:1},
    {h:'Products',f:r=>esc(r.prods),k:null},
  ],t20);
  // advisor key-person risk
  const advRows=withPan.filter(r=>D('adv',r[C.adv])!=='Unknown');
  const advBook=groupSum(advRows,r=>D('adv',r[C.adv]),mv);
  const advCnt=groupCnt(advRows,r=>D('adv',r[C.adv]));
  const risk=[];
  for(const a in advBook){
    if(advCnt[a]<5||advBook[a]<=0)continue;
    const rr=advRows.filter(r=>D('adv',r[C.adv])===a);
    const per=groupSum(rr,r=>r[C.pan],mv);
    const [topPan,topVal]=Object.entries(per).sort((x,y)=>y[1]-x[1])[0];
    const sh=topVal/advBook[a];
    if(sh>0.5){
      const nm2=rr.find(r=>r[C.pan]===topPan)?.[C.nm]||'—';
      risk.push({a,book:advBook[a],nop:advCnt[a],cust:nm2,sh});
    }
  }
  risk.sort((x,y)=>y.book-x.book);
  renderSortTable('advTbl',[
    {h:'Advisor',f:r=>esc(r.a),k:'a'},
    {h:'Book',f:r=>inr(r.book),k:'book',num:1},
    {h:'NOP',f:r=>num(r.nop),k:'nop',num:1},
    {h:'Largest customer',f:r=>esc(r.cust),k:'cust'},
    {h:'Their share',f:r=>`<span class="chip ${r.sh>.7?'r':'a'}">${pct(r.sh,1)}</span>`,k:'sh',num:1},
  ],risk.length?risk:[]);
  if(!risk.length)document.getElementById('advTbl').innerHTML='<tr><td style="color:var(--muted);padding:20px">No advisors in the current view cross the 50% single-customer threshold — book looks well spread.</td></tr>';
}
