// OneInsure Business Profiling Dashboard
// pages/insurer.js
// Loaded as a classic script; globals are shared across files in load order (see index.html).

// ============ PAGE 2 — INSURER ============
function renderP2(host,rows){
  host.innerHTML=pageShell(1,`<p>Which insurance partners drive the book, how their mix is shifting month on month, and who is gaining or losing momentum.</p>`);
  const byIns=groupSum(rows,r=>D('ins',r[C.ins]),mv);
  const top8=topN(byIns,8).filter(x=>x[0]!=='Others').map(x=>x[0]);
  document.getElementById('pgbody').innerHTML=`
    <div class="grid g21">
      <div class="card"><h3>Insurer contribution, month on month</h3><div class="csub">Top 8 insurers by ${metricName()}; rest grouped as Others</div><div class="chartbox tall"><canvas id="c1"></canvas></div></div>
      <div class="card"><h3>Insurer mix</h3><div class="csub">Share of ${metricName()} · share of policies, 100% stacked</div>
        <div class="chartbox short"><canvas id="c2"></canvas></div></div>
    </div>
    <div class="card"><h3>Insurer leaderboard</h3><div class="csub">Sorted by ${metricName()} — click headers to re-sort. Momentum compares the two most recent months in view.</div>
      <div class="tscroll"><table class="tbl" id="insTbl"></table></div></div>`;
  const am=activeMonths(rows);
  const stack=top8.map((ins,i)=>({label:ins,data:am.map(x=>rows.filter(r=>r[C.m]===x.i&&D('ins',r[C.ins])===ins).reduce((s,r)=>s+mv(r),0)),backgroundColor:SERIES[i%SERIES.length],borderRadius:3}));
  const others={label:'Others',data:am.map(x=>rows.filter(r=>r[C.m]===x.i&&!top8.includes(D('ins',r[C.ins]))).reduce((s,r)=>s+mv(r),0)),backgroundColor:'#C7D2E4',borderRadius:3};
  mkChart('c1',{type:'bar',data:{labels:am.map(x=>mLabel(x.m)),datasets:[...stack,others]},options:{maintainAspectRatio:false,
    plugins:{tooltip:tipMoney},scales:{x:{stacked:true,grid:{display:false}},y:{stacked:true,...moneyAxis()}}}});
  mkMixColumn('c2',[
    {title:`By ${LENS==='w'?'WAPI':'AWAPI'}`,obj:byIns,fmt:inr},
    {title:'By NOP',obj:groupCnt(rows,r=>D('ins',r[C.ins])),fmt:v=>num(v)+' policies'},
  ]);
  // leaderboard
  const last2=am.slice(-2);
  const lb=Object.keys(byIns).map(ins=>{
    const rr=rows.filter(r=>D('ins',r[C.ins])===ins);
    const nop=rr.length, m=byIns[ins];
    const [p,l]=last2.length===2?last2:[null,null];
    const prev=p?rr.filter(r=>r[C.m]===p.i).reduce((s,r)=>s+mv(r),0):0;
    const cur=l?rr.filter(r=>r[C.m]===l.i).reduce((s,r)=>s+mv(r),0):0;
    const g=prev>0?(cur-prev)/prev:null;
    return{ins,nop,m,ats:nop?m/nop:0,g};
  }).sort((a,b)=>b.m-a.m);
  renderSortTable('insTbl',[
    {h:'Insurer',f:r=>esc(r.ins),k:'ins'},
    {h:metricName(),f:r=>inr(r.m),k:'m',num:1},
    {h:'NOP',f:r=>num(r.nop),k:'nop',num:1},
    {h:'ATS',f:r=>inr(r.ats),k:'ats',num:1},
    {h:'MoM momentum',f:r=>r.g==null?'<span style="color:#A6B3C9">new / n.a.</span>':`<span class="chip ${ragGrow(r.g)}">${r.g>=0?'▲':'▼'} ${pct(Math.abs(r.g),1)}</span>`,k:'g',num:1},
  ],lb);
}
