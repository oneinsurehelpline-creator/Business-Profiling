// OneInsure Business Profiling Dashboard
// core/data.js
// Loaded as a classic script; globals are shared across files in load order (see index.html).

function D(key,idx){return DB.dicts[key][idx]}
function filterKeyValue(k,r){
  switch(k){
    case'fy':return D('fy',r[C.fy]);
    case'v':return D('v',r[C.v]);
    case'b':return D('b',r[C.b]);
    case'sb':return D('sb',r[C.sb]);
    case'pt':return D('pt',r[C.pt]);
    case'pr':return D('pr',r[C.pr]);
    case'ins':return D('ins',r[C.ins]);
    case'm':return DB.months[r[C.m]];
    case'st':return D('st',r[C.st]);
  }
}
function partialMonthIdx(){return DB&&DB.months.length?DB.months.length-1:-1}
function passPartial(r){return!EXCL_PARTIAL||r[C.m]!==partialMonthIdx()}
function rowsMatchExcluding(excludeKey){
  return DB.rows.filter(r=>passPartial(r)&&FILTERS.every(f=>f.k===excludeKey||F[f.k].length===0||F[f.k].includes(filterKeyValue(f.k,r))));
}
function filteredRows(){
  return DB.rows.filter(r=>passPartial(r)&&FILTERS.every(f=>F[f.k].length===0||F[f.k].includes(filterKeyValue(f.k,r))));
}
function groupSum(rows,keyFn,valFn){const o={};for(const r of rows){const k=keyFn(r);o[k]=(o[k]||0)+valFn(r)}return o}
function groupCnt(rows,keyFn){const o={};for(const r of rows){const k=keyFn(r);o[k]=(o[k]||0)+1}return o}
function topN(obj,n){const e=Object.entries(obj).sort((a,b)=>b[1]-a[1]);const top=e.slice(0,n);const rest=e.slice(n).reduce((s,x)=>s+x[1],0);if(rest>0)top.push(['Others',rest]);return top}
function activeMonths(rows){const s=new Set(rows.map(r=>r[C.m]));return DB.months.map((m,i)=>({m,i})).filter(x=>s.has(x.i))}
