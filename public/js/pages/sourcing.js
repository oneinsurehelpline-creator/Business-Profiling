// OneInsure Business Profiling Dashboard
// pages/sourcing.js
// Loaded as a classic script; globals are shared across files in load order (see index.html).

// ============ PAGE 5 — SOURCING ============
function renderP5(host,rows){
  host.innerHTML=pageShell(4,`<p>Where the business originates: which branches produce it, which lead channels feed it, and how customers pay. Click any branch row to see its trend and sub-branch split.</p>`);
  document.getElementById('pgbody').innerHTML=`
    <div class="grid g12">
      <div class="card"><h3>Branch leaderboard</h3><div class="csub">All branches in view · click a row to inspect, click again to reset</div>
        <input class="searchbox" id="brSearch" placeholder="Search branch…" style="margin-bottom:10px">
        <div class="tscroll" style="max-height:470px"><table class="tbl" id="brTbl"></table></div></div>
      <div>
        <div class="card" style="margin-bottom:16px"><h3 id="brTrendTitle">Branch trend</h3><div class="csub">${metricName()} and policies, month on month</div><div class="chartbox"><canvas id="c1"></canvas></div></div>
        <div class="card" style="margin-bottom:16px"><h3 id="sbTrendTitle">Sub-branch trend</h3><div class="csub">Top sub-branches by ${metricName()}; rest grouped as Others</div><div class="chartbox"><canvas id="c4"></canvas></div></div>
        <div class="card"><h3 id="sbTitle">Sub-branch split</h3><div class="csub">Within the selected branch</div><div class="tscroll" style="max-height:230px"><table class="tbl" id="sbTbl"></table></div></div>
      </div>
    </div>
    <div class="grid g21">
      <div class="card"><h3>Lead source contribution</h3><div class="csub">Top channels by ${metricName()} — the direct answer to “where do we get our business from”</div><div class="chartbox tall"><canvas id="c2"></canvas></div></div>
      <div class="card"><h3>Payment route</h3><div class="csub">Online vs offline instruments (share of policies), 100% stacked</div><div class="chartbox tall"><canvas id="c3"></canvas></div></div>
    </div>`;
  const byBr=groupSum(rows,r=>D('b',r[C.b]),mv);
  const lb=Object.keys(byBr).map(b=>{
    const rr=rows.filter(r=>D('b',r[C.b])===b);
    return{b,m:byBr[b],nop:rr.length,ats:rr.length?byBr[b]/rr.length:0};
  }).sort((a,b)=>b.m-a.m);
  if(!selBranch||!byBr[selBranch])selBranch=lb.length?lb[0].b:null;
  const drawBrTable=q=>{
    const data=lb.filter(x=>!q||x.b.toLowerCase().includes(q.toLowerCase()));
    renderSortTable('brTbl',[
      {h:'#',f:(r,i)=>i+1,k:null},
      {h:'Branch',f:r=>esc(r.b),k:'b'},
      {h:metricName(),f:r=>inr(r.m),k:'m',num:1},
      {h:'NOP',f:r=>num(r.nop),k:'nop',num:1},
      {h:'ATS',f:r=>inr(r.ats),k:'ats',num:1},
    ],data,{rowClass:r=>r.b===selBranch?'sel':'',onClick:r=>{
      selBranch=(selBranch===r.b)?(lb.length?lb[0].b:null):r.b;
      drawBranchDetail();drawBrTable(document.getElementById('brSearch').value);
    }});
  };
  const drawBranchDetail=()=>{
    const rr=rows.filter(r=>D('b',r[C.b])===selBranch);
    document.getElementById('brTrendTitle').textContent='Branch trend — '+selBranch;
    document.getElementById('sbTitle').textContent='Sub-branch split — '+selBranch;
    const am=activeMonths(rows);
    mkChart('c1',{data:{labels:am.map(x=>mLabel(x.m)),datasets:[
      {type:'bar',label:metricName(),data:am.map(x=>rr.filter(r=>r[C.m]===x.i).reduce((s,r)=>s+mv(r),0)),backgroundColor:accent()+'CC',borderRadius:5,order:2},
      {type:'line',label:'NOP',data:am.map(x=>rr.filter(r=>r[C.m]===x.i).length),yAxisID:'y2',borderColor:PAL.navy,pointRadius:3,tension:.3,order:1}]},
      options:{maintainAspectRatio:false,interaction:{mode:'index',intersect:false},
        plugins:{tooltip:{callbacks:{label:c=>c.dataset.yAxisID==='y2'?` NOP: ${num(c.parsed.y)}`:` ${metricName()}: ${inr(c.parsed.y)}`}}},
        scales:{y:moneyAxis(),y2:{position:'right',grid:{display:false}},x:{grid:{display:false}}}}});
    const sb=Object.entries(groupSum(rr,r=>D('sb',r[C.sb]),mv)).sort((a,b)=>b[1]-a[1]).map(([s,m])=>{
      const n=rr.filter(r=>D('sb',r[C.sb])===s).length;return{s,m,nop:n,ats:n?m/n:0}});
    renderSortTable('sbTbl',[
      {h:'Sub-branch',f:r=>esc(r.s),k:'s'},
      {h:metricName(),f:r=>inr(r.m),k:'m',num:1},
      {h:'NOP',f:r=>num(r.nop),k:'nop',num:1},
      {h:'ATS',f:r=>inr(r.ats),k:'ats',num:1},
    ],sb);
    document.getElementById('sbTrendTitle').textContent='Sub-branch trend — '+selBranch;
    const sbSum=groupSum(rr,r=>D('sb',r[C.sb]),mv);
    const topSb=topN(sbSum,6).filter(x=>x[0]!=='Others').map(x=>x[0]);
    const stackSb=topSb.map((s,i)=>({label:s,data:am.map(x=>rr.filter(r=>r[C.m]===x.i&&D('sb',r[C.sb])===s).reduce((a,r)=>a+mv(r),0)),backgroundColor:SERIES[i%SERIES.length],borderRadius:3}));
    const othersSb={label:'Others',data:am.map(x=>rr.filter(r=>r[C.m]===x.i&&!topSb.includes(D('sb',r[C.sb]))).reduce((a,r)=>a+mv(r),0)),backgroundColor:'#C7D2E4',borderRadius:3};
    mkChart('c4',{type:'bar',data:{labels:am.map(x=>mLabel(x.m)),datasets:[...stackSb,othersSb]},options:{maintainAspectRatio:false,
      plugins:{tooltip:tipMoney},scales:{x:{stacked:true,grid:{display:false}},y:{stacked:true,...moneyAxis()}}}});
  };
  drawBrTable('');drawBranchDetail();
  document.getElementById('brSearch').addEventListener('input',e=>drawBrTable(e.target.value));
  // lead source
  const ls=topN(groupSum(rows.filter(r=>D('ls',r[C.ls])!=='Unknown'),r=>D('ls',r[C.ls]),mv),12);
  mkChart('c2',{type:'bar',data:{labels:ls.map(x=>x[0]),datasets:[{data:ls.map(x=>x[1]),backgroundColor:ls.map((_,i)=>i%2?accentSoft():accent()),borderRadius:5}]},
    options:{indexAxis:'y',maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:tipMoneyX},
      scales:{x:{ticks:{callback:v=>inr(v)},grid:{color:PAL.grid}},y:{grid:{display:false},ticks:{font:{size:10.5}}}}}});
  mkMixColumn('c3',[
    {title:'Share of policies',obj:groupCnt(rows.filter(r=>D('oo',r[C.oo])!=='Unknown'),r=>D('oo',r[C.oo])),fmt:v=>num(v)+' policies'},
  ],6);
}
