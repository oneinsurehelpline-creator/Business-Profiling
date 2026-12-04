// OneInsure Business Profiling Dashboard
// core/table.js
// Loaded as a classic script; globals are shared across files in load order (see index.html).

function renderSortTable(id,cols,data,opts={}){
  const el=document.getElementById(id);if(!el)return;
  let sortK=null,dir=-1;
  const draw=()=>{
    let d=data.slice();
    if(sortK!=null)d.sort((a,b)=>{const x=a[sortK],y=b[sortK];return(typeof x==='string'?x.localeCompare(y):(x??-Infinity)-(y??-Infinity))*dir});
    let h='<thead><tr>'+cols.map((c,i)=>`<th class="${c.num?'num':''}" data-i="${i}">${c.h}${c.k&&sortK===c.k?(dir<0?' ▾':' ▴'):''}</th>`).join('')+'</tr></thead><tbody>';
    d.forEach((r,i)=>{h+=`<tr data-ri="${data.indexOf(r)}" class="${opts.rowClass?opts.rowClass(r):''}">`+cols.map(c=>`<td class="${c.num?'num':''}">${c.f(r,i)}</td>`).join('')+'</tr>'});
    el.innerHTML=h+'</tbody>';
    el.querySelectorAll('th').forEach(th=>th.addEventListener('click',()=>{
      const c=cols[+th.dataset.i];if(!c.k)return;
      if(sortK===c.k)dir*=-1;else{sortK=c.k;dir=-1}draw();
    }));
    if(opts.onClick)el.querySelectorAll('tbody tr').forEach(tr=>tr.addEventListener('click',()=>opts.onClick(data[+tr.dataset.ri])));
  };
  draw();
}
