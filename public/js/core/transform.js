// OneInsure Business Profiling Dashboard
// core/transform.js
// Pure cleaning/canonicalisation logic. Loaded by the browser AND by pipeline/build-dataset.js
// (via vm) so a file ingested server-side and one dropped in the browser clean identically.

const norm=s=>String(s).toLowerCase().replace(/[^a-z0-9]/g,'');
const HEADMAP={reportedmonth:'RM',fy:'FY',vertical:'V',branch:'B',subbranch:'SB',leadsource:'LS',
  insurername:'INS',product:'PR',producttype:'PT',mode:'MO',ppt:'PPT',
  assistednonassisted:'AS',nachstatus:'NA',lateststatuslogstatus:'ST',onlineoffline:'OO',
  advisorname:'ADV',wapiexcldst:'W',adjustedwapi:'AW',panno:'PAN',proposername:'NM'};
// serial | Date | string -> 'YYYY-MM' or null.
// Must return the month a human reading the cell in Excel would see, in EVERY timezone.
// Two traps this guards against, both of which silently shifted months by one:
//   1. SheetJS (cellDates:true) encodes the cell's face value in LOCAL time. Reading UTC
//      parts off it moves every date back a day for any zone ahead of UTC — in IST the
//      whole book slid into the previous month.
//   2. Excel serials are floats, so SheetJS can land ~10s short of midnight. Truncating
//      instead of rounding tips 1 Feb back to 31 Jan.
function ymFromParts(ms){
  const d=new Date(Math.round(ms/86400000)*86400000);  // snap to the nearest midnight
  return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0');
}
function excelDate(v){
  if(v==null)return null;
  if(typeof v.getTime==='function'){                   // Date from SheetJS cellDates
    if(isNaN(v.getTime()))return null;
    return ymFromParts(v.getTime()-v.getTimezoneOffset()*60000);  // -> local parts
  }
  if(typeof v==='number'&&v>20000&&v<80000){           // Excel serial: pure arithmetic
    return ymFromParts(Date.UTC(1899,11,30)+v*86400000);
  }
  if(typeof v==='string'){
    const s=v.trim();
    const iso=/^(\d{4})-(\d{1,2})(?:\D|$)/.exec(s);    // 2026-07, 2026-07-01, 2026-7-1 …
    if(iso)return iso[1]+'-'+String(+iso[2]).padStart(2,'0');
    const p=new Date(s);
    if(isNaN(p.getTime()))return null;
    return ymFromParts(p.getTime()-p.getTimezoneOffset()*60000);
  }
  return null;
}
const PLACE=new Set(['-','','nan','na','00:00:00']);
const clean=v=>{if(v==null)return null;const s=String(v).replace(/\u00a0/g,' ').replace(/\s+/g,' ').trim();return PLACE.has(s.toLowerCase())?null:s};
function canonPT(x){const s=(clean(x)||'').toUpperCase();
  return{LIFE:'Life',TERM:'Term',HEALTH:'Health',MF:'MF',MOTOR:'Motor',OTHERS:'Others'}[s]||((clean(x)||'Unknown').replace(/\w\S*/g,t=>t[0].toUpperCase()+t.slice(1).toLowerCase()))}
function canonMode(x){const l=(clean(x)||'').toLowerCase();
  if(l==='monthly')return'Monthly';if(l==='quarterly')return'Quarterly';
  if(['half yearly','half-yearly','halfyearly'].includes(l))return'Half Yearly';
  if(['annually','annual','yearly'].includes(l))return'Annually';
  if(['lumpsum','single','one time','onetime'].includes(l))return'Lumpsum / Single';
  if(!l)return'Unknown';return'Other / Invalid'}
function canonAssist(x){const l=(clean(x)||'').toLowerCase();
  if(l==='assisted')return'Assisted';if(l==='unassisted'||l==='un assisted')return'UnAssisted';return'N/A'}
function canonNach(x){const s=clean(x);if(!s||s==='1')return'None';
  const l=s.toLowerCase();if(l==='e-nach'||l==='enach')return'E-Nach';
  if(l==='physical nach')return'Physical Nach';if(l==='non ecs')return'Non ECS';return'None'}
function canonOO(x){const l=(clean(x)||'').toLowerCase();
  const m={online:'Online',cheque:'Cheque','fund transfer':'Fund Transfer',cash:'Cash',dd:'DD','credit card':'Credit Card'};
  return m[l]||'Unknown'}
const LEADRULES=[[/new (to )?robinhood|new customer/,'New to Robinhood Client'],
 [/existing customer ?-? ?upsell|upsell ?-? ?existing/,'Existing Customer - Upsell'],[/upsell reference/,'Upsell Reference'],
 [/hot.*rechurn|rechurn|hot rechun/,'Lead - Hot & Rechurn'],[/^portability/,'Portability'],
 [/personal ref/,'Personal Reference'],[/reference ?-? ?existing customer|reference existing customer/,'Reference - Existing Customer'],
 [/client reference/,'Client Reference'],[/existing rh? ?rh? client|rh existing/,'Existing RH Client'],
 [/lead ?-? ?existing client|lead existing client/,'Lead - Existing Client'],[/lead ?-? ?rh anniversary/,'Lead - RH Anniversary'],
 [/first (policy|time).*lapsed/,'First Policy from Lapsed Client'],[/lost cust.*ref|lost customer ref/,'Lost Customer Reference'],
 [/oneinsure ?2\.?o?0?|oneinsure2/,'OneInsure 2.0'],[/oneinsure insta/,'OneInsure Insta'],
 [/^dm ?-? ?civil/,'DM - Civil'],[/active defen[cs]e dm.*lecture/,'Active Defense DM - Lecture'],
 [/active defen[cs]e dm.*other/,'Active Defense DM - Others'],[/active defen[cs]e dm/,'Active Defence DM'],
 [/retired defense dm/,'Retired Defense DM'],[/^dir ?ma$/,'DIR MA'],[/^ma$/,'MA'],[/^dm lead$/,'DM Lead'],
 [/dm client reference/,'DM Client Reference'],[/^bm reference$/,'BM Reference'],[/fpm reference/,'FPM Reference'],
 [/^be calling$/,'BE Calling'],[/reference from hdfc/,'Reference from HDFC Customer'],
 [/reference from not.*closed/,'Reference from Not-Closed Lead'],[/emp(loyee)? refer/,'Employee Referral'],
 [/repeat sale/,'Repeat Sale to Existing Customer'],[/iap|investment awareness/,'IAP - Investment Awareness Program'],
 [/defen[cs]e pos/,'Defence POS'],[/instagram paid ad|boss insta/,'Instagram Paid Ad'],
 [/^cust referral$/,'Customer Referral'],[/^reference$/,'Reference']];
function canonLead(x){const s=clean(x);if(!s||/^\d+$/.test(s))return'Unknown';
  const l=s.toLowerCase();for(const[p,rep]of LEADRULES)if(p.test(l))return rep;return s}
function caseFold(parsed,field,extra){ // group variants by lower-case key, keep most frequent spelling
  const freq={};
  for(const p of parsed){const s=clean(p[field])||'Unknown';let k=s.toLowerCase();if(extra)k=extra(k);
    (freq[k]=freq[k]||{});freq[k][s]=(freq[k][s]||0)+1}
  const canon={};for(const k in freq){canon[k]=Object.entries(freq[k]).sort((a,b)=>b[1]-a[1])[0][0]}
  return (v)=>{let k=(clean(v)||'Unknown').toLowerCase();if(extra)k=extra(k);return canon[k]}
}
function buildDB(parsed){ // parsed: array of objects with mapped keys
  const defenseFix=k=>k.replace(/defence/g,'defense');
  const insCanonF=caseFold(parsed,'INS');
  const bCanon=caseFold(parsed,'B',defenseFix);
  const sbCanon=caseFold(parsed,'SB',defenseFix);
  const vCanon=caseFold(parsed,'V',defenseFix);
  const months=[...new Set(parsed.map(p=>p.RM).filter(Boolean))].sort();
  const mi=Object.fromEntries(months.map((m,i)=>[m,i]));
  const dicts={},maps={};
  const keys=['fy','v','b','sb','ls','ins','pr','pt','mo','as','na','st','oo','adv'];
  keys.forEach(k=>{dicts[k]=[];maps[k]={}});
  const gi=(k,val)=>{if(!(val in maps[k])){maps[k][val]=dicts[k].length;dicts[k].push(val)}return maps[k][val]};
  const rows=[];
  for(const p of parsed){
    if(!p.RM)continue;
    const pt=canonPT(p.PT);
    if(pt==='MF')continue; // insurance only
    rows.push([mi[p.RM],gi('fy',clean(p.FY)||'Unknown'),gi('v',vCanon(p.V)),
      gi('b',bCanon(p.B)),gi('sb',sbCanon(p.SB)),gi('ls',canonLead(p.LS)),
      gi('ins',insCanonF(p.INS)),gi('pr',clean(p.PR)||'Unknown'),
      gi('pt',pt),gi('mo',canonMode(p.MO)),
      (v=>isNaN(v)?null:v)(parseFloat(p.PPT)),
      gi('as',canonAssist(p.AS)),gi('na',canonNach(p.NA)),gi('st',clean(p.ST)||'Unknown'),
      gi('oo',canonOO(p.OO)),gi('adv',clean(p.ADV)||'Unknown'),
      Math.round(parseFloat(p.W)||0),Math.round(parseFloat(p.AW)||0),
      clean(p.PAN),clean(p.NM)]);
  }
  keys.forEach(k=>dicts[k].sort===undefined); // no-op
  return{months,dicts,rows};
}

// Export for the Node pipeline; harmless in the browser.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { norm, HEADMAP, excelDate, ymFromParts, clean, canonPT, canonMode, canonAssist,
    canonNach, canonOO, LEADRULES, canonLead, caseFold, buildDB, PLACE };
}
