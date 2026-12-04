// OneInsure Business Profiling Dashboard
// core/config.js
// Loaded as a classic script; globals are shared across files in load order (see index.html).

const C={m:0,fy:1,v:2,b:3,sb:4,ls:5,ins:6,pr:7,pt:8,mo:9,ppt:10,as:11,na:12,st:13,oo:14,adv:15,w:16,aw:17,pan:18,nm:19};
let DB=null;              // {months, dicts, rows}
let LENS='w';             // 'w' | 'aw'
let PAGE=0;
let charts={};            // id -> Chart
let selBranch=null;       // sourcing page selection
const F={fy:[],v:[],b:[],sb:[],pt:[],pr:[],ins:[],m:[],st:[]}; // [] = All
let openFilterKey=null;
let EXCL_PARTIAL=false;   // drop the trailing (likely part-logged) month from every read
let WFDIM='pt';           // dimension for the exec-overview growth waterfall
const DRILL_TITLE={pt:'product type',v:'vertical',b:'branch',ins:'insurer',ls:'lead source',sb:'sub-branch',adv:'advisor'};
const DRILL_PLURAL={pt:'product types',v:'verticals',b:'branches',ins:'insurers',ls:'lead sources',sb:'sub-branches',adv:'advisors'};

// ---- palette ----
const PAL={
  navy:'#0E1E3C', blue:'#2E5AAC', blueSoft:'#5B82C8', blueTint:'#8FB3E8',
  amber:'#E8A33D', amberDeep:'#C9821B', amberLight:'#F3C168',
  green:'#1F9D66', red:'#D64550', muted:'#5A6B85', grid:'#E4EAF4'
};
const SERIES=['#2E5AAC','#E8A33D','#0E1E3C','#5B82C8','#C9821B','#7A93BC','#8FB3E8','#3E6FC4','#F3C168','#22406F','#A9BFDF','#9C7014'];
function accent(){return LENS==='w'?PAL.blue:PAL.amberDeep}
function accentSoft(){return LENS==='w'?PAL.blueSoft:PAL.amber}
function metricName(){return LENS==='w'?'WAPI (Excl ST)':'Adjusted WAPI'}
function mv(r){return LENS==='w'?r[C.w]:r[C.aw]}   // metric value of a row
