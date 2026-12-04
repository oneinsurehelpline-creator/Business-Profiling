// OneInsure Business Profiling Dashboard
// core/navigation.js
// Loaded as a classic script; globals are shared across files in load order (see index.html).

// ============ TABS / PAGES ============
const PAGES=[
 {n:'Executive Overview', e:'The headline read'},
 {n:'Insurer Performance', e:'Partner mix & momentum'},
 {n:'Product & Vertical Mix', e:'What sells, and where'},
 {n:'Business Quality', e:'Stickiness, mode & conversion'},
 {n:'Sourcing & Channels', e:'Where business comes from'},
 {n:'Advisor Performance', e:'Who is actually producing'},
 {n:'Concentration & Risk', e:'Dependence on few relationships'},
 {n:'Drill-Through', e:'Row-level detail'},
];
function buildTabs(){
  document.getElementById('tabs').innerHTML=PAGES.map((p,i)=>
    `<button class="tab ${i===PAGE?'on':''}" onclick="goPage(${i})"><span class="tnum">0${i+1}</span>${p.n}</button>`).join('');
}
function goPage(i){PAGE=i;buildTabs();renderPage();window.scrollTo({top:0})}
function setLens(l){
  LENS=l;document.body.dataset.lens=l;
  document.getElementById('lensW').classList.toggle('on',l==='w');
  document.getElementById('lensAW').classList.toggle('on',l==='aw');
  renderPage();
}
function pageShell(i,extra=''){
  return`<section class="page on"><div class="page-head">
    <div class="eyebrow">${PAGES[i].e}</div><h2>${PAGES[i].n}</h2>${extra}</div><div id="pgbody"></div></section>`;
}
function renderPage(){
  Object.values(charts).forEach(c=>c.destroy());charts={};
  const rows=filteredRows();
  document.getElementById('fcount').innerHTML=`Showing <b>${num(rows.length)}</b> of ${num(DB.rows.length)} policies · <b>${inr(rows.reduce((s,r)=>s+mv(r),0))}</b> ${metricName()}`;
  const host=document.getElementById('pages');
  [renderP1,renderP2,renderP3,renderP4,renderP5,renderPAdv,renderP6,renderP7][PAGE](host,rows);
}
