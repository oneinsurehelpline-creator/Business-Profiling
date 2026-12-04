// OneInsure Business Profiling Dashboard
// core/format.js
// Loaded as a classic script; globals are shared across files in load order (see index.html).

function inr(x){
  if(x==null||isNaN(x))return'–';
  const a=Math.abs(x);
  if(a>=1e7)return'₹'+(x/1e7).toFixed(1)+' Cr';
  if(a>=1e5)return'₹'+(x/1e5).toFixed(1)+' L';
  if(a>=1e3)return'₹'+(x/1e3).toFixed(1)+' k';
  return'₹'+x.toLocaleString('en-IN',{minimumFractionDigits:1,maximumFractionDigits:1});
}
function num(x){return x==null?'–':Math.round(x).toLocaleString('en-IN')}
function pct(x,d=1){return x==null||isNaN(x)?'–':(x*100).toFixed(d)+'%'}
function mLabel(ym){const[y,m]=ym.split('-');const M=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];return M[+m-1]+"'"+y.slice(2)}
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}

function ragChip(cls,txt){return`<span class="rag ${cls}">${txt}</span>`}
function ragQR(x){return x>=.90?'g':x>=.75?'a':'r'}
function ragIssue(x){return x>=.85?'g':x>=.70?'a':'r'}
function ragConc(x){return x<.10?'g':x<=.20?'a':'r'}
function ragGrow(x){return x>=0?'g':x>=-.10?'a':'r'}

// ---- log-status buckets: Issued (incl. Re-Issued) / To Be Issued (pipeline) / Dead (lost) ----
const ST_GOOD=new Set(['Issued','Re-Issued']);
const ST_PIPE=new Set(['With Insurer','With HO - Ok to log','With Branch Logged - Req','With Branch Logged - Med','With Branch Not Logged','Postponed']);
function stBucket(k){return ST_GOOD.has(k)?'Issued':ST_PIPE.has(k)?'To Be Issued':'Dead'}
