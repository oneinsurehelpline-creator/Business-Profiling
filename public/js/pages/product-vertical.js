// OneInsure Business Profiling Dashboard
// pages/product-vertical.js
// Loaded as a classic script; globals are shared across files in load order (see index.html).

// ============ PAGE 3 — PRODUCT & VERTICAL ============
function renderP3(host,rows){
  host.innerHTML=pageShell(2,`<p>Composition of the book: which product families and business verticals carry premium and volume — and how they intersect.</p>`);
  document.getElementById('pgbody').innerHTML=`
    <div class="grid g2">
      <div class="card"><h3>Product-type mix</h3><div class="csub">Share of ${metricName()} · share of policies, 100% stacked</div>
        <div class="chartbox"><canvas id="c1"></canvas></div></div>
      <div class="card"><h3>Vertical mix</h3><div class="csub">Share of ${metricName()} · share of policies (top 8), 100% stacked</div>
        <div class="chartbox"><canvas id="c3"></canvas></div></div>
    </div>
    <div class="card"><h3>Vertical × product-type heatmap</h3><div class="csub">${metricName()} — darker cells carry more premium. Shows which vertical drives which product family.</div>
      <div style="overflow:auto"><table class="hm" id="hm"></table></div></div>`;
  mkMixColumn('c1',[
    {title:`By ${LENS==='w'?'WAPI':'AWAPI'}`,obj:groupSum(rows,r=>D('pt',r[C.pt]),mv),fmt:inr},
    {title:'By NOP',obj:groupCnt(rows,r=>D('pt',r[C.pt])),fmt:v=>num(v)+' policies'},
  ],6);
  mkMixColumn('c3',[
    {title:`By ${LENS==='w'?'WAPI':'AWAPI'}`,obj:groupSum(rows,r=>D('v',r[C.v]),mv),fmt:inr},
    {title:'By NOP',obj:groupCnt(rows,r=>D('v',r[C.v])),fmt:v=>num(v)+' policies'},
  ],8);
  // heatmap
  const pts=[...new Set(rows.map(r=>D('pt',r[C.pt])))].sort();
  const vsAll=Object.entries(groupSum(rows,r=>D('v',r[C.v]),mv)).sort((a,b)=>b[1]-a[1]).slice(0,12).map(x=>x[0]);
  const cell={};let mx=0;
  for(const r of rows){const k=D('v',r[C.v])+'|'+D('pt',r[C.pt]);cell[k]=(cell[k]||0)+mv(r);if(vsAll.includes(D('v',r[C.v])))mx=Math.max(mx,cell[k])}
  const base=LENS==='w'?[46,90,172]:[201,130,27];
  let h=`<tr><th style="text-align:left">Vertical</th>${pts.map(p=>`<th>${p}</th>`).join('')}<th>Total</th></tr>`;
  for(const v of vsAll){
    let tot=0;
    h+=`<tr><td class="rowlabel">${esc(v)}</td>`+pts.map(p=>{
      const x=cell[v+'|'+p]||0;tot+=x;const t=mx?Math.pow(x/mx,.55):0;
      const bg=`rgba(${base[0]},${base[1]},${base[2]},${(t*.92).toFixed(2)})`;
      return`<td style="background:${bg};color:${t>.55?'#fff':'var(--ink)'}">${x?inr(x):'·'}</td>`}).join('')+`<td style="font-weight:700">${inr(tot)}</td></tr>`;
  }
  document.getElementById('hm').innerHTML=h;
}
