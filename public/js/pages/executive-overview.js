// OneInsure Business Profiling Dashboard
// pages/executive-overview.js
// Loaded as a classic script; globals are shared across files in load order (see index.html).

// ============ PAGE 1 — EXECUTIVE OVERVIEW ============
function renderP1(host,rows){
  const W=rows.reduce((s,r)=>s+r[C.w],0), AW=rows.reduce((s,r)=>s+r[C.aw],0);
  const M=LENS==='w'?W:AW, NOP=rows.length, ATS=NOP?M/NOP:0;
  const QR=W?AW/W:0;
  const issued=rows.filter(r=>D('st',r[C.st]).toLowerCase().startsWith('issued')||D('st',r[C.st])==='Re-Issued').length;
  const IR=NOP?issued/NOP:0;
  const am0=activeMonths(rows);
  const latest0=am0[am0.length-1], prev0=am0[am0.length-2];
  const periodNote=latest0?`<p style="margin-top:6px"><b>Currently showing:</b> ${mLabel(latest0.m)}${prev0?' (vs '+mLabel(prev0.m)+' for month-on-month reads below)':''} — based on the latest month present in the current filter.</p>`:'';
  host.innerHTML=pageShell(0,`<p>Board-level summary of premium, volume and quality across the ${LENS==='w'?'gross':'quality-adjusted'} lens. Toggle the lens above to re-read every figure through Adjusted WAPI.</p>${periodNote}`);
  document.getElementById('pgbody').innerHTML=`
    <div class="kpis">
      <div class="kpi"><div class="klabel">Total ${metricName()}</div><div class="kval">${inr(M)}</div><div class="ksub">across ${num(NOP)} policies</div></div>
      <div class="kpi"><div class="klabel">Policies (NOP)</div><div class="kval">${num(NOP)}</div><div class="ksub">insurance products only</div></div>
      <div class="kpi"><div class="klabel">Avg Ticket Size</div><div class="kval">${inr(ATS)}</div><div class="ksub">${metricName()} ÷ NOP</div></div>
      <div class="kpi"><div class="klabel">Quality Realisation</div><div class="kval">${pct(QR)}</div>${ragChip(ragQR(QR),QR>=.9?'Healthy':QR>=.75?'Watch':'At risk')}<div class="ksub">Adjusted ÷ Gross WAPI</div></div>
      <div class="kpi"><div class="klabel">Issuance Rate</div><div class="kval">${pct(IR)}</div>${ragChip(ragIssue(IR),IR>=.85?'Healthy':IR>=.70?'Watch':'At risk')}<div class="ksub">Issued ÷ all logged</div></div>
    </div>
    <div class="grid g21">
      <div class="card"><h3>Premium & volume, month on month</h3><div class="csub">${metricName()} (bars, clustered by FY, labelled in ₹ Cr) with policy count overlaid</div><div class="chartbox tall"><canvas id="c1"></canvas></div></div>
      <div class="card"><h3>Average ticket size trend</h3><div class="csub">By month, one line per financial year</div><div class="chartbox tall"><canvas id="c2"></canvas></div></div>
    </div>
    <div style="font-size:10.5px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:var(--accent);margin:26px 0 8px">Month-on-month momentum</div>
    <div class="kpis" id="momKpis"></div>
    <div style="font-size:10.5px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:var(--accent);margin:26px 0 8px">FY-to-date — this year vs last year</div>
    <div class="kpis" id="ytdKpis"></div>
    <div class="card" style="margin-top:6px">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap">
        <div><h3>What moved the FYTD number</h3><div class="csub">Decomposes the year-on-year FYTD swing in ${metricName()} into the parts that added and subtracted. Green builds, red drags — the bar heights sum from last year's total to this year's.</div></div>
        <select id="wfDim" onchange="setWfDim(this.value)" style="font-family:inherit;font-size:12px;font-weight:600;color:var(--ink);border:1px solid var(--line);border-radius:7px;padding:6px 10px;background:var(--card)">
          <option value="pt"${WFDIM==='pt'?' selected':''}>By product type</option>
          <option value="v"${WFDIM==='v'?' selected':''}>By vertical</option>
          <option value="b"${WFDIM==='b'?' selected':''}>By branch</option>
          <option value="ins"${WFDIM==='ins'?' selected':''}>By insurer</option>
          <option value="ls"${WFDIM==='ls'?' selected':''}>By lead source</option>
        </select>
      </div>
      <div class="chartbox tall"><canvas id="cWf"></canvas></div>
      <div class="note" id="wfNote"></div>
    </div>
    <div class="grid g2" style="margin-top:6px">
      <div class="card"><h3>Quarterly seasonality</h3><div class="csub">Share of each FY's ${metricName()} landing in each quarter. A book that leans hard on Q4 is a book that can be rescued — or wrecked — in its last six weeks.</div><div class="chartbox"><canvas id="cSeason"></canvas></div></div>
      <div class="card"><h3>Current business mix</h3><div class="csub">${metricName()} share by product type — current filtered view</div><div class="chartbox short"><canvas id="cMix"></canvas></div></div>
    </div>
    <div class="card"><h3>Desired vs current mix</h3><div class="csub">Type your target % per product line — saved in this browser and compared live against the actual mix</div>
      <div class="tscroll"><table class="tbl" id="mixTbl"></table></div>
      <div class="ksub" id="mixTotalNote" style="margin-top:10px"></div></div>`;
  // combo: month-of-FY clustering -> x = Apr..Mar labels, bars per FY
  const fys=DB.dicts.fy;
  const FYM=['04','05','06','07','08','09','10','11','12','01','02','03'];
  const xl=['Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec','Jan','Feb','Mar'];
  const barSets=fys.map((fy,fi)=>{
    const data=FYM.map(mm=>{
      let s=0;for(const r of rows){const ym=DB.months[r[C.m]];if(D('fy',r[C.fy])===fy&&ym.slice(5)===mm)s+=mv(r)}return s||null});
    return{type:'bar',label:fy.replace('FY_','FY '),data,backgroundColor:fi===0?accentSoft()+'99':accent(),borderRadius:5,order:2,
      datalabels:{formatter:v=>v==null?'':(v/1e7).toFixed(1)}};
  });
  const nopSets=fys.map((fy,fi)=>{
    const data=FYM.map(mm=>{let s=0;for(const r of rows){const ym=DB.months[r[C.m]];if(D('fy',r[C.fy])===fy&&ym.slice(5)===mm)s++}return s||null});
    return{type:'line',label:'NOP '+fy.replace('FY_',''),data,yAxisID:'y2',borderColor:fi===0?PAL.muted:PAL.navy,borderDash:fi===0?[5,4]:[],pointRadius:3,tension:.3,order:1};
  });
  mkChart('c1',{data:{labels:xl,datasets:[...barSets,...nopSets]},options:{
    maintainAspectRatio:false,interaction:{mode:'index',intersect:false},
    plugins:{tooltip:{callbacks:{label:c=>c.dataset.yAxisID==='y2'?` ${c.dataset.label}: ${num(c.parsed.y)}`:` ${c.dataset.label}: ${inr(c.parsed.y)}`}}},
    scales:{y:moneyAxis(),y2:{position:'right',grid:{display:false},ticks:{callback:num}},x:{grid:{display:false}}}}});
  const atsSets=fys.map((fy,fi)=>{
    const data=FYM.map(mm=>{let s=0,n=0;for(const r of rows){const ym=DB.months[r[C.m]];if(D('fy',r[C.fy])===fy&&ym.slice(5)===mm){s+=mv(r);n++}}return n?s/n:null});
    return{label:fy.replace('FY_','FY '),data,borderColor:fi===0?accentSoft():accent(),backgroundColor:(fi===0?accentSoft():accent())+'22',fill:true,tension:.32,pointRadius:3};
  });
  mkChart('c2',{type:'line',data:{labels:xl,datasets:atsSets},options:{maintainAspectRatio:false,
    plugins:{tooltip:tipMoney},scales:{y:moneyAxis(),x:{grid:{display:false}}}}});

  // ---- Month-on-month momentum (WAPI, NOP, ATS) ----
  const growChip=g=>g==null?'<span class="chip" style="color:var(--muted)">n.a.</span>':`<span class="chip ${ragGrow(g)}">${g>=0?'▲':'▼'} ${pct(Math.abs(g),1)}</span>`;
  const grow=(c,p)=>(p==null||!p)?null:(c-p)/p;
  function monthAgg(mIdx){const rr=rows.filter(r=>r[C.m]===mIdx);const w=rr.reduce((s,r)=>s+mv(r),0);const n=rr.length;return{w,n,ats:n?w/n:0}}
  const curAgg=latest0?monthAgg(latest0.i):{w:0,n:0,ats:0};
  const prevAgg=prev0?monthAgg(prev0.i):null;
  const wG=grow(curAgg.w,prevAgg?.w), nG=grow(curAgg.n,prevAgg?.n), aG=grow(curAgg.ats,prevAgg?.ats);
  document.getElementById('momKpis').innerHTML=`
    <div class="kpi"><div class="klabel">${metricName()}${latest0?' — '+mLabel(latest0.m):''}</div><div class="kval">${inr(curAgg.w)}</div>${growChip(wG)}<div class="ksub">vs ${prev0?mLabel(prev0.m):'prior month'}: ${prevAgg?inr(prevAgg.w):'–'}</div></div>
    <div class="kpi"><div class="klabel">NOP${latest0?' — '+mLabel(latest0.m):''}</div><div class="kval">${num(curAgg.n)}</div>${growChip(nG)}<div class="ksub">vs ${prev0?mLabel(prev0.m):'prior month'}: ${prevAgg?num(prevAgg.n):'–'}</div></div>
    <div class="kpi"><div class="klabel">ATS${latest0?' — '+mLabel(latest0.m):''}</div><div class="kval">${inr(curAgg.ats)}</div>${growChip(aG)}<div class="ksub">vs ${prev0?mLabel(prev0.m):'prior month'}: ${prevAgg?inr(prevAgg.ats):'–'}</div></div>`;

  // ---- FY-to-date: this year vs last year (cumulative, same elapsed months) ----
  const fysSorted=[...DB.dicts.fy].sort();
  const curFY=fysSorted[fysSorted.length-1], lastFY=fysSorted.length>1?fysSorted[fysSorted.length-2]:null;
  const latestMM=latest0?latest0.m.slice(5):FYM[0];
  const cutoff=FYM.indexOf(latestMM);
  const elapsed=FYM.slice(0,cutoff+1);
  function fyAgg(fy){if(!fy)return null;const rr=rows.filter(r=>D('fy',r[C.fy])===fy&&elapsed.includes(DB.months[r[C.m]].slice(5)));const w=rr.reduce((s,r)=>s+mv(r),0);const n=rr.length;return{w,n,ats:n?w/n:0}}
  const curFYTD=fyAgg(curFY), lastFYTD=fyAgg(lastFY);
  const wG2=grow(curFYTD?.w,lastFYTD?.w), nG2=grow(curFYTD?.n,lastFYTD?.n), aG2=grow(curFYTD?.ats,lastFYTD?.ats);
  const elapsedLbl=cutoff>0?xl[0]+' to '+xl[cutoff]:xl[0];
  document.getElementById('ytdKpis').innerHTML=`
    <div class="kpi"><div class="klabel">${metricName()} FYTD (${curFY?.replace('FY_','FY ')||'–'})</div><div class="kval">${inr(curFYTD?.w)}</div>${growChip(wG2)}<div class="ksub">${lastFY?lastFY.replace('FY_','FY '):'last FY'} same period: ${lastFYTD?inr(lastFYTD.w):'–'}</div></div>
    <div class="kpi"><div class="klabel">NOP FYTD (${curFY?.replace('FY_','FY ')||'–'})</div><div class="kval">${num(curFYTD?.n)}</div>${growChip(nG2)}<div class="ksub">${lastFY?lastFY.replace('FY_','FY '):'last FY'} same period: ${lastFYTD?num(lastFYTD.n):'–'}</div></div>
    <div class="kpi"><div class="klabel">ATS FYTD (${curFY?.replace('FY_','FY ')||'–'})</div><div class="kval">${inr(curFYTD?.ats)}</div>${growChip(aG2)}<div class="ksub">${lastFY?lastFY.replace('FY_','FY '):'last FY'} same period: ${lastFYTD?inr(lastFYTD.ats):'–'}</div></div>`;
  document.querySelector('#ytdKpis').insertAdjacentHTML('beforebegin',`<div class="ksub" style="margin:-4px 0 10px">Elapsed months this FY: ${elapsedLbl} (${elapsed.length} of 12)</div>`);

  // ---- Growth waterfall: what moved the FYTD number ----
  const wfKey=WFDIM;
  const curRows=rows.filter(r=>D('fy',r[C.fy])===curFY&&elapsed.includes(DB.months[r[C.m]].slice(5)));
  const lastRows=lastFY?rows.filter(r=>D('fy',r[C.fy])===lastFY&&elapsed.includes(DB.months[r[C.m]].slice(5))):[];
  const curBy=groupSum(curRows,r=>D(wfKey,r[C[wfKey]]),mv);
  const lastBy=groupSum(lastRows,r=>D(wfKey,r[C[wfKey]]),mv);
  const allCats=[...new Set([...Object.keys(curBy),...Object.keys(lastBy)])];
  let deltas=allCats.map(c2=>({c:c2,d:(curBy[c2]||0)-(lastBy[c2]||0)})).filter(x=>x.d!==0)
    .sort((a,b)=>Math.abs(b.d)-Math.abs(a.d));
  const KEEP=9;
  if(deltas.length>KEEP){
    const rest=deltas.slice(KEEP).reduce((s,x)=>s+x.d,0);
    deltas=deltas.slice(0,KEEP);
    if(rest!==0)deltas.push({c:`Other ${DRILL_PLURAL[wfKey]||'items'} (${allCats.length-KEEP})`,d:rest});
  }
  deltas.sort((a,b)=>b.d-a.d);
  const startTot=lastRows.reduce((s,r)=>s+mv(r),0);
  const endTot=curRows.reduce((s,r)=>s+mv(r),0);
  const wfLabels=[lastFY?lastFY.replace('FY_','FY ')+' FYTD':'Last FY',...deltas.map(x=>x.c),(curFY||'').replace('FY_','FY ')+' FYTD'];
  const floating=[],barCols=[];
  floating.push([0,startTot]);barCols.push(PAL.navy);
  let run=startTot;
  for(const x of deltas){
    const from=run,to=run+x.d;
    floating.push([Math.min(from,to),Math.max(from,to)]);
    barCols.push(x.d>=0?PAL.green:PAL.red);
    run=to;
  }
  floating.push([0,endTot]);barCols.push(accent());
  mkChart('cWf',{type:'bar',data:{labels:wfLabels,datasets:[{data:floating,backgroundColor:barCols,borderRadius:3,
    datalabels:{formatter:(v,ctx)=>{const i=ctx.dataIndex;
      if(i===0||i===wfLabels.length-1)return inr(v[1]-v[0]);
      const d=deltas[i-1].d;return(d>=0?'+':'−')+inr(Math.abs(d)).replace('₹','₹')},
      anchor:'end',align:'end',color:PAL.navy,font:{size:9}}}]},
    options:{maintainAspectRatio:false,plugins:{legend:{display:false},
      tooltip:{callbacks:{label:c=>{const i=c.dataIndex;
        if(i===0)return ` ${lastFY?lastFY.replace('FY_','FY '):'Last FY'} FYTD: ${inr(startTot)}`;
        if(i===wfLabels.length-1)return ` ${(curFY||'').replace('FY_','FY ')} FYTD: ${inr(endTot)}`;
        const x=deltas[i-1];return ` ${x.c}: ${x.d>=0?'+':'−'}${inr(Math.abs(x.d))}`}}}},
      scales:{y:moneyAxis(),x:{grid:{display:false},ticks:{autoSkip:false,maxRotation:55,minRotation:wfLabels.length>6?55:0,font:{size:9.5}}}}}});
  const upN=deltas.filter(x=>x.d>0).length,downN=deltas.filter(x=>x.d<0).length;
  const biggestUp=deltas.find(x=>x.d>0),biggestDown=[...deltas].reverse().find(x=>x.d<0);
  document.getElementById('wfNote').innerHTML=lastFY
    ?`<b>Read:</b> ${upN} ${upN===1?(DRILL_TITLE[wfKey]||'segment'):(DRILL_PLURAL[wfKey]||'segments')} added premium and ${downN} pulled it down, netting ${endTot>=startTot?'+':'−'}${inr(Math.abs(endTot-startTot))} on ${inr(startTot)}.`
      +(biggestUp?` Biggest builder: <b>${esc(biggestUp.c)}</b> (+${inr(biggestUp.d)}).`:'')
      +(biggestDown?` Biggest drag: <b>${esc(biggestDown.c)}</b> (−${inr(Math.abs(biggestDown.d))}).`:'')
    :'Only one financial year is present in the current view, so there is nothing to compare against yet.';

  // ---- Quarterly seasonality ----
  const QMAP={'04':'Q1','05':'Q1','06':'Q1','07':'Q2','08':'Q2','09':'Q2','10':'Q3','11':'Q3','12':'Q3','01':'Q4','02':'Q4','03':'Q4'};
  const QS=['Q1','Q2','Q3','Q4'];
  const seasonSets=fys.map((fy,fi)=>{
    const fyRows=rows.filter(r=>D('fy',r[C.fy])===fy);
    const tot=fyRows.reduce((s,r)=>s+mv(r),0)||1;
    return{label:fy.replace('FY_','FY '),
      data:QS.map(q=>fyRows.filter(r=>QMAP[DB.months[r[C.m]].slice(5)]===q).reduce((s,r)=>s+mv(r),0)/tot*100),
      backgroundColor:fi===0?accentSoft()+'99':accent(),borderRadius:5};
  });
  mkChart('cSeason',{type:'bar',data:{labels:['Q1 Apr–Jun','Q2 Jul–Sep','Q3 Oct–Dec','Q4 Jan–Mar'],datasets:seasonSets},
    options:{maintainAspectRatio:false,plugins:{tooltip:{callbacks:{label:c=>` ${c.dataset.label}: ${c.parsed.y.toFixed(1)}% of that FY`}}},
      scales:{y:{ticks:{callback:v=>v+'%'},grid:{color:PAL.grid}},x:{grid:{display:false}}}}});

  // ---- Current mix & desired vs current mix ----
  const ptSum=groupSum(rows,r=>D('pt',r[C.pt]),mv);
  const ptTotal=Object.values(ptSum).reduce((a,b)=>a+b,0)||1;
  const ptNames=Object.keys(ptSum).sort((a,b)=>ptSum[b]-ptSum[a]);
  mkChart('cMix',{type:'doughnut',data:{labels:ptNames,datasets:[{data:ptNames.map(p=>ptSum[p]),backgroundColor:ptNames.map((_,i)=>SERIES[i%SERIES.length]),borderWidth:2,borderColor:'#fff'}]},
    options:{maintainAspectRatio:false,plugins:{legend:{position:'right',labels:{boxWidth:11,font:{size:11}}},
      tooltip:{callbacks:{label:c=>` ${c.label}: ${inr(c.parsed)} (${pct(c.parsed/ptTotal,1)})`}}}}});
  const desired=getDesiredMix();
  let mh='<thead><tr><th>Product type</th><th class="num">Current %</th><th class="num">Desired %</th><th class="num">Variance</th></tr></thead><tbody>';
  let desiredSum=0;
  for(const p of ptNames){
    const cur=ptSum[p]/ptTotal;
    const des=p in desired?desired[p]:null;
    if(des!=null)desiredSum+=des;
    const varr=des!=null?cur-des/100:null;
    mh+=`<tr><td>${esc(p)}</td><td class="num">${pct(cur,1)}</td>
      <td class="num"><input type="number" min="0" max="100" step="1" value="${des!=null?des:''}" placeholder="–" style="width:64px;text-align:right;border:1px solid var(--border,#dde3ee);border-radius:6px;padding:3px 6px;font-family:inherit" onchange="setDesiredMix('${esc(p).replace(/'/g,"\\'")}',this.value)">%</td>
      <td class="num">${varr==null?'<span style="color:var(--muted)">–</span>':`<span class="chip ${Math.abs(varr)<=.03?'g':Math.abs(varr)<=.08?'a':'r'}">${varr>=0?'+':''}${pct(varr,1)}</span>`}</td></tr>`;
  }
  mh+='</tbody>';
  document.getElementById('mixTbl').innerHTML=mh;
  document.getElementById('mixTotalNote').textContent=Object.keys(desired).length
    ?`Targets entered sum to ${desiredSum.toFixed(1)}%`+(Math.abs(desiredSum-100)>1?' — should add up to 100%.':'.')
    :'No targets set yet — enter a desired % per product line above.';
}

function setWfDim(v){WFDIM=v;renderPage()}

// ---- desired mix persistence (localStorage, per-browser) ----
function getDesiredMix(){try{return JSON.parse(localStorage.getItem('oi_desired_mix')||'{}')}catch(e){return{}}}
function setDesiredMix(pt,val){
  const m=getDesiredMix();
  if(val===''||val==null||isNaN(parseFloat(val)))delete m[pt];else m[pt]=parseFloat(val);
  try{localStorage.setItem('oi_desired_mix',JSON.stringify(m))}catch(e){}
  renderPage();
}
