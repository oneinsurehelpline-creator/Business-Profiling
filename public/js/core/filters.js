// OneInsure Business Profiling Dashboard
// core/filters.js
// Loaded as a classic script; globals are shared across files in load order (see index.html).

// ============ FILTER BAR ============
// Mutual cross-filtering: each filter's available options are derived from rows
// matching every OTHER active filter, so picking a value anywhere narrows every
// other dropdown's option list (and vice versa).
const FILTERS=[
  {k:'fy', label:'FY',          natural:()=>DB.dicts.fy},
  {k:'v',  label:'Vertical',    natural:()=>DB.dicts.v},
  {k:'b',  label:'Branch'},
  {k:'sb', label:'Sub-Branch'},
  {k:'pt', label:'Product Type',natural:()=>DB.dicts.pt},
  {k:'pr', label:'Product'},
  {k:'ins',label:'Insurer',     natural:()=>DB.dicts.ins},
  {k:'m',  label:'Month',       natural:()=>DB.months, fmt:mLabel},
  {k:'st', label:'Log Status',  natural:()=>DB.dicts.st},
];
function optionsFor(f){
  const rows=rowsMatchExcluding(f.k);
  const present=new Set(rows.map(r=>filterKeyValue(f.k,r)));
  if(f.natural)return f.natural().filter(o=>present.has(o));
  return[...present].sort();
}
function pruneInvalidSelections(){
  let changed=true,guard=0;
  while(changed&&guard++<5){
    changed=false;
    for(const f of FILTERS){
      if(!F[f.k].length)continue;
      const valid=new Set(optionsFor(f));
      const kept=F[f.k].filter(v=>valid.has(v));
      if(kept.length!==F[f.k].length){F[f.k]=kept;changed=true}
    }
  }
}
function buildFilterBar(){
  pruneInvalidSelections();
  const bar=document.getElementById('filterbar');
  bar.innerHTML=FILTERS.map(f=>{
    const opts=optionsFor(f);
    const sel=F[f.k];
    const label=sel.length===0?'All':sel.length===1?(f.fmt?f.fmt(sel[0]):sel[0]):sel.length+' selected';
    const rowsHtml=opts.length?opts.map(o=>
      `<label class="msopt"><input type="checkbox" data-k="${f.k}" data-v="${esc(o)}" ${sel.includes(o)?'checked':''}>${esc(f.fmt?f.fmt(o):o)}</label>`
    ).join(''):`<div class="msempty">No options for current filters</div>`;
    return`<div class="fgroup"><label>${f.label}</label>
      <div class="msel ${sel.length?'active':''} ${openFilterKey===f.k?'open':''}" data-k="${f.k}">
        <button type="button" class="msbtn" data-toggle="${f.k}"><span class="mstxt">${esc(label)}</span><span class="mscaret">▾</span></button>
        <div class="mspanel">
          <div class="msactions"><button type="button" data-all="${f.k}">Select all</button></div>
          <div class="msopts">${rowsHtml}</div>
        </div>
      </div></div>`;
  }).join('')+`<label class="fpartial" title="Excludes ${DB&&DB.months.length?mLabel(DB.months[partialMonthIdx()]):'the latest month'} — the newest month is usually still being logged, which makes month-on-month reads look artificially weak.">
      <input type="checkbox" id="exclPartial" ${EXCL_PARTIAL?'checked':''}> Complete months only</label>
    <button class="fclear" onclick="clearFilters()">Reset</button><div class="fcount" id="fcount"></div>`;
  const ep=bar.querySelector('#exclPartial');
  if(ep)ep.addEventListener('change',e=>{EXCL_PARTIAL=e.target.checked;buildFilterBar();renderPage()});
  bar.querySelectorAll('.msopt input').forEach(cb=>cb.addEventListener('change',e=>{
    const k=e.target.dataset.k,v=e.target.dataset.v,arr=F[k],i=arr.indexOf(v);
    if(e.target.checked){if(i===-1)arr.push(v)}else{if(i>-1)arr.splice(i,1)}
    buildFilterBar();renderPage();
  }));
  bar.querySelectorAll('[data-toggle]').forEach(btn=>btn.addEventListener('click',e=>{
    e.stopPropagation();
    const k=btn.dataset.toggle;
    openFilterKey=openFilterKey===k?null:k;
    bar.querySelectorAll('.msel').forEach(el=>el.classList.toggle('open',el.dataset.k===openFilterKey));
  }));
  bar.querySelectorAll('[data-all]').forEach(btn=>btn.addEventListener('click',e=>{
    e.stopPropagation();
    F[btn.dataset.all]=[];
    buildFilterBar();renderPage();
  }));
}
document.addEventListener('click',e=>{
  if(openFilterKey&&!e.target.closest('.msel')){
    openFilterKey=null;
    document.querySelectorAll('.msel.open').forEach(el=>el.classList.remove('open'));
  }
});
function clearFilters(){Object.keys(F).forEach(k=>F[k]=[]);buildFilterBar();renderPage()}
