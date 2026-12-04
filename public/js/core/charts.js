// OneInsure Business Profiling Dashboard
// core/charts.js
// Loaded as a classic script; globals are shared across files in load order (see index.html).

// ---- chart helpers ----
Chart.defaults.font.family="'Montserrat',sans-serif";
Chart.defaults.font.size=11;
Chart.defaults.color=PAL.muted;
Chart.defaults.plugins.legend.labels.boxWidth=10;
Chart.defaults.plugins.legend.labels.boxHeight=10;
Chart.defaults.plugins.legend.labels.usePointStyle=true;
Chart.defaults.plugins.legend.labels.padding=14;
Chart.defaults.layout.padding={top:22,right:32,bottom:4,left:4};
// ---- data labels: totals on bars/columns, share % on doughnuts & 100%-stacked bars ----
Chart.register(ChartDataLabels);
function dlValueAxis(ctx){
  const indexAxis=ctx.chart.options.indexAxis;
  const id=ctx.dataset.yAxisID||ctx.dataset.xAxisID||(indexAxis==='y'?'x':'y');
  return ctx.chart.scales&&ctx.chart.scales[id];
}
function dlIsPctStack(ctx){
  const sc=ctx.chart.options.scales||{};
  return!!((sc.y&&sc.y.stacked&&sc.y.max===100)||(sc.x&&sc.x.stacked&&sc.x.max===100));
}
function dlStackTotalHolder(ctx,dsType){
  const bars=ctx.chart.data.datasets.map((d,i)=>({d,i})).filter(o=>(o.d.type||dsType)==='bar');
  const withVal=bars.filter(o=>typeof o.d.data[ctx.dataIndex]==='number');
  return withVal.length?withVal[withVal.length-1].i:-1;
}
// role: 'donut' | 'pctseg' (100%-stack segment) | 'stacktotal' (total above a money stack) | 'plainbar' | null (hidden)
function dlRole(ctx){
  const t=ctx.dataset.type||ctx.chart.config.type;
  const v=ctx.dataset.data[ctx.dataIndex];
  if(v==null||typeof v!=='number')return null;
  if(t==='pie'||t==='doughnut')return'donut';
  if(t!=='bar'||v===0)return null;
  const sc=ctx.chart.options.scales||{};
  const stacked=(sc.x&&sc.x.stacked)||(sc.y&&sc.y.stacked);
  if(stacked)return dlIsPctStack(ctx)?'pctseg':(dlStackTotalHolder(ctx,t)===ctx.datasetIndex?'stacktotal':null);
  return'plainbar';
}
function dlStackTotalValue(ctx,t){
  const bars=ctx.chart.data.datasets.filter(d=>(d.type||t)==='bar');
  return bars.reduce((s,d)=>{const vv=d.data[ctx.dataIndex];return s+(typeof vv==='number'?vv:0)},0);
}
function dlNearMax(ctx,value){
  const scale=dlValueAxis(ctx);
  const max=scale&&scale.max;
  return typeof max==='number'&&max>0&&value>=max*.82;
}
Chart.defaults.set('plugins.datalabels',{
  clip:false,clamp:true,offset:4,
  font:{size:9.5,weight:'700',family:"'Montserrat',sans-serif"},
  color:ctx=>{
    const role=dlRole(ctx);
    if(role==='donut'||role==='pctseg')return'#fff';
    if(role==='plainbar'&&dlNearMax(ctx,ctx.dataset.data[ctx.dataIndex]))return'#fff';
    if(role==='stacktotal'&&dlNearMax(ctx,dlStackTotalValue(ctx,ctx.dataset.type||ctx.chart.config.type)))return'#fff';
    return PAL.navy;
  },
  anchor:ctx=>(dlRole(ctx)==='donut'||dlRole(ctx)==='pctseg')?'center':'end',
  align:ctx=>{
    const role=dlRole(ctx);
    if(role==='donut'||role==='pctseg')return'center';
    if(role==='plainbar')return dlNearMax(ctx,ctx.dataset.data[ctx.dataIndex])?'start':'end';
    if(role==='stacktotal')return dlNearMax(ctx,dlStackTotalValue(ctx,ctx.dataset.type||ctx.chart.config.type))?'start':'end';
    return'end';
  },
  display:ctx=>{
    const role=dlRole(ctx);
    if(!role)return false;
    if(role==='donut'){
      const v=ctx.dataset.data[ctx.dataIndex];
      const total=ctx.dataset.data.reduce((s,v2)=>s+(typeof v2==='number'?v2:0),0);
      return total>0&&(v/total)>=.03;
    }
    if(role==='pctseg')return ctx.dataset.data[ctx.dataIndex]>=8;
    return true;
  },
  formatter:(value,ctx)=>{
    const role=dlRole(ctx);
    const t=ctx.dataset.type||ctx.chart.config.type;
    if(role==='donut'){
      const total=ctx.dataset.data.reduce((s,v2)=>s+(typeof v2==='number'?v2:0),0);
      return total?pct(value/total):'';
    }
    if(role==='pctseg')return value.toFixed(1)+'%';
    const v=role==='stacktotal'?dlStackTotalValue(ctx,t):value;
    const scale=dlValueAxis(ctx);
    const cb=scale&&scale.options&&scale.options.ticks&&scale.options.ticks.callback;
    return v==null?'':(cb?cb(v):num(v));
  }
});
function mkChart(id,cfg){
  if(charts[id]){charts[id].destroy();delete charts[id]}
  const el=document.getElementById(id);
  if(!el)return;
  cfg.options=cfg.options||{};
  const prevClick=cfg.options.onClick;
  cfg.options.onClick=function(evt,elements,chart){
    if(prevClick)prevClick(evt,elements,chart);
    openDataModal(el,chart,elements[0]);
  };
  charts[id]=new Chart(el.getContext('2d'),cfg);
  const box=el.parentElement;
  if(box){
    let btn=box.querySelector('.viewdata-btn');
    if(!btn){
      btn=document.createElement('button');
      btn.type='button';
      btn.className='viewdata-btn';
      btn.textContent='⤢ view data';
      box.appendChild(btn);
    }
    btn.onclick=e=>{e.stopPropagation();openDataModal(el,charts[id],null)};
  }
}
// ---- click-through: show the table behind whichever chart was clicked ----
function chartCellText(v){
  if(v==null||v==='')return'–';
  if(typeof v==='object')v='x'in v?v.x:('y'in v?v.y:JSON.stringify(v));
  return typeof v==='number'?v.toLocaleString('en-IN',{maximumFractionDigits:2}):String(v);
}
function openDataModal(el,chart,hit){
  const card=el.closest('.card');
  const title=card?card.querySelector('h3').textContent:'Chart data';
  const sub=card?card.querySelector('.csub'):null;
  document.getElementById('dataModalTitle').textContent=title;
  document.getElementById('dataModalSub').textContent=sub?sub.textContent:'';
  const labels=chart.data.labels||chart.data.datasets[0].data.map((_,i)=>'#'+(i+1));
  const dsets=chart.data.datasets||[];
  const thead=`<thead><tr><th>${esc(chart.config.type==='pie'||chart.config.type==='doughnut'?'Segment':'Label')}</th>${dsets.map(d=>`<th class="num">${esc(d.label||'')}</th>`).join('')}</tr></thead>`;
  const rows=labels.map((lab,i)=>`<tr class="${hit&&hit.index===i?'sel':''}"><td>${esc(String(lab))}</td>${dsets.map(d=>`<td class="num">${chartCellText(d.data[i])}</td>`).join('')}</tr>`).join('');
  document.getElementById('dataModalTbl').innerHTML=thead+'<tbody>'+rows+'</tbody>';
  document.getElementById('dataModalBg').classList.add('on');
}
function closeDataModal(){document.getElementById('dataModalBg').classList.remove('on')}
const tipMoney={callbacks:{label:c=>` ${c.dataset.label||c.label}: ${inr(c.parsed.y??c.parsed)}`}};
const tipMoneyX={callbacks:{label:c=>` ${c.dataset.label||c.label}: ${inr(c.parsed.x)}`}};
function moneyAxis(){return{ticks:{callback:v=>inr(v)},grid:{color:PAL.grid}}}

// ---- 100% stacked column: replaces donut pairs like "By WAPI" / "By NOP" ----
// groups: [{title, obj:{name:value}, fmt:v=>string}, ...] — categories (x-axis columns) sharing one legend
function mkMixColumn(id,groups,n=7){
  const names=topN(groups[0].obj,n).map(x=>x[0]).filter(name=>name!=='Others');
  const totals=groups.map(g=>Object.values(g.obj).reduce((s,v)=>s+v,0));
  const datasets=names.map((name,i)=>({
    label:name,
    data:groups.map((g,gi)=>totals[gi]?(g.obj[name]||0)/totals[gi]*100:0),
    backgroundColor:SERIES[i%SERIES.length],borderRadius:3,maxBarThickness:70
  }));
  const namedSum=groups.map((g,gi)=>names.reduce((s,n)=>s+(g.obj[n]||0),0));
  datasets.push({label:'Others',data:groups.map((g,gi)=>totals[gi]?(totals[gi]-namedSum[gi])/totals[gi]*100:0),
    backgroundColor:'#C7D2E4',borderRadius:3,maxBarThickness:70});
  mkChart(id,{type:'bar',data:{labels:groups.map(g=>g.title),datasets},options:{
    maintainAspectRatio:false,
    plugins:{legend:{position:'bottom',labels:{font:{size:9.5},boxWidth:8,padding:8}},
      tooltip:{callbacks:{label:c=>{
        const gi=c.dataIndex,g=groups[gi];
        const raw=c.dataset.label==='Others'?(totals[gi]-namedSum[gi]):(g.obj[c.dataset.label]||0);
        return ` ${c.dataset.label}: ${pct(c.parsed.y/100)} (${g.fmt(raw)})`;
      }}}},
    scales:{x:{stacked:true,grid:{display:false}},y:{stacked:true,min:0,max:100,ticks:{callback:v=>v+'%'},grid:{color:PAL.grid}}}
  }});
}

// ---- RAG ----

function stack100(id,rows,keyFn,cats,colors,byCount){
  const am=activeMonths(rows);
  const totals=am.map(x=>rows.filter(r=>r[C.m]===x.i).reduce((s,r)=>s+(byCount?1:mv(r)),0));
  const ds=cats.map((c2,i)=>({label:c2,data:am.map((x,j)=>{
      const v=rows.filter(r=>r[C.m]===x.i&&keyFn(r)===c2).reduce((s,r)=>s+(byCount?1:mv(r)),0);
      return totals[j]?v/totals[j]*100:0}),backgroundColor:colors[i%colors.length],borderRadius:3}));
  mkChart(id,{type:'bar',data:{labels:am.map(x=>mLabel(x.m)),datasets:ds},options:{maintainAspectRatio:false,
    plugins:{tooltip:{callbacks:{label:c=>` ${c.dataset.label}: ${c.parsed.y.toFixed(1)}%`}}},
    scales:{x:{stacked:true,grid:{display:false}},y:{stacked:true,max:100,ticks:{callback:v=>v+'%'},grid:{color:PAL.grid}}}}});
}
