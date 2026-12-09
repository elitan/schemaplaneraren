/* ================= Motor: konstanter, vikter och datamodell =================
   Verksamheten anger en arbetsdag (t.ex. 06:45–21:30) och en bemanningskurva per grupp
   för vardag och helg. Motorn löser varje avdelning oberoende i tre faser:
     1. Exakt per-person DP (skuren vid garanterad långledighet) ger ett lagligt startschema.
     2. Kantbaserad rättvise- och täckningsoptimering på 3–4 diskreta skiftlägen (LEDIG/DAG/KVÄLL[/MELLAN]).
     3. Deterministisk exakt tidssättning med 15-minuters exakt timbalans per fyraveckorsperiod. */
const DOW=['mån','tis','ons','tor','fre','lör','sön'];
const DOWL=['Måndag','Tisdag','Onsdag','Torsdag','Fredag','Lördag','Söndag'];
const DAILY_REST=11,WEEKLY_REST=36;
const QUICK_REST=14,EVE_ROW=3,WEEK_MAX=48,EDGE_TOL=30,SUB_MIN=240;
const MAX_SHIFT=12*60;
function breakFor(gross){return gross>600?60:gross>300?30:0;}
const BLOCK_WEEKS=4;
const WEEK_OPTIONS=[4,8];
const ACCENTS=[['#2f5d8a','Blå'],['#2e7a5a','Grön'],['#6b4c9a','Lila'],['#a5512c','Rost'],['#3f4a56','Grafit']];
const RULES={maxRow:5,maxWeekDays:6,lend:'behov'};
const LEND_LABEL={aldrig:'Aldrig',behov:'Vid behov',fritt:'Fritt'};
const KINDS=[{name:'Dag',hint:'slutar senast 16'},{name:'Mellan',hint:'slutar senast 19'},{name:'Kväll',hint:'slutar efter 19'}];
function kindOf(st,en){return en<=16*60?0:en<=19*60?1:2;}
const LATE=19*60;
function lateMin(st,en){return Math.max(0,en-Math.max(st,LATE));}
const WG='AB';
function wgIndex(x){return x&&x.wg==='B'?1:0;}

function balanceTeams(staff,locks,weeks){
  const byG={};staff.forEach(x=>(byG[x.group]=byG[x.group]||[]).push(x));
  Object.values(byG).forEach(list=>{const fixed=new Set();
    list.forEach(x=>{const L=locks[x.id]||{};let k=-1;
      Object.keys(L).forEach(d=>{d=+d;if(d>=weeks*7||d%7<5)return;const w=(d/7)|0;k=L[d]==='-'?1-w%2:w%2;});
      if(k>=0){x.wg=WG[k];fixed.add(x);}});
    for(let guard=0;guard<list.length;guard++){const c=[0,1].map(k=>list.filter(x=>wgIndex(x)===k).length),big=c[0]>c[1]?0:1;
      if(Math.abs(c[0]-c[1])<=1)break;
      const mv=[...list].reverse().find(x=>wgIndex(x)===big&&!fixed.has(x));if(!mv)break;mv.wg=WG[1-big];}});
}

const LO_PATS={4:[{o:[-2,-1],name:'tors–sön'},{o:[2,3],name:'lör–tis'}],3:[{o:[-1],name:'fre–sön'},{o:[2],name:'lör–mån'}]},LO_N=4,LO_LENS=[3,4];
const loPat=len=>LO_PATS[len]||LO_PATS[4];
function loDays(wgi,lo,weeks,len){const N=weeks*7,out=[];if(lo==null||lo<0||lo>=LO_N)return out;
  for(let b=0;b*4<weeks;b++){const wk=b*4+(1-wgi)+2*(lo%2),sa=wk*7+5;loPat(len)[lo>>1].o.forEach(o=>out.push((sa+o+N)%N));}
  return out;}
function balanceLongOff(staff,locks,weeks,len){
  const byT={},gPat={},tot=new Array(LO_N).fill(0);
  staff.forEach(x=>{const k=x.group+'/'+wgIndex(x);(byT[k]=byT[k]||[]).push(x);});
  const clash=(x,lo)=>{const L=locks[x.id]||{};return loDays(wgIndex(x),lo,weeks,len).some(d=>L[d]!==undefined&&L[d]!=='-');};
  Object.values(byT).forEach(list=>{const g=list[0].group,gp=gPat[g]||(gPat[g]=[0,0]),cnt=new Array(LO_N).fill(0);
    const better=(a,b)=>cnt[a]!==cnt[b]?cnt[a]<cnt[b]:gp[a>>1]!==gp[b>>1]?gp[a>>1]<gp[b>>1]:tot[a]<tot[b];
    const pick=x=>{let best=-1;for(let lo=0;lo<LO_N;lo++){if(clash(x,lo))continue;if(best<0||better(lo,best))best=lo;}return best<0?0:best;};
    list.forEach(x=>{if(Number.isInteger(x.lo)&&x.lo>=0&&x.lo<LO_N&&!clash(x,x.lo)){cnt[x.lo]++;gp[x.lo>>1]++;tot[x.lo]++;}else x.lo=null;});
    list.forEach(x=>{if(x.lo===null){x.lo=pick(x);cnt[x.lo]++;gp[x.lo>>1]++;tot[x.lo]++;}});
    for(let guard=0;guard<list.length;guard++){let mx=0,mn=0;for(let lo=1;lo<LO_N;lo++){if(cnt[lo]>cnt[mx])mx=lo;if(cnt[lo]<cnt[mn])mn=lo;}
      if(cnt[mx]-cnt[mn]<=1)break;const mv=[...list].reverse().find(x=>x.lo===mx&&!clash(x,mn));if(!mv)break;
      mv.lo=mn;cnt[mx]--;cnt[mn]++;gp[mx>>1]--;gp[mn>>1]++;tot[mx]--;tot[mn]++;}});
}

const DEFAULT_CURVE={weekday:[['06:45',2],['07:00',4],['12:00',6],['14:00',4],['21:00',2]],
  weekend:[['06:45',2],['07:00',3],['12:00',4],['14:00',3],['21:00',2]]};

/* 15 rena, ortogonala vikter för 3-fassökningen (ersätter tidigare 58 konkurrerande vikter). */
const W={
  law:25000,         // 1. Arbetstidslagen (11 h dygnsvila, 36 h veckovila)
  shortWd:4800,      // 2. Bemanning vardag (saknat morgon-/kvälls-/mellanpass)
  shortWe:1800,      //    Bemanning helg (går till vikarie; större än rättvisejustering så 4+3 inte blir 5+2)
  surplus:50,        //    Jämn spridning av överskott över vardagar (kvadratiskt)
  surplusLate:100,   //    Överskott på kväll kostar dubbelt så extra hamnar på dagen
  workDays:11000,    // 3. Antal arbetsdagar inom genomförbart intervall för exakta timmar (väger tyngre än vardagslucka)
  overDays:240,      //    Fler arbetsdagar än det minsta möjliga
  wkMiss:5500,       // 4. Helgrytm: arbetshelg ska ha både lördag och söndag
  run:1500,          // 5. Återhämtning: arbetsperiod vid/över maxRow
  eveRun:130,        //    Fler än 3 kvällar i rad (10× vid fler än 4)
  singleOff:180,     //    Ensamma lediga dagar (+ kvadratisk spridning)
  offOver:750,       //    Ledighetsblock längre än loLen
  friOff:4400,       //    Fredagskväll före kort ledig helg
  fair:520,          // 6. Rättvisa (kvällar, helgkvällar, fredagar, måndagar, sammanlagd balans)
  away:170,          //    Utlåning till annan grupp i samma avdelning (5 vid 'fritt')
  midToken:140,      //    Mellanpass (används bara när kurvan eller begränsningar kräver det)
  stab:180,          //    Stabilitet vid anpassning efter manuell ändring
  maxWeekPct:20,     //    Riktvärde för jämna veckor (visas i regler/analys)
  t0:650,t1:1.0      //    Temperaturintervall i fas 2 (efter laglig DP-start)
};

function pad(n){return String(n).padStart(2,'0')}
function hm(s){const a=String(s||'0:0').split(':').map(Number);return (a[0]||0)*60+(a[1]||0)}
function fmtHM(m){return pad(Math.floor(m/60))+':'+pad(m%60)}
function fmtShort(m){return pad(Math.floor(m/60))+(m%60?':'+pad(m%60):'')}
function fmtDur(m){m=Math.round(m);const s=m<0?'−':'';m=Math.abs(m);return s+Math.floor(m/60)+(m%60?':'+pad(m%60):'')}
function h1(min){return (min/60).toFixed(1).replace('.',',')}
function fmtH(h){return String(h).replace('.',',')}
function codeOf(st,en){return pad(Math.floor(st/60))+pad(st%60)+'-'+pad(Math.floor(en/60))+pad(en%60);}
function parseCode(c){const m=/^(\d{2})(\d{2})-(\d{2})(\d{2})(?:@([a-z][a-z0-9]{0,15}))?$/.exec(String(c||''));if(!m)return null;
  const st=+m[1]*60+ +m[2],en=+m[3]*60+ +m[4];if(+m[2]>59||+m[4]>59||en>1440||en<=st||en-st>MAX_SHIFT)return null;
  return {st,en,g:m[5]||null,k:codeOf(st,en)};}
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function num(v,def){if(typeof v==='number'&&isFinite(v))return v;const s=String(v??'').replace(/[%\s ]/g,'').replace(',','.');const n=parseFloat(s);return isFinite(n)?n:def;}
function parseTime(v){const s=String(v??'').trim().replace(/[.,]/g,':');let m=s.match(/^(\d{1,2}):(\d{2})$/)||s.match(/^(\d{1,2})(\d{2})$/);
  if(!m){const h=s.match(/^(\d{1,2})$/);if(h)m=[0,h[1],'00'];}
  if(!m)return null;const h=+m[1],mi=+m[2];if(h===24&&mi===0)return '24:00';if(h>23||mi>59)return null;return pad(h)+':'+pad(mi);}
const cleanId=v=>String(v??'').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,16);
const cp=o=>JSON.parse(JSON.stringify(o));
function curveAt(curve,m){let n=0;for(const [t,c] of curve){if(hm(t)<=m)n=c;else break;}return n;}

function blank(orgName,units){
  const curves={};units.forEach(u=>u.groups.forEach(g=>curves[g.id]=cp(DEFAULT_CURVE)));
  return {v:8,example:false,stale:false,savedAt:null,
    settings:{orgName:orgName||'',accent:ACCENTS[0][0],weeks:4,fullTime:37,day:{start:'06:45',end:'21:30'},shift:{min:360,max:570},
      units:cp(units),curves,rules:Object.assign({},RULES),iterations:1000000},
    staff:[],locks:{},schedule:null};
}
function defaults(){
  const names=[
    ['Anna L','Bertil K','Cecilia M','David S','Elin J','Fatima A','Gustav N','Hanna P','Ida R','Jamal H','Karin Ö','Lena B','Maria T','Nils W'],
    ['Olle G','Petra H','Qasim R','Rut A','Sven E','Tove L','Ulf N','Vanja K','William F','Yasmin D','Zara B','Åke M','Ängla S','Örjan P'],
    ['Rosa C','Sara D','Tomas F','Ulla I','Vera Q','Yusuf Z','Åsa V','Amir M','Britt L','Camilla S','Dragan P','Emma K','Filip R','Greta N'],
    ['Hampus T','Irma J','Jonas W','Klara E','Leo H','Mira A','Noah B','Oskar L','Pia N','Roger S','Selma K','Tilda R','Ture M','Vilma O']];
  const groups=['g1','g2','g3','g4'],staff=[];let n=0;
  names.forEach((list,gi)=>list.forEach((nm,i)=>{n++;staff.push({id:'s'+n,name:nm,pct:100,group:groups[gi],wg:i%2?'B':'A',earliest:null,latest:null,maxLen:null});}));
  const S=blank('',[{id:'u1',name:'Omvårdnad',groups:[{id:'g1',name:'Grupp A'},{id:'g2',name:'Grupp B'}]},{id:'u2',name:'Demens',groups:[{id:'g3',name:'Grupp C'},{id:'g4',name:'Grupp D'}]}]);
  ['g3','g4'].forEach(g=>S.settings.curves[g].weekday=[['06:45',2],['07:00',5],['12:00',6],['14:00',4],['21:00',2]]);
  groups.forEach(g=>S.settings.curves[g].weekend=[['06:45',2],['07:00',4],['12:00',4],['14:00',4],['21:00',2]]);
  S.settings.shift.max=540;S.settings.longOff=3;
  return Object.assign(S,{example:true,staff});
}
function cleanCurve(src,d0,d1){
  const pts=new Map();(Array.isArray(src)?src:[]).slice(0,48).forEach(x=>{const t=parseTime(Array.isArray(x)?x[0]:x&&x.t),c=Math.round(num(Array.isArray(x)?x[1]:x&&x.n,NaN));
    if(!t||!isFinite(c))return;const m=hm(t);if(m<d0||m>=d1)return;pts.set(m,Math.max(0,Math.min(30,c)));});
  return [...pts.entries()].sort((a,b)=>a[0]-b[0]).map(([m,c])=>[fmtHM(m),c]);}

function normalize(S){
  const D=defaults();
  if(!S||typeof S!=='object')return D;
  const st=S.settings&&typeof S.settings==='object'?S.settings:{},d=D.settings,o={};
  const r=st.rules&&typeof st.rules==='object'?st.rules:{};
  const rn=(v,lo,hi,def,step)=>{const x=num(v,def);return isFinite(x)?Math.max(lo,Math.min(hi,Math.round(x/step)*step)):def;};
  o.rules={maxRow:rn(r.maxRow,3,7,RULES.maxRow,1),maxWeekDays:rn(r.maxWeekDays,4,7,RULES.maxWeekDays,1),lend:LEND_LABEL[r.lend]?r.lend:'behov'};
  const wk=Math.round(num(st.weeks,4));o.weeks=WEEK_OPTIONS.includes(wk)?wk:wk>4?8:4;
  o.longOff=LO_LENS.includes(+st.longOff)?+st.longOff:4;o.fullTime=Math.min(45,Math.max(20,Math.round(num(st.fullTime,37)*4)/4));o.iterations=d.iterations;
  o.orgName=String(st.orgName??'').replace(/\s+/g,' ').trim().slice(0,60);
  o.accent=/^#[0-9a-f]{6}$/i.test(st.accent)?st.accent.toLowerCase():ACCENTS[0][0];
  const day=st.day&&typeof st.day==='object'?st.day:{};let a=parseTime(day.start),b=parseTime(day.end);
  if(!a||!b||a==='24:00'||hm(a)<300||hm(b)-hm(a)<180){a=d.day.start;b=d.day.end;}
  o.day={start:a,end:b};const d0=hm(a),d1=hm(b);
  const sh=st.shift&&typeof st.shift==='object'?st.shift:{};
  const mx=Math.max(120,Math.min(MAX_SHIFT,d1-d0,Math.round(num(sh.max,d.shift.max)/15)*15)),mn=Math.max(120,Math.min(mx,Math.round(num(sh.min,d.shift.min)/15)*15));
  o.shift={min:mn,max:mx};
  const ids=new Set(),uid=(v,pre)=>{let id=cleanId(v);if(!/^[a-z]/.test(id))id='';if(!id||ids.has(id)){let i=1;while(ids.has(pre+i))i++;id=pre+i;}ids.add(id);return id;};
  const units=(Array.isArray(st.units)?st.units:[]).filter(u=>u&&typeof u==='object').slice(0,8).map(u=>({id:uid(u.id,'u'),name:String(u.name??'').replace(/\s+/g,' ').trim().slice(0,30)||'Avdelning',
    groups:(Array.isArray(u.groups)?u.groups:[]).filter(g=>g&&typeof g==='object').slice(0,8).map(g=>({id:uid(g.id,'g'),name:String(g.name??'').replace(/\s+/g,' ').trim().slice(0,20)||'Grupp'}))})).filter(u=>u.groups.length);
  o.units=units.length?units:cp(d.units);
  const gids=[];o.units.forEach(u=>u.groups.forEach(g=>gids.push(g.id)));const gset=new Set(gids);
  o.curves={};
  gids.forEach(g=>{const c=st.curves&&st.curves[g]&&typeof st.curves[g]==='object'?st.curves[g]:null;o.curves[g]={};
    ['weekday','weekend'].forEach(w=>o.curves[g][w]=cleanCurve(c&&Array.isArray(c[w])?c[w]:DEFAULT_CURVE[w],d0,d1));});
  const out={v:8,example:!!S.example,stale:!!S.stale,savedAt:typeof S.savedAt==='string'?S.savedAt:null,settings:o,staff:[],locks:{},schedule:null};
  const seen=new Set();
  (Array.isArray(S.staff)?S.staff:[]).forEach((x,i)=>{if(!x||typeof x!=='object')return;
    let id=String(x.id||'').replace(/[^\w-]/g,'');if(!id||seen.has(id))id='p'+i+'x'+Math.random().toString(36).slice(2,7);seen.add(id);
    const group=gset.has(x.group)?x.group:gids[0];
    const ml=x.maxLen==null||x.maxLen===''?null:Math.round(num(x.maxLen,NaN));
    const wgi=Math.max(0,'ABCD'.indexOf(x.wg));
    out.staff.push({id,name:String(x.name??'').replace(/\s+/g,' ').trim().slice(0,60)||'Namnlös',
      pct:Math.max(5,Math.min(100,Math.round(num(x.pct,100)))),group,wg:WG[wgi%2],
      earliest:parseTime(x.earliest),latest:parseTime(x.latest),maxLen:isFinite(ml)&&ml>=60&&ml<=MAX_SHIFT?ml:null,
      lo:Number.isInteger(x.lo)?x.lo:null});});
  const sids=new Set(out.staff.map(x=>x.id));
  const okCode=v=>{const c=parseCode(v);return !!c&&(!c.g||gset.has(c.g));};
  const copyMap=(src,dst,okVal)=>{if(!src||typeof src!=='object')return;Object.keys(src).forEach(id=>{if(!sids.has(id)||!src[id]||typeof src[id]!=='object')return;
    const o2={};Object.keys(src[id]).forEach(k=>{if(/^\d+$/.test(k)&&+k<o.weeks*7&&okVal(src[id][k]))o2[k]=src[id][k];});dst[id]=o2;});};
  copyMap(S.locks,out.locks,v=>v==='-'||okCode(v));
  if(S.schedule&&typeof S.schedule==='object'){out.schedule={};copyMap(S.schedule,out.schedule,okCode);}
  balanceTeams(out.staff,out.locks,o.weeks);balanceLongOff(out.staff,out.locks,o.weeks,o.longOff);
  return out;
}

export {
  DOW,DOWL,DAILY_REST,WEEKLY_REST,QUICK_REST,EVE_ROW,WEEK_MAX,EDGE_TOL,SUB_MIN,MAX_SHIFT,
  breakFor,BLOCK_WEEKS,WEEK_OPTIONS,ACCENTS,RULES,LEND_LABEL,KINDS,kindOf,LATE,lateMin,
  WG,wgIndex,balanceTeams,LO_PATS,LO_N,LO_LENS,loPat,loDays,balanceLongOff,DEFAULT_CURVE,W,
  pad,hm,fmtHM,fmtShort,fmtDur,h1,fmtH,codeOf,parseCode,mulberry32,num,parseTime,cleanId,cp,
  curveAt,blank,defaults,cleanCurve,normalize
};
