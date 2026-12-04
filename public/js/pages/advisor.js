// OneInsure Business Profiling Dashboard
// pages/advisor.js
// Loaded as a classic script; globals are shared across files in load order (see index.html).

// ============ PAGE 6 — ADVISOR PERFORMANCE ============
function renderPAdv(host,rows){
  host.innerHTML=pageShell(5,`<p>Who is actually producing, how evenly the load is spread, and who has gone quiet. Advisor productivity is the difference between a book that grew because more people sold, and one that grew because the same few sold harder.</p>`);
  const advRows=rows.filter(r=>D('adv',r[C.adv])!=='Unknown');
  const am=activeMonths(rows);
  const book=groupSum(advRows,r=>D('adv',r[C.adv]),mv);
  const cnt=groupCnt(advRows,r=>D('adv',r[C.adv]));
  const entries=Object.entries(book).sort((a,b)=>b[1]-a[1]);
  const totBook=entries.reduce((s,x)=>s+x[1],0)||1;
  const nAdv=entries.length;
  const top20pctN=Math.max(1,Math.round(nAdv*.2));
  const top20Share=entries.slice(0,top20pctN).reduce((s,x)=>s+x[1],0)/totBook;
  const medianBook=nAdv?entries[Math.floor(nAdv/2)][1]:0;
  // active advisors per month + dormancy
  const activeByMonth=am.map(x=>new Set(advRows.filter(r=>r[C.m]===x.i).map(r=>D('adv',r[C.adv]))).size);
  const lastIdx=am.length?am[am.length-1].i:null;
  const recentWindow=am.slice(-3).map(x=>x.i);
  const priorWindow=am.slice(0,-3).map(x=>x.i);
  const advRecent=new Set(advRows.filter(r=>recentWindow.includes(r[C.m])).map(r=>D('adv',r[C.adv])));
  const dormant=[];
  for(const [a,v] of entries){
    if(advRecent.has(a))continue;
    const rr=advRows.filter(r=>D('adv',r[C.adv])===a);
    if(!rr.length)continue;
    const lastM=Math.max(...rr.map(r=>r[C.m]));
    const gapMonths=am.length?am.filter(x=>x.i>lastM).length:0;
    dormant.push({a,book:v,nop:rr.length,last:DB.months[lastM],gap:gapMonths});
  }
  dormant.sort((x,y)=>y.book-x.book);
  const dormantBook=dormant.reduce((s,x)=>s+x.book,0);
  document.getElementById('pgbody').innerHTML=`
    <div class="kpis">
      <div class="kpi"><div class="klabel">Advisors with business</div><div class="kval">${num(nAdv)}</div><div class="ksub">named advisors in the current view</div></div>
      <div class="kpi"><div class="klabel">Top 20% carry</div><div class="kval">${pct(top20Share)}</div>${ragChip(top20Share<=.55?'g':top20Share<=.75?'a':'r',top20Share<=.55?'Well spread':top20Share<=.75?'Watch':'Top-heavy')}<div class="ksub">share of ${metricName()} from the top ${num(top20pctN)} advisors</div></div>
      <div class="kpi"><div class="klabel">Median advisor book</div><div class="kval">${inr(medianBook)}</div><div class="ksub">half of advisors sit below this</div></div>
      <div class="kpi"><div class="klabel">Gone quiet</div><div class="kval">${num(dormant.length)}</div>${ragChip(nAdv&&dormant.length/nAdv<=.2?'g':nAdv&&dormant.length/nAdv<=.4?'a':'r','Last 3 months')}<div class="ksub">no business in the most recent 3 months in view</div></div>
      <div class="kpi"><div class="klabel">Book behind them</div><div class="kval">${inr(dormantBook)}</div><div class="ksub">${metricName()} those quiet advisors once wrote</div></div>
    </div>
    <div class="grid g21">
      <div class="card"><h3>Producing advisors, month on month</h3><div class="csub">Distinct advisors writing business each month (bars) against ${metricName()} per producing advisor (line). Rising premium on a flat advisor count means you are squeezing the same people harder.</div><div class="chartbox tall"><canvas id="cA1"></canvas></div></div>
      <div class="card"><h3>Productivity concentration</h3><div class="csub">Cumulative share of ${metricName()} as advisors are added, largest first</div><div class="chartbox tall"><canvas id="cA2"></canvas></div></div>
    </div>
    <div class="grid g2">
      <div class="card"><h3>Volume vs ticket size</h3><div class="csub">Each dot is an advisor (5+ policies). Right = sells more; up = sells bigger. The two need different coaching — quadrant lines sit at the median of each.</div><div class="chartbox tall"><canvas id="cA3"></canvas></div></div>
      <div class="card"><h3>Advisor book distribution</h3><div class="csub">How many advisors fall in each ${metricName()} band</div><div class="chartbox tall"><canvas id="cA4"></canvas></div></div>
    </div>
    <div class="grid g2">
      <div class="card"><h3>Top 25 advisors</h3><div class="csub">Ranked by ${metricName()} in the current view</div>
        <div class="tscroll" style="max-height:420px"><table class="tbl" id="advTop"></table></div></div>
      <div class="card"><h3>Gone quiet — no business in the last 3 months</h3><div class="csub">Advisors who produced earlier in the period but have written nothing recently. Ranked by the book they used to carry, so re-activation effort goes where it pays.</div>
        <div class="tscroll" style="max-height:420px"><table class="tbl" id="advDorm"></table></div></div>
    </div>`;
  // active advisors + productivity per advisor
  const prodPer=am.map((x,j)=>{const v=advRows.filter(r=>r[C.m]===x.i).reduce((s,r)=>s+mv(r),0);return activeByMonth[j]?v/activeByMonth[j]:0});
  mkChart('cA1',{data:{labels:am.map(x=>mLabel(x.m)),datasets:[
    {type:'bar',label:'Producing advisors',data:activeByMonth,backgroundColor:accentSoft()+'99',borderRadius:4,order:2,
      datalabels:{formatter:v=>num(v)}},
    {type:'line',label:`${metricName()} per advisor`,data:prodPer,yAxisID:'y2',borderColor:PAL.navy,pointRadius:3,tension:.3,order:1,datalabels:{display:false}}
  ]},options:{maintainAspectRatio:false,interaction:{mode:'index',intersect:false},
    plugins:{tooltip:{callbacks:{label:c=>c.dataset.yAxisID==='y2'?` ${c.dataset.label}: ${inr(c.parsed.y)}`:` ${c.dataset.label}: ${num(c.parsed.y)}`}}},
    scales:{y:{ticks:{callback:num},grid:{color:PAL.grid},title:{display:true,text:'Advisors'}},
      y2:{position:'right',grid:{display:false},ticks:{callback:v=>inr(v)}},x:{grid:{display:false}}}}});
  // Lorenz for advisors
  const steps=50;let cum=0,ci=0;const pts=[{x:0,y:0}];
  for(let s2=1;s2<=steps;s2++){
    const upto=Math.round(nAdv*s2/steps);
    while(ci<upto){cum+=entries[ci][1];ci++}
    pts.push({x:s2/steps*100,y:cum/totBook*100});
  }
  mkChart('cA2',{type:'line',data:{datasets:[
    {label:'Actual',data:pts,borderColor:accent(),backgroundColor:accent()+'22',fill:true,pointRadius:0,tension:.15,datalabels:{display:false}},
    {label:'Perfectly even',data:[{x:0,y:0},{x:100,y:100}],borderColor:PAL.muted,borderDash:[5,5],pointRadius:0,datalabels:{display:false}}]},
    options:{maintainAspectRatio:false,parsing:false,
      plugins:{tooltip:{callbacks:{label:c=>` Top ${c.parsed.x.toFixed(1)}% of advisors → ${c.parsed.y.toFixed(1)}% of premium`}}},
      scales:{x:{type:'linear',max:100,ticks:{callback:v=>v+'%'},title:{display:true,text:'% of advisors (largest first)'},grid:{color:PAL.grid}},
        y:{max:100,ticks:{callback:v=>v+'%'},title:{display:true,text:'% of '+metricName()},grid:{color:PAL.grid}}}}});
  // scatter: NOP vs ATS
  const scat=entries.filter(([a])=>cnt[a]>=5).map(([a,v])=>({x:cnt[a],y:v/cnt[a],a}));
  const medNop=scat.length?[...scat].sort((p,q)=>p.x-q.x)[Math.floor(scat.length/2)].x:0;
  const medAts=scat.length?[...scat].sort((p,q)=>p.y-q.y)[Math.floor(scat.length/2)].y:0;
  mkChart('cA3',{type:'scatter',data:{datasets:[
    {label:'Advisor',data:scat,backgroundColor:accent()+'BB',pointRadius:4,pointHoverRadius:6,datalabels:{display:false}},
    {label:'Median policies',data:[{x:medNop,y:0},{x:medNop,y:Math.max(...scat.map(s2=>s2.y),1)}],type:'line',borderColor:PAL.muted,borderDash:[4,4],pointRadius:0,borderWidth:1,datalabels:{display:false}},
    {label:'Median ticket',data:[{x:0,y:medAts},{x:Math.max(...scat.map(s2=>s2.x),1),y:medAts}],type:'line',borderColor:PAL.muted,borderDash:[4,4],pointRadius:0,borderWidth:1,datalabels:{display:false}}
  ]},options:{maintainAspectRatio:false,parsing:false,
    plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>{const p=c.raw;return p.a?` ${p.a}: ${num(p.x)} policies · ${inr(p.y)} avg ticket`:''}}}},
    scales:{x:{type:'linear',title:{display:true,text:'Policies written'},grid:{color:PAL.grid},ticks:{callback:num}},
      y:{title:{display:true,text:'Average ticket size'},grid:{color:PAL.grid},ticks:{callback:v=>inr(v)}}}}});
  // book distribution
  const bandsA=[['< ₹5 L',0,5e5],['₹5–25 L',5e5,25e5],['₹25 L–1 Cr',25e5,1e7],['₹1–3 Cr',1e7,3e7],['₹3 Cr+',3e7,Infinity]];
  const bandCounts=bandsA.map(([,lo,hi])=>entries.filter(([,v])=>v>=lo&&v<hi).length);
  mkChart('cA4',{type:'bar',data:{labels:bandsA.map(b=>b[0]),datasets:[{data:bandCounts,
    backgroundColor:[PAL.blueTint,PAL.blueSoft,PAL.blue,PAL.navy,PAL.amber],borderRadius:6,datalabels:{formatter:v=>num(v)}}]},
    options:{maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>` ${num(c.parsed.y)} advisors`}}},
      scales:{y:{ticks:{callback:num},grid:{color:PAL.grid}},x:{grid:{display:false}}}}});
  // top 25 table
  const top25=entries.slice(0,25).map(([a,v],i)=>{
    const rr=advRows.filter(r=>D('adv',r[C.adv])===a);
    const iss=rr.filter(r=>stBucket(D('st',r[C.st]))==='Issued').length;
    return{i:i+1,a,book:v,nop:cnt[a],ats:v/cnt[a],sh:v/totBook,iss:rr.length?iss/rr.length:0,
      br:[...new Set(rr.map(r=>D('b',r[C.b])))][0]||'—'};
  });
  renderSortTable('advTop',[
    {h:'#',f:r=>r.i,k:'i',num:1},
    {h:'Advisor',f:r=>esc(r.a),k:'a'},
    {h:'Branch',f:r=>esc(r.br),k:'br'},
    {h:metricName(),f:r=>inr(r.book),k:'book',num:1},
    {h:'NOP',f:r=>num(r.nop),k:'nop',num:1},
    {h:'ATS',f:r=>inr(r.ats),k:'ats',num:1},
    {h:'% Issued',f:r=>`<span class="chip ${r.iss>=.85?'g':r.iss>=.7?'a':'r'}">${pct(r.iss)}</span>`,k:'iss',num:1},
    {h:'% of book',f:r=>pct(r.sh),k:'sh',num:1},
  ],top25);
  renderSortTable('advDorm',[
    {h:'Advisor',f:r=>esc(r.a),k:'a'},
    {h:'Last month with business',f:r=>mLabel(r.last),k:'last'},
    {h:'Months quiet',f:r=>`<span class="chip ${r.gap<=3?'a':'r'}">${num(r.gap)}</span>`,k:'gap',num:1},
    {h:'Book written',f:r=>inr(r.book),k:'book',num:1},
    {h:'NOP',f:r=>num(r.nop),k:'nop',num:1},
  ],dormant.slice(0,60));
  if(!dormant.length)document.getElementById('advDorm').innerHTML='<tr><td style="color:var(--muted);padding:20px">Every advisor with business in this view has written something in the last three months.</td></tr>';
  if(!nAdv)document.getElementById('advTop').innerHTML='<tr><td style="color:var(--muted);padding:20px">No named advisors in the current view.</td></tr>';
}
