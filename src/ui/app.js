/* ================= Gränssnitt ================= */
const LS_KEY='schemaplaneraren-v8',OLD_KEYS=['schemaplaneraren-v7'];
const DOWS=['Mån','Tis','Ons','Tor','Fre','Lör','Sön'];
const LETTERS=['M','T','O','T','F','L','S'];
const PCTS=[100,95,90,85,80,75,70,65,60,55,50,45,40,35,30,25,20];
const CHEV='<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 6l4 4 4-4"/></svg>';
const ICON_OK='<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m3.5 8.5 3 3 6-7"/></svg>';
const ICON_BAD='<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M8 3.5v5.5M8 12.2v.3"/></svg>';
const ICON_WAIT='<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 2.5a5.5 5.5 0 1 0 5.5 5.5"/></svg>';
const ICON_X='<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
const ICON_HOME='<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2.5 7 8 2.5 13.5 7v6.5h-11z"/></svg>';
const ICON_MINUS='<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3.5 8h9"/></svg>';
const ICON_PLUS='<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3.5 8h9M8 3.5v9"/></svg>';

// welcome är 'start' första gången appen öppnas, 'guide' medan verksamheten läggs upp och tomt annars
let welcome='',guide=null,resetArm=false;
let cvG=null,cvW='weekday',fairCohort='all',fairSort='name',fairSortDir=1,fairMe=-1,fairQuery='',fairDetailsOpen=false,printUnit=0,printGroup=-1,printScope='all';   // bemanningskurva, rättvisevy & utskrift
let S=load(),A=null,busy=false,runId=0,tab='schema',mode='vecka',week=0,moved=new Set(),hist=[],todoOpen=false,statusItems=[],rulesOpen=false,popCtx=null,sheet=null,toastT=0,delArm=null;
const $=s=>document.querySelector(s);
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function initials(n){return String(n).split(/\s+/).filter(Boolean).map(x=>x[0]).join('').slice(0,2).toUpperCase()||'?'}
function range(v){const x=M.sh.V[v];return `${fmtShort(x.st)}–${fmtShort(x.en)}`}
// passets färg efter tid på dygnet, som CSS-variabler, så att celler, prickar och remsor färgas likadant
// passets tid på dygnet som klass, se .k0–.k2
function kcls(v){return ' k'+M.sh.kind[v];}
// Passets läge i arbetsdagen som en stapel på ett spår: tidigt pass till vänster, kvällspass till höger.
function tl(v){const st=S.settings,d0=hm(st.day.start),d1=hm(st.day.end),x=M.sh.V[v],f=t=>Math.max(0,Math.min(100,(t-d0)/(d1-d0)*100));
  return `<span class="tl" aria-hidden="true"><i style="left:${f(x.st).toFixed(1)}%;width:${Math.max(3,f(x.en)-f(x.st)).toFixed(1)}%"></i></span>`;}
function typeName(v){return KINDS[M.sh.kind[v]].name}
function clone(o){return o==null?o:JSON.parse(JSON.stringify(o))}
function pct(x){return Math.round(x*100)+' %'}
function dLong(dy){return `${DOWL[dy.dow]}, vecka ${dy.w+1}`}
function dShort(dy){return `${DOW[dy.dow]} v${dy.w+1}`}
function gFull(g){const G=M.G[g];return `${M.U[G.unit].name} ${G.name}`}
// gruppen för en persons pass en viss dag, men bara när den inte är personens hemgrupp
function awayLabel(p,d){const g=M.grp[p*M.N+d];if(g<0||g===M.home[p])return '';return M.G[g].unit===M.unit[p]?M.G[g].name:gFull(g);}
function staffIdx(g){return M.staff.map((x,p)=>p).filter(p=>M.home[p]===g)}
// Personerna i den ordning de står i schemat, så att pilarna på personens sida går till den ovanför eller under.
function personOrder(){return M.G.flatMap((G,g)=>staffIdx(g));}
function stepPerson(step){if(!sheet||sheet.kind!=='person')return;const L=personOrder(),i=L.indexOf(M.staff.findIndex(x=>x.id===sheet.id));
  const q=i<0?undefined:L[i+step];if(q!==undefined)openPerson(q);}
function newId(){return 'p'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)}
function allGroups(){const out=[];S.settings.units.forEach(u=>u.groups.forEach(g=>out.push({id:g.id,name:g.name,unit:u})));return out;}
function groupLabel(id){const g=allGroups().find(x=>x.id===id);return g?`${g.unit.name} ${g.name}`:'';}

/* ---------- lagring: bara i den här webbläsaren ----------
   Inget skickas till någon server. Säkerhetskopian är en JSON-fil som chefen sparar och öppnar själv. */
function load(){
  let o=null;
  for(const k of [LS_KEY,...OLD_KEYS]){try{const t=localStorage.getItem(k);if(t){o=JSON.parse(t);break;}}catch(e){o=null;}}
  if(!o){welcome='start';return defaults();}
  return normalize(o);
}
function persist(){S.savedAt=new Date().toISOString();store();}
function store(){try{localStorage.setItem(LS_KEY,JSON.stringify(S));}catch(e){toast('Webbläsaren kunde inte spara. Spara en säkerhetskopia till fil under Inställningar.');}}
// Verksamhetens namn och färg i toppfältet, fliken och knapparna.
function tint(hex,a){const n=parseInt(hex.slice(1),16),mix=c=>Math.round(c*a+255*(1-a));return `rgb(${mix(n>>16&255)},${mix(n>>8&255)},${mix(n&255)})`;}
function applyProfile(){const st=S.settings,rs=document.documentElement.style;
  rs.setProperty('--accent',st.accent);rs.setProperty('--accent-tint',tint(st.accent,.12));
  $('#orgName').textContent=st.orgName||'Schemaplaneraren';$('#orgSub').textContent=st.orgName?'Schemaplaneraren':'Grundschema för vård och omsorg';
  document.title=st.orgName?`${st.orgName} · Schemaplaneraren`:'Schemaplaneraren';}
/* Byter hela tillståndet: efter en säkerhetskopia, demodata eller välkomstguiden. */
function loadState(ns,msg){
  runId++;killWorkers();setBusy(false);S=ns;hist=[];moved=new Set();closePop();closeSheet();welcome='';guide=null;tab='schema';week=0;
  if(!S.example)persist();else{S.savedAt=null;store();}
  if(S.schedule&&Object.keys(S.schedule).length)refresh();
  else{M=buildModel(S);computeAll();A=analyze();renderAll();if(S.staff.length)solveFresh(false);}
  if(msg)toast(msg);
}
function resetAll(){
  runId++;killWorkers();setBusy(false);try{[LS_KEY,...OLD_KEYS].forEach(k=>localStorage.removeItem(k));}catch(e){}
  S=defaults();hist=[];moved=new Set();closePop();closeSheet();welcome='start';guide=null;tab='welcome';resetArm=false;
  M=buildModel(S);computeAll();A=analyze();renderAll();window.scrollTo({top:0});
}
function backupName(){const o=(S.settings.orgName||'Schemaplaneraren').replace(/[\\/:*?"<>|]+/g,'').trim()||'Schemaplaneraren';return `${o} säkerhetskopia ${new Date().toISOString().slice(0,10)}.json`;}
function saveBackup(){saveFile(backupName(),new Blob([JSON.stringify({app:'schemaplaneraren',savedAt:new Date().toISOString(),state:S})],{type:'application/json'}),'Säkerhetskopian laddas ner. Spara den på ett säkert ställe.');}
function openBackup(){const inp=document.createElement('input');inp.type='file';inp.accept='.json,application/json';
  inp.onchange=async()=>{const f=inp.files&&inp.files[0];if(!f)return;
    try{const o=JSON.parse(await f.text()),st=o&&o.state?o.state:o;if(!st||typeof st!=='object'||!st.settings||!Array.isArray(st.staff))throw new Error('format');
      loadState(normalize(st),'Säkerhetskopian är öppnad');}
    catch(e){toast('Filen kunde inte läsas. Välj en säkerhetskopia från Schemaplaneraren.');}};
  inp.click();}

/* ---------- körning ---------- */
function refresh(){M=buildModel(S);warmStart(S.schedule);computeAll();S.schedule=extract();A=analyze();renderAll();}
function snapshot(){hist.push(JSON.stringify({locks:S.locks,schedule:S.schedule,staff:S.staff,settings:S.settings,stale:S.stale,example:S.example}));if(hist.length>30)hist.shift();}
function undo(){if(busy||!hist.length)return;Object.assign(S,JSON.parse(hist.pop()));S=normalize(S);moved=new Set();closePop();persist();refresh();toast('Ångrat');}
const yieldNow=()=>document.hidden?new Promise(r=>{const c=new MessageChannel();c.port1.onmessage=()=>r();c.port2.postMessage(0);}):new Promise(r=>setTimeout(r,0));

/* Parallella Web Workers per avdelning, skapade direkt ur <script id="engine">.
   Varje avdelning löses oberoende i flera spår och det bästa resultatet per avdelning väljs.
   Vid enskild passändring (adjust) räknas bara berörd avdelning om, övriga står helt still. */
let workerURL=null,activeWorkers=[],stopReq=false,stopNowCb=null,busyKind='',busyThreads=1;
function getWorkerURL(){
  if(workerURL)return workerURL;
  if(typeof Worker==='undefined'||typeof Blob==='undefined')return null;
  const eng=$('#engine').textContent;
  const code=eng+`\nlet stopped=false;\nself.onmessage=function(e){const d=e.data;if(d&&d.type==='stop'){stopped=true;return;}stopped=false;try{`+
    `const r=solveUnit(d.S,d.ui,{kind:d.kind,prev:d.prev||null,iters:d.iters,seed:d.seed,shouldStop:()=>stopped,onProgress:f=>self.postMessage({type:'progress',jobId:d.jobId,frac:f})});`+
    `self.postMessage({type:'done',jobId:d.jobId,ui:d.ui,rows:r.rows,hard:r.hard,score:r.score});`+
    `}catch(err){self.postMessage({type:'error',message:err&&err.message||String(err)});}};`;
  try{workerURL=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));}catch(e){workerURL=null;}
  return workerURL;
}
function killWorkers(){activeWorkers.forEach(w=>{try{w.terminate();}catch(e){}});activeWorkers=[];stopNowCb=null;}
function stopSolve(){if(!busy||stopReq)return;stopReq=true;const b=$('#btnStop');if(b){b.disabled=true;b.textContent='Avslutar…';}
  if(stopNowCb&&stopNowCb())return;
  activeWorkers.forEach(w=>{try{w.postMessage({type:'stop'});}catch(e){}});}

/* Kör ett jobb per (avdelning, spår) på upp till maxWorkers parallella Web Workers och väljer bäst per avdelning. */
function runUnitJobs(jobs,maxWorkers,id){
  const url=getWorkerURL();if(!url||!jobs.length)return null;
  const nW=Math.min(maxWorkers,jobs.length),workers=[],prog=new Float64Array(jobs.length);
  try{for(let k=0;k<nW;k++)workers.push(new Worker(url));}
  catch(e){workers.forEach(w=>{try{w.terminate();}catch(_){}});return null;}
  activeWorkers=workers;
  const bestByUnit=new Map();
  let nextIdx=0,done=0,failed=false;
  const updateProg=()=>{let s=0;for(let j=0;j<jobs.length;j++)s+=prog[j];setProgress(s/jobs.length);};
  return new Promise((res,rej)=>{
    const dispatch=w=>{
      if(failed||id!==runId||nextIdx>=jobs.length)return;
      const jobId=nextIdx++,j=jobs[jobId];
      w.postMessage(Object.assign({jobId},j));
    };
    workers.forEach(w=>{
      w.onmessage=ev=>{const m=ev.data;if(id!==runId||failed)return;
        if(m.type==='progress'){prog[m.jobId]=m.frac;updateProg();}
        else if(m.type==='done'){
          prog[m.jobId]=1;updateProg();
          const prev=bestByUnit.get(m.ui);
          if(!prev||m.hard<prev.hard||(m.hard===prev.hard&&m.score<prev.score))bestByUnit.set(m.ui,m);
          if(++done===jobs.length){killWorkers();res(bestByUnit);}
          else dispatch(w);
        }else if(m.type==='error'){failed=true;killWorkers();rej(new Error(m.message));}};
      w.onerror=ev=>{if(failed)return;failed=true;killWorkers();rej(new Error(ev.message||'Worker-fel'));};
      dispatch(w);
    });
  });
}

/* Tidsbudgeterad parallell flerspårspool: startar kontinuerligt nya spår per avdelning tills tidsbudgeten
   (eller maxTracksPerUnit) är nådd, väljer alltid bästa resultat per avdelning och låter "Använd bästa hittills"
   avsluta omedelbart så snart varje avdelning har minst ett klart förslag. */
function runUnitBudget(unitIdxs,opts){
  const url=getWorkerURL();if(!url||!unitIdxs.length)return null;
  const {S:state,iters,baseSeed,maxWorkers,budgetMs,maxTracksPerUnit,id}=opts;
  const maxTotal=unitIdxs.length*maxTracksPerUnit;
  const nW=Math.min(maxWorkers,maxTotal),workers=[];
  try{for(let k=0;k<nW;k++)workers.push(new Worker(url));}
  catch(e){workers.forEach(w=>{try{w.terminate();}catch(_){}});return null;}
  activeWorkers=workers;
  const bestByUnit=new Map(),startedPerU=new Map(),activeFrac=new Map();
  unitIdxs.forEach(ui=>startedPerU.set(ui,0));
  const t0=Date.now();
  let rr=0,nextJobId=0,inFlight=0,doneCount=0,settled=false,timer=null;

  const updateNote=()=>{
    const el=$('#snote');
    if(!el)return;
    const base=nW>1?`Söker i ${nW} parallella spår och väljer det bästa per avdelning`:'Söker efter det bästa schemat';
    el.textContent=doneCount>0?`${base} · ${doneCount} försök klara.`:`${base}.`;
  };
  const updateProg=()=>{
    if(settled||id!==runId)return;
    let fracSum=0;activeFrac.forEach(f=>fracSum+=f);
    const doneFrac=(doneCount+fracSum)/maxTotal;
    const timeFrac=budgetMs>0?Math.min(.99,(Date.now()-t0)/budgetMs):0;
    const allHaveOne=bestByUnit.size===unitIdxs.length;
    setProgress(allHaveOne?Math.max(doneFrac,timeFrac):Math.min(.95,Math.max(doneFrac,timeFrac*.85)));
  };

  return new Promise((res,rej)=>{
    const finish=()=>{
      if(settled)return;settled=true;
      if(timer){clearInterval(timer);timer=null;}
      killWorkers();setProgress(1);res(bestByUnit);
    };
    const fail=err=>{
      if(settled)return;settled=true;
      if(timer){clearInterval(timer);timer=null;}
      killWorkers();rej(err);
    };
    stopNowCb=()=>{
      if(bestByUnit.size===unitIdxs.length){finish();return true;}
      return false;
    };
    const nextUnit=()=>{
      // Garantera minst ett spår per avdelning först; därefter round-robin så länge budget och tak tillåter
      for(let tries=0;tries<unitIdxs.length;tries++){
        const ui=unitIdxs[(rr++)%unitIdxs.length];
        const st=startedPerU.get(ui);
        if(st===0)return ui;
      }
      if(stopReq||Date.now()-t0>=budgetMs)return -1;
      for(let tries=0;tries<unitIdxs.length;tries++){
        const ui=unitIdxs[(rr++)%unitIdxs.length];
        if(startedPerU.get(ui)<maxTracksPerUnit)return ui;
      }
      return -1;
    };
    const dispatch=w=>{
      if(settled||id!==runId)return;
      const ui=nextUnit();
      if(ui<0){if(inFlight===0)finish();return;}
      const k=startedPerU.get(ui);startedPerU.set(ui,k+1);
      const jobId=nextJobId++;
      inFlight++;activeFrac.set(jobId,0);
      w.postMessage({jobId,kind:'fresh',S:state,ui,iters,seed:(baseSeed+ui*131+k*7919)>>>0});
    };
    timer=setInterval(()=>{
      if(settled||id!==runId){clearInterval(timer);timer=null;return;}
      updateProg();
      // Avsluta mjukt när budgeten löpt ut och alla avdelningar har minst ett färdigt förslag
      if(Date.now()-t0>=budgetMs&&bestByUnit.size===unitIdxs.length)finish();
    },150);
    workers.forEach(w=>{
      w.onmessage=ev=>{const m=ev.data;if(settled||id!==runId)return;
        if(m.type==='progress'){activeFrac.set(m.jobId,m.frac);updateProg();}
        else if(m.type==='done'){
          inFlight--;doneCount++;activeFrac.delete(m.jobId);
          const prev=bestByUnit.get(m.ui);
          if(!prev||m.hard<prev.hard||(m.hard===prev.hard&&m.score<prev.score))bestByUnit.set(m.ui,m);
          updateNote();updateProg();
          if((stopReq||Date.now()-t0>=budgetMs)&&bestByUnit.size===unitIdxs.length){finish();return;}
          dispatch(w);
        }else if(m.type==='error')fail(new Error(m.message));};
      w.onerror=ev=>fail(new Error(ev.message||'Worker-fel'));
      dispatch(w);
    });
  });
}

// Medan motorn söker visar statusrutan vad som händer och hur långt den kommit, och schemat tonas ner.
function setBusy(b,kind,threads){busy=b;stopReq=false;busyKind=b?(kind||'fresh'):'';busyThreads=b?(threads||1):1;
  const nb=$('#btnNew');if(nb)nb.disabled=b;$('#progress').hidden=!b;if(b)$('#pbar').style.width='0%';
  $('#tab-schema').classList.toggle('busy',b);if(b){renderStatus();setProgress(0);}}
function setProgress(f){const pc=(Math.min(1,f)*100).toFixed(0)+'%';$('#pbar').style.width=pc;
  const sb=$('#sbar'),sp=$('#spct');if(sb)sb.style.width=pc;if(sp)sp.textContent=pc.replace('%',' %');}

async function solveFresh(record){
  if(busy)return;if(record)snapshot();const id=++runId;
  const hw=(typeof navigator!=='undefined'&&navigator.hardwareConcurrency)||2;
  const maxW=Math.min(8,Math.max(1,hw));
  M=buildModel(S);
  const unitIdxs=M.U.map((_,ui)=>ui).filter(ui=>M.staff.some((_,p)=>M.unit[p]===ui));
  const baseSeed=(Math.random()*1e9)|0;
  // Första laddningen (demo/guide) hålls snabb (~3,5 s); "Lägg om schemat" söker djupare (~12 s, upp till 32 spår/avd).
  const deep=!!record;
  const iters=deep?Math.max(1200000,S.settings.iterations||1000000):(S.settings.iterations||1000000);
  const budgetMs=deep?12000:3500;
  const maxTracksPerUnit=deep?32:8;
  const useW=!!getWorkerURL()&&unitIdxs.length>0;
  setBusy(true,'fresh',useW?Math.min(maxW,unitIdxs.length*maxTracksPerUnit):1);
  try{
    const merged={};
    let bestMap=null;
    if(useW){
      try{bestMap=await runUnitBudget(unitIdxs,{S,iters,baseSeed,maxWorkers:maxW,budgetMs,maxTracksPerUnit,id});}
      catch(e){if(id!==runId)return;bestMap=null;}
      if(id!==runId)return;
    }
    if(bestMap){
      bestMap.forEach(r=>Object.assign(merged,r.rows));
    }else{
      for(let ji=0;ji<unitIdxs.length&&!stopReq;ji++){
        const ui=unitIdxs[ji];
        const r=solveUnit(S,ui,{kind:'fresh',iters,seed:(baseSeed+ui*131)>>>0,shouldStop:()=>stopReq,onProgress:f=>setProgress((ji+f)/unitIdxs.length)});
        Object.assign(merged,r.rows);
        await yieldNow();if(id!==runId)return;
      }
    }
    S.schedule=merged;M=buildModel(S);warmStart(S.schedule);computeAll();
    S.schedule=extract();S.stale=false;A=analyze();moved=new Set();
    if(record||!S.example)persist();else store();
  }catch(e){console.error(e);toast('Något gick fel när schemat lades. Försök igen.');}
  finally{if(id===runId){killWorkers();setBusy(false);if(!A&&M){A=analyze();}renderAll();}}
  if(id===runId&&record)toast('Schemat är omlagt',true);
}

/* Anpassar schemat efter en ändring: räknar bara om berörd avdelning (övriga står helt orörda)
   så att ändringen blir nästan ögonblicklig och stör så få kollegor som möjligt. */
async function adjust(prev,skipKey,msg,targetUnits){
  if(busy)return;
  if(!prev||!Object.keys(prev).length)return solveFresh(false);
  const id=++runId;
  const hw=(typeof navigator!=='undefined'&&navigator.hardwareConcurrency)||2;
  const maxW=Math.min(2,Math.max(1,hw));
  S=normalize(S);M=buildModel(S);
  const allUnits=M.U.map((_,ui)=>ui).filter(ui=>M.staff.some((_,p)=>M.unit[p]===ui));
  const units=targetUnits&&targetUnits.length?allUnits.filter(ui=>targetUnits.includes(ui)):allUnits;
  const baseSeed=(Math.random()*1e9)|0;
  const iters=90000;
  const jobs=[];
  units.forEach(ui=>{for(let k=0;k<maxW;k++)jobs.push({kind:'adjust',S,prev,ui,iters,seed:(baseSeed+ui*131+k*7919)>>>0});});
  const useW=!!getWorkerURL()&&jobs.length>0;
  setBusy(true,'adjust',useW?Math.min(maxW,jobs.length):1);
  try{
    const merged={};
    // Behåll orörda avdelningar exakt som tidigare
    const touchedSet=new Set(units);
    M.staff.forEach((x,p)=>{if(!touchedSet.has(M.unit[p])&&prev&&prev[x.id])merged[x.id]=clone(prev[x.id]);});
    let bestMap=null;
    if(useW){
      try{bestMap=await runUnitJobs(jobs,maxW,id);}
      catch(e){if(id!==runId)return;bestMap=null;}
      if(id!==runId)return;
    }
    if(bestMap){
      bestMap.forEach(r=>Object.assign(merged,r.rows));
    }else{
      for(let ji=0;ji<units.length;ji++){
        const ui=units[ji];
        const r=solveUnit(S,ui,{kind:'adjust',prev,iters,seed:(baseSeed+ui*131)>>>0,onProgress:f=>setProgress((ji+f)/units.length)});
        Object.assign(merged,r.rows);
        await yieldNow();if(id!==runId)return;
      }
    }
    S.schedule=merged;M=buildModel(S);warmStart(S.schedule);computeAll();
    S.schedule=extract();A=analyze();
    moved=new Set();M.staff.forEach((x,p)=>{for(let d=0;d<M.N;d++){const a=(prev&&prev[x.id]||{})[d]||'',b=(S.schedule[x.id]||{})[d]||'';if(a!==b)moved.add(p*M.N+d);}});
    if(skipKey)skipKey.forEach(k=>moved.delete(k));
    persist();
  }catch(e){console.error(e);toast('Något gick fel. Ändringen är sparad, men schemat kunde inte anpassas.');}
  finally{if(id===runId){killWorkers();setBusy(false);renderAll();}}
  if(id!==runId)return;
  const n=moved.size;
  toast(msg+(n?` · ${n} ${n===1?'annan ruta':'andra rutor'} justerades`:''),true);
}
function change(fn,msg,targetUnits){if(busy)return;snapshot();const prev=clone(S.schedule);const skip=fn()||null;S.example=false;return adjust(prev,skip,msg,targetUnits);}
/* Ändringar i personal och inställningar sparas direkt men lägger inte om schemat förrän chefen vill. */
function edit(fn,opts){if(busy)return false;snapshot();const r=fn();if(r===false){hist.pop();return false;}S.example=false;S=normalize(S);if(!opts||opts.stale!==false)S.stale=true;persist();refresh();return true;}
function updateSchedule(){if(busy)return;snapshot();const prev=clone(S.schedule);S.stale=false;adjust(prev,null,'Schemat är uppdaterat',null);}

/* ---------- rendering ---------- */
function renderAll(){applyProfile();renderTabs();renderBanner();
  if(tab==='welcome'){renderWelcome();return;}
  if(tab==='schema'){renderStatus();renderSchema();}
  if(tab==='regler')renderRegler();
  $('#btnUndo').disabled=!hist.length||busy;
  if(sheet&&sheet.kind==='person'){const p=M.staff.findIndex(x=>x.id===sheet.id);if(p>=0)openPerson(p,true);else closeSheet();}
  else if(sheet&&sheet.kind==='day'){if(sheet.d<M.N&&sheet.g<M.G.length)openDay(sheet.d,sheet.g,true);else closeSheet();}
}
function renderTabs(){['schema','regler','welcome'].forEach(t=>$('#tab-'+t).hidden=t!==tab);
  $('.top .tools').hidden=tab==='welcome';
  $('#mainNav').hidden=tab==='welcome';
  $('#mainNav').querySelectorAll('button').forEach(b=>setCurrent(b,b.dataset.tab===tab,'page'));}
function setCurrent(b,on,v){if(on)b.setAttribute('aria-current',v||'true');else b.removeAttribute('aria-current');}
function renderBanner(){
  const b=$('#banner');let h='';
  if(tab==='welcome'){b.hidden=true;return;}
  if(S.stale&&!busy)h=`<span><b>Personal eller inställningar har ändrats.</b> Uppdatera schemat så att ändringarna kommer med.</span><button class="btn primary" id="bnUpdate">Uppdatera schemat</button>`;
  else if(S.example&&!busy)h=`<span><b>Det här är demodata.</b> Prova fritt. När du vill börja på riktigt lägger du upp er verksamhet, och demodatan försvinner.</span><button class="btn primary" id="bnGuide">Lägg upp er verksamhet</button>`;
  b.innerHTML=h;b.hidden=!h;}

function renderStatus(){
  const el=$('#status');
  if(busy){const fresh=busyKind!=='adjust';el.className='status wait busy';
    const note=fresh?(busyThreads>1?`Söker i ${busyThreads} parallella spår och väljer det bästa schemat.`:'Motorn prövar miljontals kombinationer för att hitta det bästa schemat.'):'Det tar några sekunder.';
    el.innerHTML=`<div class="shead"><span class="sicon spin">${ICON_WAIT}</span><span class="stext"><b>${fresh?'Lägger ett nytt schema':'Anpassar schemat'}</b>`+
      `<span id="snote">${note}</span></span><span class="spct" id="spct">0 %</span>${fresh?`<button class="btn small" id="btnStop"${stopReq?' disabled':''}>${stopReq?'Avslutar…':'Använd bästa hittills'}</button>`:''}</div>`+
      `<div class="strack"><div class="sbar" id="sbar"></div></div>`;return;}
  if(!M.P){el.className='status wait';
    el.innerHTML=`<div class="shead"><span class="sicon">${ICON_WAIT}</span><span class="stext"><b>Ingen personal ännu</b><span>Lägg till personal nedan, sedan läggs schemat.</span></span></div>`;return;}
  // Helgpassen till vikarie står redan i underrubriken, så listan tar bara upp sådant som kräver handling.
  const a=A,items=statusItems=a.todo.filter(i=>i.sev!=='vik'),hardN=items.filter(i=>i.sev==='hard').length;
  const bad=hardN>0,lawN=a.dailyV+a.weeklyV;
  const title=bad?`${hardN} ${hardN===1?'sak behöver':'saker behöver'} åtgärdas`:'Schemat är klart';
  const st=subTotals(),hh=x=>fmtDur(x)+' h';
  const sub=[lawN?`${lawN} brister mot arbetstidslagen`:'Följer arbetstidslagen',
    a.shortWd?`${Math.max(1,Math.round(a.shortWd/60))} timmar saknas i bemanningen på vardagar`:'Bemanningen täcks alla vardagar',
    st.n?'':'ingen vikarie behövs'].filter(Boolean).join(' · ');
  // Vikarietimmarna delas efter vad de kostar: vardag före 19, vardag efter 19 och helg. Rättvisebetyget länkar till vyn Rättvisa.
  const fs=a.fairSummary,fairLink=fs&&a.totN?`<button class="fjump" id="goFair" title="Visa hur jämnt schemat är mellan kollegor">Rättvisa ${fs.score}/100 · ${esc(fs.label)} →</button>`:'';
  const subRow=st.n||fairLink?`<div class="ssub" title="En vikarie tas in minst ${SUB_MIN/60} timmar, även när luckan är kortare">${st.n?`<span class="sst">Vikarie på ${M.WK} veckor</span><span><b>${hh(st.day)}</b>vardag före ${LATE/60}</span><span><b>${hh(st.eve)}</b>vardag efter ${LATE/60}</span><span><b>${hh(st.we)}</b>helg</span><span><b>${hh(st.day+st.eve+st.we)}</b>totalt, ${st.n} pass</span>`:''}${fairLink}</div>`:'';
  const more=items.length?`<span class="smore">${items.length} att titta på ${CHEV}</span>`:'';
  el.className='status '+(bad?'bad':'ok')+(todoOpen&&items.length?' open':'');
  el.innerHTML=`<button class="shead" id="sToggle" ${items.length?'':'disabled'} aria-expanded="${todoOpen}"><span class="sicon">${bad?ICON_BAD:ICON_OK}</span><span class="stext"><b>${title}</b><span>${sub}</span></span>${more}</button>`+subRow+
    (todoOpen&&items.length?`<ul class="todo">${items.map((i,k)=>`<li><button data-k="${k}"><i class="sev ${i.sev}"></i><span class="tname">${i.p>=0?esc(M.staff[i.p].name):'Bemanning'}</span><span class="what">${esc(i.text)}</span><span class="when">${i.d>=0?dShort(M.days[i.d]):''}</span></button></li>`).join('')}</ul>`:'');
}

function legend(kind){
  const st=S.settings;
  const kinds=KINDS.map((t,k)=>`<span><i class="kc k${k}"></i>${t.name} <span class="muted">${t.hint}</span></span>`).join('');
  const how=kind==='period'?`${kinds}<span><i class="c free lo" style="width:12px;height:12px;border-radius:4px"></i>Långledighet (${M.loLen} dagar)</span>`:`${kinds}<span><span class="tl"><i style="left:8%;width:52%"></i></span>Stapeln visar var i arbetsdagen ${st.day.start}–${st.day.end} passet ligger</span>`;
  return `<div class="legend">${how}<span><i style="background:currentColor;opacity:.4;width:6px;height:6px;border-radius:50%"></i>Ändrat av dig</span><span><span class="awaytag">CD</span>I en annan grupp</span>${moved.size?'<span><i style="box-shadow:0 0 0 2px var(--accent)"></i>Justerat av systemet</span>':''}</div>`;
}
function renderSchema(){
  $('#modeSeg').querySelectorAll('button').forEach(b=>setCurrent(b,b.dataset.mode===mode));
  week=Math.max(0,Math.min(week,M.WK-1));
  $('#stepper').hidden=mode!=='vecka';
  $('#wLabel').textContent=`Vecka ${week+1} av ${M.WK}`;
  $('#wPrev').disabled=week<=0;$('#wNext').disabled=week>=M.WK-1;
  const v=$('#schemaView');
  const empty=busy&&!S.schedule&&M.P>0;
  $('#tab-schema .bar').hidden=empty;
  if(empty){v.innerHTML='';return;}
  v.innerHTML=!M.P||mode==='vecka'?weekTable():mode==='period'?periodView():fairnessView();
}
function addButtons(gid){return `<span class="addrow"><button class="btn ghost" data-add="${gid}">+ Lägg till person</button></span>`;}
function weekTable(){
  const m=M,a=A,days=m.days.filter(d=>d.w===week),cols=days.length+2;
  let h=`<div class="tw"><table class="wt"><thead><tr><th class="nmc">Personal</th>${days.map(dy=>`<th class="${dy.we?'we':''}"><button class="dayh" data-day="${dy.d}" data-g="-1" title="Se hur ${DOWL[dy.dow].toLowerCase()} är bemannad i alla grupper">${DOWS[dy.dow]}</button></th>`).join('')}<th class="hc">Timmar</th></tr></thead><tbody>`;
  m.G.forEach((G,g)=>{
    const ps=staffIdx(g);
    h+=`<tr class="gh"><th colspan="${cols}">${esc(m.U[G.unit].name)} · ${esc(G.name)} <span>· ${ps.length} ${ps.length===1?'person':'personer'}</span></th></tr>`;
    if(!ps.length)h+=`<tr><td colspan="${cols}" class="empty">Ingen personal i ${esc(G.name)} ännu.</td></tr>`;
    ps.forEach(p=>{const x=m.staff[p],s=a.persons[p];
      h+=`<tr><th class="nmc"><button class="who" data-p="${p}"><span class="av">${esc(initials(x.name))}</span><span class="nmw"><b>${esc(x.name)}</b><small>${x.pct} %</small></span></button></th>`;
      days.forEach(dy=>{const i=p*m.N+dy.d,v=m.row[p][dy.d];let cls='cell '+(v>=0?'sh'+kcls(v):'off');
        if(m.lock[i]!==-2)cls+=' lockd';if(a.flags[i]===2)cls+=' flag';if(moved.has(i))cls+=' moved';
        const where=v>=0?awayLabel(p,dy.d):'';
        const t=`${esc(x.name)}, ${dLong(dy)}: ${v>=0?esc(typeName(v))+' '+range(v)+(where?' i '+esc(where):''):'ledig'}`;
        h+=`<td class="${dy.we?'we':''}"><button class="${cls}" data-p="${p}" data-d="${dy.d}" title="${t}" aria-label="${t}">${v>=0?tl(v)+range(v)+(where?`<small class="away">i ${esc(where)}</small>`:''):''}</button></td>`;});
      h+=`<td class="hc">${fmtDur(s.weeks[week]||0)} h</td></tr>`;});
    if(ps.length||curveHas(G.id))h+=`<tr class="cov"><th class="nmc">Bemanning ${esc(G.name)}</th>${days.map(dy=>{const miss=a.missG[g][dy.d],vik=dy.we;
      return `<td class="${dy.we?'we':''}"><button class="covb" data-day="${dy.d}" data-g="${g}" title="Se hur ${DOWL[dy.dow].toLowerCase()} är bemannad i ${esc(G.name)}">${miss?`<span class="tag ${vik?'warn':'bad'}">${vik?'vikarie':miss+' saknas'}</span>`:'<span class="okc">✓</span>'}</button></td>`;}).join('')}<td></td></tr>`;
    h+=`<tr class="addrow"><td colspan="${cols}">${addButtons(G.id)}</td></tr>`;
  });
  return h+'</tbody></table></div>'+legend();
}
function periodView(){
  const m=M,a=A,weeks=[...Array(m.WK).keys()];
  let h=`<div class="people"><div class="phead"><span class="hint">Klicka på en dag för att ändra</span><div class="strip" style="grid-template-columns:repeat(${m.WK},minmax(0,1fr))">${weeks.map(w=>`<div class="wkl"><span>Vecka ${w+1}</span><div class="letters">${LETTERS.map(l=>`<span>${l}</span>`).join('')}</div></div>`).join('')}</div><span class="hint" style="text-align:right">Timmar</span></div>`;
  m.G.forEach((G,g)=>{
    const ps=staffIdx(g);
    h+=`<div class="ptitle">${esc(m.U[G.unit].name)} · ${esc(G.name)} · ${ps.length}</div>`;
    ps.forEach(p=>{const x=m.staff[p],s=a.persons[p],loSet=new Set();
      // Markera hela långledigheten (de reserverade dagarna och den angränsande lediga helgen) i mjuk grön ton.
      if(x.lo!=null&&m.N>=28){for(let b=0;b*4<m.WK;b++){const wk=b*4+(1-wgIndex(x))+2*(x.lo%2),sa=wk*7+5;
        loSet.add(sa);loSet.add(sa+1);loPat(m.loLen)[x.lo>>1].o.forEach(o=>loSet.add((sa+o+m.N)%m.N));}}
      h+=`<div class="prow"><button class="who" data-p="${p}"><span class="av">${esc(initials(x.name))}</span><span class="nmw"><b>${esc(x.name)}</b><small>${x.pct} %</small></span></button><div class="strip" style="grid-template-columns:repeat(${m.WK},minmax(0,1fr))">`;
      weeks.forEach(w=>{h+='<div class="wk">';
        for(let d=w*7;d<w*7+7;d++){const i=p*m.N+d,v=m.row[p][d],dy=m.days[d];
          let cls='c '+(v>=0?'kc':'free'+(dy.we?' we':''));
          if(v<0){
            if(loSet.has(d))cls+=' lo';
            const prevF=d>w*7&&m.row[p][d-1]<0,nextF=d<w*7+6&&m.row[p][d+1]<0;
            if(prevF&&nextF)cls+=' off-m';else if(prevF)cls+=' off-r';else if(nextF)cls+=' off-l';}
          if(a.flags[i]===2)cls+=' flag';if(moved.has(i))cls+=' moved';
          const where=v>=0?awayLabel(p,d):'';if(where)cls+=' awayc';
          const t=`${dLong(dy)}: ${v>=0?esc(typeName(v))+' '+range(v)+(where?' i '+esc(where):''):loSet.has(d)?'ledig (långledighet)':'ledig'}`;
          h+=`<button class="${cls}${v>=0?kcls(v):''}" data-p="${p}" data-d="${d}" title="${t}" aria-label="${esc(x.name)}, ${t}"></button>`;}
        h+='</div>';});
      const dev=s.mins-s.target;
      h+=`</div><span class="pstat"><span class="${s.hoursOk?'':'bad'}">${s.hoursOk?fmtDur(s.mins)+' h':(dev>0?'+':'')+fmtDur(dev)+' h'}</span></span></div>`;});
    h+=`<div class="addrow">${addButtons(G.id)}</div>`;
  });
  return h+`<div style="padding:0 12px 12px">${legend('period')}</div></div>`;
}
/* Divergerande balansstapel kring kollegornas snitt (mitten = 0). */
function balanceBar(f){
  if(!f)return '';
  const cap=2.5,mag=Math.min(50,Math.max(4,Math.abs(f.burden)/cap*50));
  const left=f.burden>=0?50:(50-mag);
  return `<div class="bbar"><span class="btrack" title="Avvikelse från kollegornas snitt (${f.burden>=0?'+':''}${f.burden.toFixed(1)})"><span class="bfill ${f.cls}" style="left:${left.toFixed(1)}%;width:${mag.toFixed(1)}%"></span></span><span class="blab ${f.cls}">${esc(f.label)}</span></div>`;
}
/* Rättvisevy: tydlig och lättbegriplig för personal på golvet, med alla 18 mått ett klick bort för chef och fack. */
function fairUnitLbl(r,v){
  if(r.n==='8'||r.n==='9')return v===1?'1 dag':v+' dagar';
  if(r.n==='10')return v+' st';
  if(r.n==='14'||r.n==='18')return v===1?'1 gång':v+' ggr';
  if(r.n==='2'||r.n==='4'||r.n==='5')return v===1?'1 kväll':v+' kvällar';
  if(r.n==='1'||r.n==='3')return v===1?'1 pass':v+' pass';
  return `${v}${r.unit?' '+r.unit:''}`;
}
function fairPlainText(r,st){
  if(!st||!st.n)return '';
  const n=st.n;
  if(st.lo===st.hi){
    if(r.n==='9')return `Alla ${n} får ${st.lo} dagar sammanhängande ledighet.`;
    if(r.n==='8')return `Alla ${n} jobbar högst ${st.lo} dagar i rad.`;
    if(r.n==='10')return `Alla ${n} har exakt ${st.lo} enstaka lediga dagar.`;
    if(r.n==='14')return st.lo===0?`Alla ${n} slipper helt korta vilor under ${QUICK_REST} timmar.`:`Alla ${n} har ${st.lo} kort vila.`;
    if(r.n==='18')return st.lo===0?`Alla ${n} jobbar bara i sin egen grupp.`:`Alla ${n} hjälper till i annan grupp ${st.lo} ${st.lo===1?'gång':'gånger'}.`;
    return `Alla ${n} har exakt ${fairUnitLbl(r,st.lo)}.`;
  }
  if(st.buckets.length===2){
    const [b0,b1]=st.buckets;
    if(r.n==='14'&&b0.v===0)return `${b0.list.length} av ${n} slipper helt. ${b1.list.length} får det ${b1.v===1?'bara 1 gång':b1.v+' gånger'}.${st.opt==='min'?' Går inte att dela jämnare.':''}`;
    if(r.n==='18'&&b0.v===0)return `${b0.list.length} av ${n} jobbar bara i sin egen grupp. ${b1.list.length} hjälper till ${b1.v===1?'1 gång':b1.v+' gånger'}.${st.opt==='min'?' Går inte att dela jämnare.':''}`;
    const tail=st.opt==='min'?` Med totalt ${st.sum} på ${n} personer går det inte att dela jämnare.`:'';
    return `${b0.list.length} av ${n} har ${fairUnitLbl(r,b0.v)}, ${b1.list.length} har ${fairUnitLbl(r,b1.v)}.${tail}`;
  }
  const oLo=Math.floor(st.avg),oHi=Math.ceil(st.avg);
  const coreN=st.buckets.filter(b=>b.v>=oLo&&b.v<=oHi).reduce((a,b)=>a+b.list.length,0);
  const u=r.n==='2'||r.n==='4'||r.n==='5'?' kvällar':r.n==='8'||r.n==='9'?' dagar':r.unit?' '+r.unit:'';
  return `De flesta (${coreN} av ${n}) ligger på ${oLo===oHi?oLo:`${oLo}–${oHi}`}${u}. Alla ligger mellan ${st.lo} och ${st.hi}.`;
}
function fairBucketsHtml(r,st,m,labeled){
  const avgS=String(Math.round(st.avg*10)/10).replace('.',',');
  const optLo=Math.floor(st.avg),optHi=Math.ceil(st.avg);
  if(st.buckets.length>6&&st.hi>st.lo){
    const mxC=Math.max(...st.buckets.map(b=>b.list.length));
    const bars=st.buckets.map(b=>{
      const pos=(4+(b.v-st.lo)/(st.hi-st.lo)*92).toFixed(1),hPct=Math.max(22,Math.round(b.list.length/mxC*84));
      const names=b.list.map(x=>m.staff[x.p].name),isOpt=Math.abs(b.v-st.avg)<=Math.max(1,(st.hi-st.lo)*.2);
      const tip=`${b.v}${r.unit?' '+r.unit:''}: ${b.list.length} ${b.list.length===1?'person':'personer'} (${names.slice(0,10).join(', ')}${names.length>10?' …':''})`;
      return `<button class="frbar${isOpt?' opt':''}" data-p="${b.list[0].p}" style="left:${pos}%;height:${hPct}%" title="${esc(tip)}" aria-label="${esc(tip)}"></button>`;
    }).join('');
    return `<div class="frange"><span class="fend">${st.lo}${r.unit||''}</span><div class="frtrack"><span class="fravg" style="left:${(4+(st.avg-st.lo)/(st.hi-st.lo)*92).toFixed(1)}%" title="Snitt ${avgS}${r.unit?' '+r.unit:''}"></span>${bars}</div><span class="fend">${st.hi}${r.unit||''}</span></div>`;
  }
  return st.buckets.map(b=>{
    const isOpt=b.v>=optLo&&b.v<=optHi;
    const pctW=Math.round(b.list.length/st.n*76);
    const names=b.list.map(x=>m.staff[x.p].name);
    const lbl=labeled?fairUnitLbl(r,b.v):`${b.v}${r.unit||''}`;
    const tip=`${lbl}: ${b.list.length} ${b.list.length===1?'person':'personer'} (${names.slice(0,12).join(', ')}${names.length>12?' …':''})`;
    const dots=b.list.length<=10?`<span class="fdots">${b.list.map(x=>`<button class="fdot" data-p="${x.p}" title="${esc(m.staff[x.p].name)}: ${lbl}" aria-label="${esc(m.staff[x.p].name)}"></button>`).join('')}</span>`
      :`<span class="fbar" style="width:${Math.max(12,pctW)}px"></span><span class="fcnt">${b.list.length} pers.</span>`;
    return `<span class="fbuck${isOpt?' opt':''}" title="${esc(tip)}"><b>${esc(lbl)}</b>${dots}</span>`;
  }).join('');
}
/* Konkret praktisk sammanfattning per individ: vad "tyngre" eller "lättare" faktiskt betyder i pass, dagar och timmar. */
function personPractice(p){
  const m=M,a=A,s=a.persons[p],st=m.staff[p],f=s.fair;
  const peers=(f&&f.peerIdxs?f.peerIdxs:a.persons.filter(y=>y.n).map(y=>y.p)).map(q=>a.persons[q]);
  const ePeers=peers.filter(y=>y.canEve),ep=ePeers.length?ePeers:peers;
  const wkH=x=>x.wkRestN?x.wkRestSum/x.wkRestN/60:0;
  const rng=(list,fn)=>{const vs=list.map(fn);return {lo:Math.min(...vs),hi:Math.max(...vs),avg:vs.reduce((u,v)=>u+v,0)/vs.length};};
  const modeOf=(list,fn)=>{const c=new Map();list.forEach(x=>{const v=fn(x);c.set(v,(c.get(v)||0)+1);});
    let best=fn(list[0]),bn=-1;for(const [v,n] of c){if(n>bn||(n===bn&&v<best)){best=v;bn=n;}}return best;};
  const rWe=rng(peers,x=>x.we),rWeE=rng(ep,x=>x.weEve),rEv=rng(ep,x=>x.ev),rFri=rng(ep,x=>x.friEve);
  const rMon=rng(peers,x=>x.monDay),rLo=rng(peers,x=>x.maxOff),rSing=rng(peers,x=>x.singles),rRun=rng(peers,x=>x.maxRun);
  const rQk=rng(peers,x=>x.quick),rAw=rng(peers,x=>x.away),rPk=rng(peers,x=>Math.round(x.maxWeek/60)),rWk=rng(peers,wkH);
  const tFri=modeOf(ep,x=>x.friEve),tQk=modeOf(peers,x=>x.quick),tSing=modeOf(peers,x=>x.singles);
  const tAw=modeOf(peers,x=>x.away),tEv=modeOf(ep,x=>x.ev),tMon=modeOf(peers,x=>x.monDay),tWeE=modeOf(ep,x=>x.weEve),tRun=modeOf(peers,x=>x.maxRun);
  const heavier=[],lighter=[],same=[];
  const gName=m.G[m.home[p]].name;
  // Vad som är tyngre än typisk kollega
  if(s.canEve&&s.friEve>tFri){const d=s.friEve-tFri;
    heavier.push({w:10,t:d===1?'1 extra fredagskväll':`${d} extra fredagskvällar`,s:d===1?'1 extra fre-kväll':`${d} extra fre-kvällar`,
      d:`Du har ${s.friEve} på ${m.WK} veckor — de flesta kollegor har ${tFri}.`});}
  if(s.quick>tQk){const d=s.quick-tQk;
    heavier.push({w:9,t:d===1?'1 kort vila (kväll → morgon)':`${d} korta vilor (kväll → morgon)`,s:d===1?'1 kort vila':`${d} korta vilor`,
      d:`Vila under ${QUICK_REST} timmar ${s.quick===1?'1 gång':s.quick+' gånger'} — de flesta har ${tQk===0?'inga alls':tQk}.`});}
  if(s.singles>tSing){const d=s.singles-tSing;
    heavier.push({w:8,t:d===1?'1 extra strödag':`${d} extra strödagar`,s:d===1?'1 extra strödag':`${d} extra strödagar`,
      d:`Du har ${s.singles} ensamma lediga dagar istället för ${tSing} som de flesta kollegor.`});}
  if(s.away>tAw){const d=s.away-tAw;
    heavier.push({w:7,t:d===1?'1 pass i annan grupp':`${d} pass i annan grupp`,s:d===1?'1 pass i annan grupp':`${d} i annan grupp`,
      d:`Hjälper till ${s.away===1?'1 gång':s.away+' gånger'} utanför ${gName} — de flesta jobbar bara i sin egen grupp.`});}
  if(s.canEve&&s.weEve>tWeE){const d=s.weEve-tWeE;
    heavier.push({w:8,t:d===1?'1 extra helgkväll':`${d} extra helgkvällar`,s:d===1?'1 extra helgkväll':`${d} extra helgkvällar`,
      d:`Du har ${s.weEve} helgkvällar — de flesta har ${tWeE}.`});}
  if(s.canEve&&s.ev>tEv){const d=s.ev-tEv;
    heavier.push({w:6,t:d===1?'1 extra kvällspass':`${d} extra kvällspass`,s:d===1?'1 extra kväll':`${d} extra kvällar`,
      d:`Du har ${s.ev} kvällar mot kollegornas vanligaste ${tEv} (alla ligger på ${rEv.lo}–${rEv.hi}).`});}
  if(s.monDay>tMon){const d=s.monDay-tMon;
    heavier.push({w:5,t:d===1?'1 extra måndagsmorgon':`${d} extra måndagsmorgnar`,s:d===1?'1 extra måndagsmorgon':`${d} extra mån-morgnar`,
      d:`Du börjar tidigt ${s.monDay} måndagar mot kollegornas vanligaste ${tMon}.`});}
  if(s.maxRun>tRun){
    heavier.push({w:7,t:`Upp till ${s.maxRun} dagar i rad`,s:`${s.maxRun} dagar i rad`,
      d:`De flesta kollegor jobbar högst ${tRun} dagar i rad.`});}
  const pkH=Math.round(s.maxWeek/60),pkAvg=Math.round(rPk.avg);
  if(rPk.hi-rPk.lo>=2&&pkH>=pkAvg+2){
    const loWhy=st.lo!=null&&m.loLen===3&&(st.lo>>1)===0?' (beror på att din långledighet ligger fre–sön)':'';
    heavier.push({w:4,t:`En tyngre vecka (${pkH} h)`,s:`en vecka på ${pkH} h`,
      d:`Snittet är ${fmtH(S.settings.fullTime*st.pct/100)} h/v för alla, men din tyngsta enskilda vecka blir ${pkH} h${loWhy}.`});}
  const wkMine=Math.round(wkH(s)),wkAvg=Math.round(rWk.avg);
  if(s.wkRestN&&wkAvg-wkMine>=3){
    heavier.push({w:3,t:`Ca ${wkAvg-wkMine} h kortare ledig helg`,s:`-${wkAvg-wkMine} h helgvila`,
      d:`Dina lediga helger ger i snitt ${wkMine} h sammanhängande vila mot snittet ${wkAvg} h.`});}
  // Vad som är lättare än andra kollegor (och väger upp)
  if(rQk.hi>0&&s.quick<rQk.hi&&s.quick<=tQk){const nW=peers.filter(y=>y.quick>s.quick).length;
    lighter.push({w:9,t:s.quick===0?'Slipper korta vilor helt':`Bara ${s.quick} kort vila`,s:s.quick===0?'0 korta vilor':`bara ${s.quick} kort vila`,
      d:s.quick===0?`0 gånger under ${QUICK_REST} timmar (${nW} kollegor har det).`:`Färre än kollegor som har ${rQk.hi}.`});}
  if(rAw.hi>0&&s.away<rAw.hi&&s.away<=tAw){const nW=peers.filter(y=>y.away>s.away).length;
    lighter.push({w:7,t:s.away===0?'Bara pass i din egen grupp':`Bara ${s.away} i annan grupp`,s:s.away===0?'bara egen grupp':`bara ${s.away} i annan grupp`,
      d:s.away===0?`Alla dina ${s.n} pass ligger i ${gName} (${nW} kollegor hjälper till i annan grupp).`:`Färre utlåningar än kollegor med ${rAw.hi}.`});}
  if(s.canEve&&rFri.hi>rFri.lo&&s.friEve===rFri.lo){const nM=ep.filter(y=>y.friEve>s.friEve).length;
    lighter.push({w:8,t:s.friEve===0?'Inga fredagskvällar alls':`Bara ${s.friEve} fredagskväll`,s:s.friEve===0?'0 fre-kvällar':`bara ${s.friEve} fre-kväll`,
      d:`${nM} kollegor har ${rFri.hi} fredagskvällar på ${m.WK} veckor.`});}
  if(rSing.hi>rSing.lo&&s.singles===rSing.lo){const nM=peers.filter(y=>y.singles>s.singles).length;
    lighter.push({w:7,t:`Färre strödagar (${s.singles} st)`,s:`bara ${s.singles} strödagar`,
      d:`${nM} kollegor har ${rSing.hi} ensamma lediga dagar.`});}
  if(s.canEve&&s.ev<tEv){const d=tEv-s.ev;
    lighter.push({w:8,t:d===1?`1 färre kvällspass (${s.ev} st)`:`${d} färre kvällspass (${s.ev} st)`,s:`${d} färre kväll${d===1?'':'ar'}`,
      d:`De flesta kollegor har ${tEv} kvällar.`});}
  if(rPk.hi-rPk.lo>=2&&pkAvg-pkH>=2){
    lighter.push({w:6,t:`Ingen tung toppvecka (högst ${pkH} h)`,s:`max ${pkH} h/vecka`,
      d:`Ingen enskild vecka över ${pkH} h — många kollegor har en vecka på ${rPk.hi} h.`});}
  if(s.wkRestN&&wkMine-wkAvg>=3){
    lighter.push({w:6,t:`Ca ${wkMine-wkAvg} h längre ledig helg`,s:`+${wkMine-wkAvg} h helgvila`,
      d:`Dina lediga helger ger i snitt ${wkMine} h sammanhängande vila mot snittet ${wkAvg} h.`});}
  if(rMon.hi>rMon.lo&&s.monDay===rMon.lo){const nM=peers.filter(y=>y.monDay>s.monDay).length;
    lighter.push({w:4,t:s.monDay===0?'Inga måndagsmorgnar':`Bara ${s.monDay} måndagsmorgon`,s:`bara ${s.monDay} mån-morgon`,
      d:`${nM} kollegor har ${rMon.hi} måndagsmorgnar.`});}
  heavier.sort((u,v)=>v.w-u.w);lighter.sort((u,v)=>v.w-u.w);
  // Vad som är exakt lika för alla kollegor i jämförelsegruppen
  if(s.hoursOk)same.push(`${fmtDur(s.mins)} h (${fmtH(S.settings.fullTime*st.pct/100)} h/v)`);
  if(peers.every(y=>y.n===s.n))same.push(`${s.n} pass`);
  if(rWe.lo===rWe.hi&&(!s.canEve||rWeE.lo===rWeE.hi))same.push(`${s.we} helgpass${s.canEve?` (${s.weEve} kvällar)`:''}`);
  if(rLo.lo===rLo.hi)same.push(`${s.maxOff} dagar långledighet`);
  if(rRun.lo===rRun.hi)same.push(`högst ${s.maxRun} dagar i rad`);
  const lc=x=>x[0].toLowerCase()+x.slice(1);
  // Tydlig rubrik och kort förklaring av vad betyget innebär i praktiken
  let headline='Ligger mitt bland kollegorna',sub='Små skillnader i enskilda pass tar ut varandra — i praktiken har du ett helt genomsnittligt schema.';
  if(peers.length<=1){headline='Ensam med den här tjänstgöringsgraden';sub=`Inga andra i ${m.U[s.unit].name} har ${st.pct} % att jämföra direkt med.`;}
  else if(f&&f.cls==='hi'){
    const hTxt=heavier.slice(0,2).map(x=>lc(x.t)).join(' och ');
    const lTxt=lighter.slice(0,2).map(x=>lc(x.t)).join(' och ');
    headline=hTxt?`I praktiken: ${hTxt}`:'Något tyngre än snittet på några smådetaljer';
    sub=(lTxt?`Väger upp: ${lTxt}. `:'')+(same.length?'Arbetstid, antal pass och helger är exakt lika.':'');
  }else if(f&&f.cls==='lo'){
    const lTxt=lighter.slice(0,2).map(x=>lc(x.t)).join(' och ');
    const hTxt=heavier.slice(0,1).map(x=>lc(x.t)).join('');
    headline=lTxt?`I praktiken: ${lTxt}`:'Lite mjukare schema än snittet den här perioden';
    sub=(hTxt?`Enda som är lite tyngre: ${hTxt}. `:'')+'Samma arbetstid och antal pass som kollegorna, men lite mjukare vilor eller veckor.';
  }else if(heavier.length&&lighter.length){
    sub=`${heavier[0].t} vägs upp av ${lc(lighter[0].t)}.`;
  }
  // Kort enradstext till kollegatabellen
  let shortNote='Mitt bland kollegorna — små skillnader tar ut varandra';
  if(f&&f.cls==='hi'){
    const hs=heavier.slice(0,2).map(x=>x.s).join(' och '),ls=lighter.slice(0,2).map(x=>x.s).join(' och ');
    shortNote=hs?(ls?`${hs[0].toUpperCase()+hs.slice(1)} · vägs upp av ${ls}`:hs[0].toUpperCase()+hs.slice(1)):f.note;
  }else if(f&&f.cls==='lo'){
    const ls=lighter.slice(0,2).map(x=>x.s).join(' och '),hs=heavier.slice(0,1).map(x=>x.s).join('');
    shortNote=ls?(hs?`${ls[0].toUpperCase()+ls.slice(1)} · men ${hs}`:ls[0].toUpperCase()+ls.slice(1)):f.note;
  }else if(heavier.length&&lighter.length){
    shortNote=`${heavier[0].s[0].toUpperCase()+heavier[0].s.slice(1)} vägs upp av ${lighter[0].s}`;
  }
  return {heavier:heavier.slice(0,4),lighter:lighter.slice(0,4),same,headline,sub,shortNote,peers,ep,rWe,rWeE,rEv,rFri,rLo,rSing,rRun,rQk,rAw};
}
function practiceHtml(p,opts){
  const a=A,s=a.persons[p],f=s.fair,pr=personPractice(p);
  const cls=f?f.cls:'eq';
  const showHi=pr.heavier.length>0,showLo=pr.lighter.length>0;
  const colsHtml=(showHi||showLo)?`<div class="prac-cols${showHi&&showLo?'':' one'}">`+
    (showHi?`<div class="prac-col hi"><h4>↑ Lite tyngre än kollegorna</h4><ul class="prac-list">${pr.heavier.map(x=>`<li class="prac-item"><b>${esc(x.t)}</b><span>${esc(x.d)}</span></li>`).join('')}</ul></div>`:'')+
    (showLo?`<div class="prac-col lo"><h4>↓ Lättare än kollegorna${showHi?' — väger upp':''}</h4><ul class="prac-list">${pr.lighter.map(x=>`<li class="prac-item"><b>${esc(x.t)}</b><span>${esc(x.d)}</span></li>`).join('')}</ul></div>`:'')+
    `</div>`:'';
  const sameHtml=pr.same.length?`<div class="prac-same"><b>✓ Exakt lika som kollegorna:</b> ${esc(pr.same.join(' · '))}</div>`:'';
  return `<div class="prac">
    <div class="prac-head ${cls}">
      <div class="prac-top"><span class="prac-title">${esc(pr.headline)}</span>${opts&&opts.bar?balanceBar(f):''}</div>
      <div class="prac-sub">${esc(pr.sub)}</div>
    </div>
    ${colsHtml}${sameHtml}
  </div>`;
}
function fairTableRows(pool){
  const m=M,q=fairQuery.trim().toLowerCase();
  const cols={
    name:{fn:x=>m.staff[x.p].name,str:true},
    burden:{fn:x=>x.fair?x.fair.burden:0},
    ev:{fn:x=>x.ev},
    we:{fn:x=>x.we},
    singles:{fn:x=>x.singles},
    quick:{fn:x=>x.quick},
    maxRun:{fn:x=>x.maxRun},
    away:{fn:x=>x.away}};
  const curCol=cols[fairSort]||cols.burden;
  const filtered=q?pool.filter(x=>{const st=m.staff[x.p],g=m.G[m.home[x.p]];
    return st.name.toLowerCase().includes(q)||g.name.toLowerCase().includes(q)||m.U[g.unit].name.toLowerCase().includes(q);}):pool;
  const sorted=[...filtered].sort((x,y)=>{const av=curCol.fn(x),bv=curCol.fn(y);
    return (curCol.str?String(av).localeCompare(String(bv),'sv'):av-bv)*fairSortDir||m.staff[x.p].name.localeCompare(m.staff[y.p].name,'sv');});
  if(!sorted.length)return `<tr><td colspan="9" style="text-align:center;padding:18px;color:var(--muted)">Ingen personal matchar ”${esc(fairQuery.trim())}”.</td></tr>`;
  return sorted.map(x=>{const p=x.p,st=m.staff[p],f=x.fair,sel=p===fairMe,pr=personPractice(p);
    return `<tr${sel?' class="fme-row"':''}><td><button class="who" data-p="${p}"><span class="av">${esc(initials(st.name))}</span><span class="nmw"><b>${esc(st.name)}</b><small>${esc(m.G[m.home[p]].name)} · ${st.pct} %</small></span></button></td>`+
      `<td>${balanceBar(f)}<div class="bnote">${esc(pr.shortNote)}</div></td>`+
      `<td>${x.canEve?x.ev:'–'}</td><td>${x.we}${x.canEve?` (${x.weEve} kv)`:''}</td><td>${x.singles}</td><td>${x.quick}</td><td>${x.maxRun} d</td><td>${x.away}</td>`+
      `<td><button class="fme-btn" data-fme="${p}">${sel?'Vald':'Jämför'}</button></td></tr>`;
  }).join('');
}
function fairnessView(){
  const m=M,a=A,fs=a.fairSummary,cohorts=fs.cohorts||[];
  if(fairCohort!=='all'&&!cohorts.some(c=>c.key===fairCohort))fairCohort='all';
  const curC=fairCohort==='all'?null:cohorts.find(c=>c.key===fairCohort);
  const pool=curC?curC.idxs.map(p=>a.persons[p]):a.persons.filter(x=>x.n);
  if(!pool.length)return '<div class="card"><p class="muted">Inga pass i schemat ännu.</p></div>';
  if(fairMe>=m.P||(fairMe>=0&&!a.persons[fairMe].n))fairMe=-1;
  const mixed=new Set(pool.map(x=>x.pct)).size>1;
  const statsByRow=new Map();
  a.fair.forEach(r=>statsByRow.set(r.n,fairStatsFor(pool,r,mixed)));
  const rByN=n=>a.fair.find(r=>r.n===n);
  const stByN=n=>statsByRow.get(n);
  // Gröna garantier: saker som är exakt lika för alla i vald grupp.
  const eqChips=[];
  if(pool.every(x=>x.hoursOk)){
    const hTxt=mixed?'för allas tjänst':`${fmtH(S.settings.fullTime*pool[0].pct/100)} h/v`;
    eqChips.push(`✓ Exakt rätt arbetstid (${hTxt})`);}
  const sPass=stByN('1'),sWe=stByN('3'),sWeEv=stByN('4'),sLo=stByN('9'),sRun=stByN('8'),sFriO=stByN('6'),sSing=stByN('10');
  if(sPass&&sPass.lo===sPass.hi)eqChips.push(`✓ Alla har ${sPass.lo} pass`);
  if(sWe&&sWe.lo===sWe.hi&&sWeEv&&sWeEv.lo===sWeEv.hi)eqChips.push(`✓ Alla har ${sWe.lo} helgpass (${sWeEv.lo} kvällar)`);
  else if(sWe&&sWe.lo===sWe.hi)eqChips.push(`✓ Alla har ${sWe.lo} helgpass`);
  if(sLo&&sLo.lo===sLo.hi)eqChips.push(`✓ Alla får ${sLo.lo} dagar ledigt i rad`);
  if(sRun&&sRun.lo===sRun.hi)eqChips.push(`✓ Ingen jobbar mer än ${sRun.lo} dagar i rad`);
  if(sFriO&&sFriO.hi===0)eqChips.push('✓ 0 fredagskvällar före ledig helg');
  if(sSing&&sSing.lo===sSing.hi)eqChips.push(`✓ Alla har ${sSing.lo} strödagar`);
  const cohortNav=cohorts.length>1?`<nav class="subnav" aria-label="Jämförelsegrupp"><button data-fcohort="all"${fairCohort==='all'?' aria-current="true"':''}>Alla (${a.persons.filter(x=>x.n).length})</button>${cohorts.map(c=>`<button data-fcohort="${esc(c.key)}"${fairCohort===c.key?' aria-current="true"':''}>${esc(c.label)} (${c.idxs.length})</button>`).join('')}</nav>`:'';
  // Personlig jämförelse ("Jämför dig själv med dina kollegor")
  const optGroups=m.G.map((G,g)=>{
    const ps=staffIdx(g).filter(p=>a.persons[p].n);if(!ps.length)return '';
    return `<optgroup label="${esc(m.U[G.unit].name)} · ${esc(G.name)}">${ps.map(p=>`<option value="${p}"${p===fairMe?' selected':''}>${esc(m.staff[p].name)} (${m.staff[p].pct} %)</option>`).join('')}</optgroup>`;
  }).join('');
  let meBody=`<p class="fme-hint">Välj ditt namn ovan — eller klicka på <b>Jämför</b> vid din rad längst ner — så ser du direkt dina helger, kvällar och ledigheter sida vid sida med kollegor som har samma tjänstgöringsgrad.</p>`;
  if(fairMe>=0){
    const s=a.persons[fairMe],st=m.staff[fairMe],f=s.fair;
    const peers=(f&&f.peerIdxs?f.peerIdxs:pool.map(x=>x.p)).map(p=>a.persons[p]);
    const ePeers=peers.filter(x=>x.canEve);
    const rng=(list,fn)=>{const vs=list.map(fn);return {lo:Math.min(...vs),hi:Math.max(...vs),avg:vs.reduce((a,b)=>a+b,0)/vs.length};};
    const cmp=(v,r,goodLow)=>{
      if(r.lo===r.hi)return {cls:'ok',txt:'✓ Exakt lika för alla'};
      const span=`Kollegor: ${r.lo}–${r.hi}`;
      if(r.hi-r.lo===1){
        const best=goodLow?v===r.lo:v===r.hi;
        return best?{cls:'ok',txt:`✓ Bland de ${goodLow?'lägsta':'högsta'} (${span})`}:{cls:'',txt:`Inom minsta möjliga skillnad (${span})`};
      }
      if(goodLow){if(v===r.lo)return {cls:'ok',txt:`✓ Bland de lägsta (${span})`};if(v===r.hi&&v-r.avg>=.4)return {cls:'warn',txt:`Övre delen (${span})`};}
      else{if(v===r.hi)return {cls:'ok',txt:`✓ Bland de högsta (${span})`};if(v===r.lo&&r.avg-v>=.4)return {cls:'warn',txt:`Nedre delen (${span})`};}
      return {cls:'',txt:`Precis i mitten (${span})`};
    };
    const rWe=rng(peers,x=>x.we),rWeE=rng(ePeers.length?ePeers:peers,x=>x.weEve);
    const rEv=rng(ePeers.length?ePeers:peers,x=>x.ev),rFri=rng(ePeers.length?ePeers:peers,x=>x.friEve);
    const rLo=rng(peers,x=>x.maxOff),rSing=rng(peers,x=>x.singles),rRun=rng(peers,x=>x.maxRun);
    const rQk=rng(peers,x=>x.quick),rAw=rng(peers,x=>x.away);
    const tWe=rWe.lo===rWe.hi&&(!s.canEve||rWeE.lo===rWeE.hi)?{cls:'ok',txt:'✓ Exakt lika för alla'}:cmp(s.we,rWe,true);
    const tEv=s.canEve?cmp(s.ev,rEv,true):{cls:'',txt:'Du jobbar bara dagtid'};
    const tFri=s.canEve?cmp(s.friEve,rFri,true):{cls:'',txt:'Inga kvällspass'};
    const tRest=rLo.lo===rLo.hi&&rSing.lo===rSing.hi?{cls:'ok',txt:'✓ Exakt lika för alla'}:cmp(s.singles,rSing,true);
    const tRun=cmp(s.maxRun,rRun,true);
    const tQkAw=s.quick===0&&s.away===0?{cls:'ok',txt:'✓ Slapp både kort vila och annan grupp'}:s.quick===rQk.hi&&rQk.hi>0?{cls:'warn',txt:`Kort vila: ${rQk.lo}–${rQk.hi} · annan grupp: ${rAw.lo}–${rAw.hi}`}:{cls:'',txt:`Kollegor: ${rQk.lo}–${rQk.hi} kort vila, ${rAw.lo}–${rAw.hi} annan grupp`};
    const tiles=[
      ['Helger',`${s.we} helgpass${s.canEve?` (${s.weEve} kvällar)`:''}`,tWe],
      ['Kvällspass',s.canEve?`${s.ev} kvällar`:'Inga kvällar',tEv],
      ['Fredagskvällar',s.canEve?(s.friEve===0?'Inga':`${s.friEve} ${s.friEve===1?'kväll':'kvällar'}`):'Inga',tFri],
      ['Ledighet i rad & strödagar',`${s.maxOff} d i rad · ${s.singles} strödagar`,tRest],
      ['Arbetsdagar i rad',`Högst ${s.maxRun} dagar`,tRun],
      ['Kort vila & annan grupp',`${s.quick===0?'0 korta vilor':s.quick===1?'1 kort vila':s.quick+' korta vilor'} · ${s.away===0?'bara egen grupp':s.away+' i annan grupp'}`,tQkAw]];
    const peerDesc=`Jämfört med ${Math.max(0,peers.length-1)} kollegor i ${m.U[s.unit].name} (${st.pct} %)`;
    meBody=`<div class="fme-banner">
        <div class="fme-who"><span class="av">${esc(initials(st.name))}</span><div><b>${esc(st.name)} · ${esc(m.G[m.home[fairMe]].name)}</b><small>${esc(peerDesc)}</small></div></div>
        <div>${balanceBar(f)}</div>
      </div>
      ${practiceHtml(fairMe)}
      <div class="fme-grid">${tiles.map(([lab,val,st2])=>`<div class="fme-tile${st2.cls?' '+st2.cls:''}"><span>${esc(lab)}</span><b>${esc(val)}</b><small>${esc(st2.txt)}</small></div>`).join('')}</div>`;
  }
  // Vardagsvy: de viktigaste punkterna för personal på golvet (utan fackspråk).
  const simpleSpec=[
    ['9','Långledighet (lediga dagar i rad)'],
    ['10','Enstaka lediga dagar (strödagar)'],
    ['14',`Korta vilor (under ${QUICK_REST} timmar mellan pass)`],
    ['8','Arbetsdagar i rad'],
    ['2','Kvällspass'],
    ['5','Fredagskvällar'],
    ['18','Pass i annan grupp']];
  if(sWe&&sWe.lo!==sWe.hi)simpleSpec.unshift(['3','Helgpass']);
  const simpleHtml=simpleSpec.map(([num,title])=>{
    const r=rByN(num),st=stByN(num);if(!r||!st||!st.n)return '';
    const bCls=st.opt==='equal'||st.opt==='min'?'ok':st.opt==='tight'?'mid':'warn';
    const bTxt=st.opt==='equal'?'✓ Lika för alla':st.opt==='min'?'✓ Så jämnt det går':st.optLabel;
    return `<div class="fsrow"><div class="fshead"><b>${esc(title)}</b><span class="fbadge ${bCls}" title="${esc(st.optNote)}">${esc(bTxt)}</span></div><div class="fssum">${esc(fairPlainText(r,st))}</div><div class="fbuckets">${fairBucketsHtml(r,st,m,true)}</div></div>`;
  }).join('');
  // Fullständig fördelning (alla 18 mått) för chef och fack, ihopfälld som standard.
  const cats=[['rest','Återhämtning och sammanhängande ledighet'],['load','Arbetsbelastning'],['unsoc','Obekväm tid och utlåning']];
  const distHtml=cats.map(([cid,ctitle])=>{
    const rows=a.fair.filter(r=>r.cat===cid).map(r=>{
      const st=statsByRow.get(r.n),avgS=String(Math.round(st.avg*10)/10).replace('.',',');
      const bCls=st.opt==='equal'||st.opt==='min'?'ok':st.opt==='tight'?'mid':'warn';
      const bTxt=st.opt==='equal'?'✓ Lika för alla':st.opt==='min'?'✓ Så jämnt det går':st.optLabel;
      const subTxt=st.opt==='min'?`${st.sum}/${st.n} → snitt ${avgS}`:r.n==='12'?`toppvecka i snitt ${avgS} h`:`snitt ${avgS}${r.unit?' '+r.unit:''}`;
      return `<div class="frow-d"><div class="flab"><b>${esc(r.paper)}</b><span>${esc(r.how)}</span></div><div class="fbuckets">${fairBucketsHtml(r,st,m,false)}</div><div class="fopt"><span class="fbadge ${bCls}" title="${esc(st.optNote)}">${esc(bTxt)}</span><small>${subTxt}</small></div></div>`;
    }).join('');
    return `<div class="fcat">${ctitle}</div><div class="fdist">${rows}</div>`;
  }).join('');
  // Sorterbar kollegatabell med enkla, lättlästa kolumner.
  const cols=[
    ['name','Personal'],['burden','Helhetsbild'],['ev','Kvällar'],['we','Helg'],
    ['singles','Strödagar'],['quick','Kort vila'],['maxRun','Max i rad'],['away','Annan grupp']];
  const thHtml=cols.map(([k,lab])=>{const on=k===fairSort;
    return `<th><button data-fsort="${k}"${on?` aria-sort="${fairSortDir>0?'ascending':'descending'}"`:''}>${esc(lab)}${on?(fairSortDir>0?' ↑':' ↓'):''}</button></th>`;}).join('')+'<th></th>';
  const scopeTitle=curC?`${curC.label} (${pool.length} pers.)`:`alla ${pool.length}`;
  return `<div class="stack">
    <section class="fhero">
      <div class="fhero-top">
        <div class="fscore${fs.score<82?' warn':''}"><b>${fs.score}</b><span>av 100</span></div>
        <div class="fhero-txt">
          <h2>${esc(fs.label)} fördelat mellan ${esc(scopeTitle)}</h2>
          <p>Här ser du svart på vitt hur helger, kvällar och ledighet fördelas mellan kollegor. När pass inte går jämnt ut ser schemat till att ingen får det tyngre på flera saker samtidigt.</p>
        </div>
      </div>
      ${eqChips.length?`<div class="feq-wrap"><span class="feq-lab">Exakt lika för alla</span><div class="feq-strip">${eqChips.map(c=>`<span class="feq-chip">${esc(c)}</span>`).join('')}</div></div>`:''}
      ${cohortNav}
    </section>
    <section class="fme" id="fairMeCard">
      <div class="fme-top">
        <h3>Jämför dig själv med dina kollegor</h3>
        <div class="fme-ctrl">
          <select id="fairMe" class="fme-sel" aria-label="Välj ditt namn"><option value="-1">Välj ditt namn…</option>${optGroups}</select>
          ${fairMe>=0?`<button class="btn primary" data-p="${fairMe}" id="fairMeOpen">Öppna schema →</button><button class="btn" data-fmeclear="1">Rensa</button>`:''}
        </div>
      </div>
      ${meBody}
    </section>
    <section class="fcard">
      <div class="fcard-h"><div><h3>Det viktigaste i schemat — punkt för punkt</h3><p>Gröna märken visar att skillnaden inte kan bli mindre. Klicka på en prick för att öppna personens schema.</p></div></div>
      <div class="fsimple">${simpleHtml}</div>
      <details class="fdetails"${fairDetailsOpen?' open':''} id="fairDetails">
        <summary>Visa alla ${a.fair.length} detaljerade siffror (för chef &amp; fack)</summary>
        <div class="fdetails-body">${distHtml}</div>
      </details>
    </section>
    <section class="fcard">
      <div class="fcard-h">
        <div><h3>Alla kollegor — så väger helheten ut</h3><p>Stapeln visar helheten när kvällar, helger, ledighet och vila vägs ihop. Klicka på ett namn för att öppna schemat.</p></div>
        <input id="fairSearch" class="fsearch" type="search" placeholder="Sök namn eller grupp…" value="${esc(fairQuery)}" aria-label="Sök personal">
      </div>
      <div class="ftbl-wrap"><table class="ftbl"><thead><tr>${thHtml}</tr></thead><tbody id="fairTbody">${fairTableRows(pool)}</tbody></table></div>
    </section>
  </div>`;
}

/* ---------- popover för en dag ---------- */
function placePop(el){const pop=$('#pop');pop.hidden=false;
  const r=el.getBoundingClientRect(),pw=pop.offsetWidth,ph=pop.offsetHeight;
  const left=Math.min(window.innerWidth-pw-8,Math.max(8,r.left));
  let top=r.bottom+6;if(top+ph>window.innerHeight-8)top=Math.max(8,r.top-ph-6);
  pop.style.left=left+'px';pop.style.top=top+'px';}
function closePop(){$('#pop').hidden=true;popCtx=null;}
function openDayPop(p,d,el){
  const m=M,x=m.staff[p],dy=m.days[d],cur=m.row[p][d],i=p*m.N+d,TP=m.sh.TP;
  popCtx={p,d};
  const curG=cur>=0?m.grp[i]:-1;
  // nuvarande tid, annars arbetsdagens start och ett pass på ungefär åtta och en halv timme
  const st0=cur>=0?m.sh.st[cur]:TP[0],en0=cur>=0?m.sh.en[cur]:TP.reduce((b,t)=>Math.abs(t-st0-510)<Math.abs(b-st0-510)?t:b,TP[TP.length-1]);
  const times=[...new Set([...TP,st0,en0])].sort((a,b)=>a-b),opts=(sel,list)=>list.map(t=>`<option value="${t}"${t===sel?' selected':''}>${fmtHM(t)}</option>`).join('');
  let h=`<div class="ph"><b>${esc(x.name)}</b><span>${dLong(dy)}${dy.we&&!m.wkWork[p*m.WK+dy.w]?' · ledig helg':''}</span></div><div class="sep"></div>`;
  h+=`<div class="vrow"><span class="vl">${cur>=0?'Tid':'Lägg ett pass'}</span><div class="ptime"><select id="popSt" aria-label="Börjar">${opts(st0,times.slice(0,-1))}</select>–<select id="popEn" aria-label="Slutar">${opts(en0,times.slice(1))}</select><button class="btn primary" data-act="set">${cur>=0?'Ändra':'Lägg pass'}</button></div></div>`;
  if(cur>=0){
    const own=m.U[m.unit[p]].groups,other=m.G.map((G,g)=>g).filter(g=>m.G[g].unit!==m.unit[p]);
    h+=`<div class="vrow"><span class="vl">${ICON_HOME}Grupp</span><div class="vbs">${own.map(g=>`<button class="vbtn${curG===g?' on':''}" data-act="bg" data-g="${g}">${esc(m.G[g].name)}${g===m.home[p]?' (hem)':''}</button>`).join('')}</div></div>`;
    if(other.length)h+=`<div class="vrow"><span class="vl muted small">Låna ut till en annan avdelning</span><div class="vbs">${other.map(g=>`<button class="vbtn${curG===g?' on':''}" data-act="bg" data-g="${g}">${esc(gFull(g))}</button>`).join('')}</div></div>`;}
  h+=`<div class="sep"></div><button class="item${cur<0?' cur':''}" data-act="off"><i class="dot" style="background:var(--surface-3)"></i>Ledig${cur<0?'<span class="r">✓</span>':''}</button>`;
  if(m.lock[i]!==-2)h+=`<div class="sep"></div><button class="item" data-act="unlock" style="color:var(--accent)">Låt systemet välja igen</button>`;
  $('#pop').innerHTML=h;placePop(el);
}
function ensure(id){S.locks[id]=S.locks[id]||{};S.schedule=S.schedule||{};S.schedule[id]=S.schedule[id]||{};}
function popAction(btn){
  const act=btn.dataset.act,ctx=popCtx;if(!ctx)return;
  const a=act==='set'?+$('#popSt').value:0,b=act==='set'?+$('#popEn').value:0;
  if(act==='set'&&(b<=a||b-a>MAX_SHIFT)){toast(b<=a?'Passet måste sluta efter att det börjar.':'Ett pass kan vara högst 12 timmar.');return;}
  closePop();
  const {p,d}=ctx,x=M.staff[p],key=String(d),keys=[p*M.N+d],g0=M.grp[p*M.N+d],curG=g0>=0?g0:M.home[p];
  const affected=new Set([M.unit[p]]);
  if(g0>=0)affected.add(M.G[g0].unit);
  if(act==='bg')affected.add(M.G[+btn.dataset.g].unit);
  change(()=>{ensure(x.id);const L=S.locks[x.id],R=S.schedule[x.id];
    if(act==='set'){const c=codeOf(a,b)+'@'+M.G[curG].id;L[key]=c;R[key]=c;}
    else if(act==='bg'){const cur=M.row[p][d];if(cur<0)return null;const c=M.sh.V[cur].code+'@'+M.G[+btn.dataset.g].id;L[key]=c;R[key]=c;}
    else if(act==='off'){L[key]='-';delete R[key];}
    else if(act==='unlock'){delete L[key];return null;}
    return keys;},
    act==='unlock'?'Systemet väljer igen':act==='bg'?`${x.name} är i ${gFull(+btn.dataset.g)} den dagen`:'Ändringen är sparad',
    [...affected]);
}

/* ---------- personpanel ---------- */
function showSheet(html){$('#sheet').innerHTML=html;$('#sheet').hidden=false;$('#scrim').hidden=false;}
function closeSheet(){sheet=null;$('#sheet').hidden=true;$('#scrim').hidden=true;markRow(-1);markDay(-1);}
// Personen som visas markeras i schemat bakom och, när man byter person, centreras raden i höjdled.
function markRow(p,center){document.querySelectorAll('#schemaView .who.cur').forEach(b=>b.classList.remove('cur'));if(p<0)return;
  const b=document.querySelector(`#schemaView .who[data-p="${p}"]`);if(!b)return;b.classList.add('cur');if(center)b.scrollIntoView({block:'center',behavior:'smooth'});}
// Dagen som visas markeras i schemat bakom. Pilarna går till dagen före eller efter, och veckan bakom följer med.
function markDay(d){document.querySelectorAll('#schemaView .dayh.cur').forEach(b=>b.classList.remove('cur'));if(d<0)return;
  const b=document.querySelector(`#schemaView .dayh[data-day="${d}"]`);if(!b)return;b.classList.add('cur');b.scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'});}
function stepDay(step){if(!sheet||sheet.kind!=='day')return;const nd=sheet.d+step;if(nd<0||nd>=M.N)return;
  if(mode==='vecka'&&M.days[nd].w!==week){week=M.days[nd].w;renderSchema();}openDay(nd,sheet.g);}
function groupOptions(cur){return S.settings.units.map(u=>`<optgroup label="${esc(u.name)}">${u.groups.map(g=>`<option value="${g.id}"${g.id===cur?' selected':''}>${esc(u.name)} ${esc(g.name)}</option>`).join('')}</optgroup>`).join('');}
function openPerson(p,keep){
  const m=M,x=m.staff[p],s=A.persons[p];sheet={kind:'person',id:x.id};
  // samma avvikelse flera gånger visas som en rad med alla datum
  const grouped=new Map();
  s.issues.forEach(i=>{const g=grouped.get(i.text)||{sev:i.sev,text:i.text,d:i.d,w:i.w,days:[]};if(i.d>=0&&i.w===undefined)g.days.push(dShort(m.days[i.d]));grouped.set(i.text,g);});
  const issues=[...grouped.values()].sort((a,b)=>(a.sev==='hard'?0:1)-(b.sev==='hard'?0:1)||a.d-b.d).map(g=>({sev:g.sev,text:g.text,when:g.days.join(', ')}));
  if(!m.av[p].length)issues.unshift({sev:'hard',text:'Inga pass passar personens begränsningar. Ändra tiderna nedan.',when:''});
  let cal='<div class="cal"><span></span>'+LETTERS.map(l=>`<span class="hd">${l}</span>`).join('');
  for(let w=0;w<m.WK;w++){cal+=`<span class="wn">V${w+1}</span>`;
    for(let d=w*7;d<w*7+7;d++){const i=p*m.N+d,v=m.row[p][d],dy=m.days[d];
      let cls='cc'+(v>=0?' sh'+kcls(v):dy.we?' we':'');if(A.flags[i]===2)cls+=' flag';
      const sv=v>=0?m.sh.V[v]:null,aw=v>=0?awayLabel(p,d):'';
      cal+=`<button class="${cls}" data-p="${p}" data-d="${d}" aria-label="${dLong(dy)}${sv?', '+range(v):', ledig'}${aw?', i '+esc(aw):''}">${sv?`<span class="t">${fmtShort(sv.st)}–</span><span class="t">${fmtShort(sv.en)}</span>`:''}${aw?`<span class="t aw">${esc(aw)}</span>`:''}${sv?tl(v):''}</button>`;}}
  cal+='</div>';
  const rec=[
    ['Pass i hemgruppen',s.n?`${s.n-s.away} av ${s.n}`:'–'],
    ['Ledighet i block om minst två dagar',pct(s.blockPct)],
    ['Längsta arbetsperiod',`${s.maxRun} dagar`],
    ['Långledighet',x.lo!=null&&m.N>=28?`${loPat(m.loLen)[x.lo>>1].name} vecka ${Array.from({length:m.NB},(_,b)=>b*4+(1-wgIndex(x))+2*(x.lo%2)+1).join(' och ')}`:'–'],
    ['Längsta ledighet',`${s.maxOff} dagar i rad`],
    ['Pass först eller sist på dagen',s.n?`${s.edgeN} av ${s.n}`:'–'],
    ['Ensamma lediga dagar',`${s.singles}`],
    [`Vila under ${QUICK_REST} timmar mellan två pass`,`${s.quick} ${s.quick===1?'gång':'gånger'}`],
    ['Flest kvällar i rad',`${s.eveRun}`],
    ['Timmar efter 19',`${fmtDur(s.late)} h`],
    [`Veckor med fler än ${m.maxWD} arbetsdagar`,`${s.sixWeeks}`],
    ['Kortaste vila mellan två pass',s.minGap<1e9?`${h1(s.minGap)} h`:'–'],
    ['Kortaste veckovila',s.minWeek<1e9?`${Math.floor(s.minWeek/60)} h`:'–'],
    ['Kortaste lediga helg, vila i timmar',s.wkRestMin<1e9?`${Math.floor(s.wkRestMin/60)} h`:'–'],
    ['Vila runt ledigheten utöver de lediga dygnen, snitt',s.edges?`${h1(s.edgeRest/(s.edges/2))} h`:'–']];
  const dev=s.mins-s.target,scroll=keep?$('#sheet').scrollTop:0;
  const same=S.staff.filter(y=>y.group===x.group),teams=[0,1].map(k=>same.filter(y=>wgIndex(y)===k).length),wk=wgIndex(x);
  const opt=(v,lab,cur)=>`<option value="${v}"${String(cur)===String(v)?' selected':''}>${lab}</option>`;
  const hg=m.home[p];
  const peers=s.fair?s.fair.peerIdxs.map(q=>A.persons[q]):A.persons.filter(y=>y.n);
  const peerTitle=s.fair?s.fair.peerTitle:'Jämfört med andra';
  const pracCard=s.n?practiceHtml(p,{bar:true}):'';
  const allRowsHtml=`<ul class="list">${A.fair.map(r=>{
    if(r.eve&&!s.canEve)return `<li><span>${esc(r.paper)}</span><span class="val muted">– · arbetar inte kväll</span></li>`;
    const st2=fairStatsFor(peers,r),v=r.f(s),a=String(Math.round(st2.avg*10)/10).replace('.',',');
    const optTag=st2.opt==='equal'?'lika för alla':st2.opt==='min'?`så jämnt det går (${st2.lo}–${st2.hi})`:`snitt ${a}, alla ${st2.lo}–${st2.hi}`;
    return `<li><span>${esc(r.paper)}</span><span class="val">${v}${r.unit||''}<span class="muted"> · ${optTag}</span></span></li>`;}).join('')}</ul>`;
  const fairHtml=s.n?`<div class="sec"><h3>${esc(peerTitle)}</h3>${pracCard}<details class="fdetails"><summary>Visa alla ${A.fair.length} siffror mot kollegor</summary><div class="fdetails-body">${allRowsHtml}</div></details></div>`:'';
  // Överst: personens schema och hur hen har det. Under, i en egen yta: det man kan ändra.
  const order=personOrder(),oi=order.indexOf(p);
  showSheet(`<div class="shtop"><span class="small muted">${esc(gFull(hg))}</span><span class="shbtns"><button class="btn ghost icon" data-pstep="-1" title="Föregående person (pil upp)" aria-label="Föregående person"${oi<=0?' disabled':''}>↑</button><button class="btn ghost icon" data-pstep="1" title="Nästa person (pil ner)" aria-label="Nästa person"${oi<0||oi>=order.length-1?' disabled':''}>↓</button><button class="btn ghost" id="shEdit">Ändra</button><button class="btn ghost" id="shClose">Stäng</button></span></div>
    <div class="ident"><span class="av" id="shAv">${esc(initials(x.name))}</span><div><h2 id="shName">${esc(x.name)}</h2><span class="small muted">${x.pct} % · arbetshelg ${wk?'jämna':'udda'} veckor</span></div></div>
    <div class="stats">
      <div class="stat"><b class="${s.hoursOk?'':'bad'}">${fmtDur(s.mins)} h</b><span>${s.hoursOk?(m.NB>1?'exakt rätt timmar varje fyraveckorsperiod':'exakt rätt timmar'):`av ${fmtDur(s.target)} h (${dev>0?'+':''}${fmtDur(dev)})`}</span></div>
      <div class="stat"><b>${s.n}</b><span>pass</span></div>
      <div class="stat"><b>${s.ev}</b><span>kvällar</span></div>
      <div class="stat"><b>${s.we}</b><span>helgpass</span></div>
      <div class="stat"><b>${s.maxOff} d</b><span>längst ledig i sträck</span></div>
    </div>
    <div class="sec"><h3>Hela perioden</h3>${cal}<p class="small muted">${s.weeks.map((h,w)=>`V${w+1} ${fmtDur(h)} h`).join(' · ')}</p></div>
    <div class="sec"><h3>Att titta på</h3>${issues.length?`<ul class="list">${issues.map(i=>`<li><i class="sev ${i.sev}"></i><span>${esc(i.text)}</span><span class="when">${esc(i.when)}</span></li>`).join('')}</ul>`:'<p class="small muted">Inget att anmärka.</p>'}</div>
    ${fairHtml}
    <div class="sec"><h3>Återhämtning</h3><ul class="list">${rec.map(r=>`<li><span>${r[0]}</span><span class="val">${r[1]}</span></li>`).join('')}</ul></div>
    <section class="zone" id="shZone" aria-label="Ändra uppgifter och begränsningar">
      <div class="zhead"><h3>Ändra uppgifter och begränsningar</h3><p class="fhint">Ändringar sparas direkt, och schemat läggs om när du klickar Uppdatera schemat.</p></div>
      <div class="sec"><h4>Uppgifter</h4><div class="form">
        <div class="frow"><label for="pf-name">Namn</label><input class="finput" id="pf-name" data-id="${x.id}" data-k="name" value="${esc(x.name)}" autocomplete="off"></div>
        <div class="frow"><label for="pf-pct">Tjänstgöringsgrad</label><select id="pf-pct" data-id="${x.id}" data-k="pct">${PCTS.concat([x.pct]).filter((v,i,a)=>a.indexOf(v)===i).sort((a,b)=>b-a).map(v=>opt(v,v+' %',x.pct)).join('')}</select></div>
        <div class="frow"><label for="pf-group">Hemgrupp</label><select id="pf-group" data-id="${x.id}" data-k="group">${groupOptions(x.group)}</select></div>
      </div><p class="fhint">Helgerna fördelas av systemet: i ${esc(m.G[hg].name)} arbetar ${teams[0]} udda och ${teams[1]} jämna veckors helger, så att alla arbetar lika många. Behöver ${esc(x.name)} en viss helg ledig, klicka på lördagen eller söndagen i schemat och välj Ledig. Då hamnar ${esc(x.name)} i laget som är ledigt den helgen.</p></div>
      <div class="sec"><h4>Begränsningar</h4><div class="form">
        <div class="frow"><label for="pf-earliest">Börjar tidigast</label><input class="time" id="pf-earliest" data-id="${x.id}" data-k="earliest" value="${x.earliest||''}" placeholder="–"></div>
        <div class="frow"><label for="pf-latest">Slutar senast</label><input class="time" id="pf-latest" data-id="${x.id}" data-k="latest" value="${x.latest||''}" placeholder="–"></div>
        <div class="frow"><label for="pf-maxLen">Längsta pass, timmar</label><input class="time" id="pf-maxLen" data-id="${x.id}" data-k="maxLen" value="${x.maxLen?String(x.maxLen/60).replace('.',','):''}" placeholder="–"></div>
      </div><p class="fhint">Tomt betyder ingen begränsning. ${m.rules.lend==='aldrig'?'Under Inställningar är utlåning mellan grupper avstängd, så personen jobbar bara i hemgruppen.':`Motorn lägger passen i hemgruppen och lånar ut personen till en annan grupp i ${esc(m.U[m.unit[p]].name)} ${m.rules.lend==='fritt'?'när det ger ett bättre schema':'bara när bemanningen kräver det'}.`}</p></div>
      <div><button class="btn del${delArm===x.id?' armed':''}" data-del="${x.id}">${delArm===x.id?'Klicka igen för att ta bort '+esc(x.name):'Ta bort '+esc(x.name)}</button></div>
    </section>`);
  $('#sheet').scrollTop=scroll;
  markRow(p,!keep);
}

/* ---------- en dag: hur den är bemannad ----------
   Visar för en grupp, eller för alla avdelningar och grupper, vem som jobbar vilket pass, vem som är
   lånad in eller ut, vilka pass som är tomma och vilka i gruppen som är lediga och kan hoppa in. */
/* Vikariepass för en grupp en dag: luckorna under kurvan delas upp i pass, ett per person som saknas. Varje pass är
   minst SUB_MIN långt och högst så långt som ett vanligt pass. Ett kortare pass förlängs, helst framåt, och täcker då
   också andra luckor som ryms i det. */
function subShifts(segs,d0,d1){
  const def=segs.map(x=>Math.max(0,x.need-x.have)),mx=S.settings.shift.max,out=[];
  for(let guard=0;guard<200;guard++){const i=def.findIndex(x=>x>0);if(i<0)break;
    let j=i;while(j+1<segs.length&&def[j+1]>0&&segs[j+1].b-segs[i].a<=mx)j++;
    let a=segs[i].a,b=segs[j].b;const gap=b-a;
    if(gap<SUB_MIN){b=Math.min(d1,a+SUB_MIN);a=Math.max(d0,b-SUB_MIN);}
    segs.forEach((x,k)=>{if(def[k]>0&&(k>=i&&k<=j||x.a>=a&&x.b<=b))def[k]--;});
    out.push({a,b,gap});}
  return out.sort((x,y)=>x.a-y.a||x.b-y.b);
}
// Vikarietimmar i hela grundschemat, med minst SUB_MIN per vikarie: vardagar före 19, vardagar efter 19 och helger.
function subTotals(){
  if(A.sub)return A.sub;const m=M,d0=hm(S.settings.day.start),d1=hm(S.settings.day.end),L=LATE,t={n:0,day:0,eve:0,we:0};
  for(let d=0;d<m.N;d++)for(let gi=0;gi<m.nG;gi++){if(!A.gapH[gi][d])continue;const b=(d*m.nG+gi)*m.K,segs=[];
    for(let k=0;k<m.K;k++)segs.push({a:m.sh.TP[k],b:m.sh.TP[k+1],need:m.need[b+k],have:m.cnt[b+k]});
    subShifts(segs,d0,d1).forEach(x=>{t.n++;if(m.days[d].we)t.we+=x.b-x.a;else{const e=Math.max(0,x.b-Math.max(x.a,L));t.eve+=e;t.day+=x.b-x.a-e;}});}
  return A.sub=t;
}
function openDay(d,g,keep){
  const m=M,dy=m.days[d],scroll=keep?$('#sheet').scrollTop:0,all=g<0,prevG=sheet&&sheet.kind==='day'?sheet.lastG:undefined;sheet={kind:'day',d,g};markDay(d);
  const vik=dy.we,d0=hm(S.settings.day.start),d1=hm(S.settings.day.end);
  const groupHtml=gi=>{const G=m.G[gi],b=(d*m.nG+gi)*m.K,gapH=A.gapH[gi][d];
    const segs=[];for(let k=0;k<m.K;k++)segs.push({a:m.sh.TP[k],b:m.sh.TP[k+1],need:m.need[b+k],have:m.cnt[b+k]});
    const ws=[];for(let q=0;q<m.P;q++)if(m.row[q][d]>=0&&m.grp[q*m.N+d]===gi)ws.push(q);
    ws.sort((x,y)=>m.sh.st[m.row[x][d]]-m.sh.st[m.row[y][d]]||m.sh.en[m.row[x][d]]-m.sh.en[m.row[y][d]]);
    // Tidsdiagram: en rad per person, med passet som en stapel på samma tidsaxel som bemanningen ovanför.
    const f=t=>Math.max(0,Math.min(100,(t-d0)/(d1-d0)*100)),ticks=[];for(let t=Math.ceil(d0/60)*60;t<=d1;t+=d1-d0>600?120:60)ticks.push(t);
    const rows=ws.map(q=>{const v=m.row[q][d],x=m.sh.V[v],inn=m.home[q]!==gi,from=inn?`<span class="awaytag" title="Lånad från ${esc(gFull(m.home[q]))}">${esc(m.G[m.home[q]].name)}</span>`:'';
      return `<div class="grow"><span class="gn"><button class="dname" data-p="${q}">${esc(m.staff[q].name)}</button>${from}</span><span class="gtrack"><span class="gbar${inn?' in':''}${kcls(v)}" style="left:${f(x.st).toFixed(2)}%;width:${(f(x.en)-f(x.st)).toFixed(2)}%" title="${esc(m.staff[q].name)} ${range(v)}">${range(v)}</span></span></div>`;}).join('');
    const subs=subShifts(segs,d0,d1),subH=subs.reduce((a,x)=>a+x.b-x.a,0);
    segs.forEach(x=>{x.sub=subs.filter(u=>u.a<=x.a&&u.b>=x.b).length;});
    const subRows=subs.map((x,i)=>{const t=`${fmtShort(x.a)}–${fmtShort(x.b)}`,ext=x.b-x.a>x.gap;
      return `<div class="grow sub"><span class="gn">Vikarie${subs.length>1?' '+(i+1):''}</span><span class="gtrack"><span class="gbar sub" style="left:${f(x.a).toFixed(2)}%;width:${(f(x.b)-f(x.a)).toFixed(2)}%" title="Vikarie ${t}, ${fmtDur(x.b-x.a)} h${ext?`. Luckan är ${fmtDur(x.gap)} h, men en vikarie tas in minst ${SUB_MIN/60} timmar`:''}">${t}</span></span></div>`;}).join('');
    const items=ws.length||subs.length?`<div class="gantt"><div class="gticks">${ticks.map(t=>`<span style="left:${f(t).toFixed(2)}%"><b>${fmtShort(t)}</b></span>`).join('')}</div>
      <div class="ghead"><span class="gl">Antal i tjänst</span>${covChart(segs,d0,d1,`Bemanning ${G.name}`,true)}</div>${rows}${subRows}</div>`:'';
    const gaps=subs.map((x,i)=>`<span class="tag ${vik?'warn':'bad'}">Vikarie${subs.length>1?' '+(i+1):''} ${fmtShort(x.a)}–${fmtShort(x.b)} · ${fmtDur(x.b-x.a)} h</span>`).join('');
    const home=staffIdx(gi),out=home.filter(q=>{const gg=m.grp[q*m.N+d];return gg>=0&&gg!==gi;});
    const free=home.filter(q=>m.row[q][d]<0);
    const freeTxt=free.map(q=>{const notes=[];if(dy.we&&!m.wkWork[q*m.WK+dy.w])notes.push('ledig helg');
      return `<button class="dname" data-p="${q}">${esc(m.staff[q].name)}</button>${notes.length?`<span class="muted small"> (${notes.join(', ')})</span>`:''}`;}).join(', ');
    return `<div class="dgroup"><div class="dgh"><h3>${esc(m.U[G.unit].name)} ${esc(G.name)}</h3><span class="${gapH?(vik?'warnt':'badt'):'okt'}">${gapH?`${subs.length} ${subs.length===1?'vikarie behövs':'vikarier behövs'}, ${fmtDur(subH)} h`:`${ws.length} i tjänst, kurvan täcks`}</span></div>
      ${gaps?`<div class="dgaps">${gaps}</div>`:''}
      ${items||covChart(segs,d0,d1,`Bemanning ${G.name}`)+'<p class="small muted">Ingen arbetar här den här dagen.</p>'}
      <p class="small muted">Överst: linjen är bemanningskurvan och staplarna hur många som arbetar. Under: varje persons pass under dagen.${subs.length?` Streckat är det en vikarie behöver ta, både i staplarna och som pass. En vikarie tas in minst ${SUB_MIN/60} timmar, även när luckan är kortare.`:''}</p>
      ${out.length?`<p class="small"><b>Utlånade:</b> ${out.map(q=>`<button class="dname" data-p="${q}">${esc(m.staff[q].name)}</button> till ${esc(gFull(m.grp[q*m.N+d]))}`).join(', ')}</p>`:''}
      <p class="small"><b>Lediga i ${esc(G.name)}:</b> ${freeTxt||'<span class="muted">ingen</span>'}</p></div>`;};
  const scopeG=g>=0?g:(prevG??0);
  showSheet(`<div class="shtop"><div class="dnav"><button class="btn ghost icon" data-dstep="-1" aria-label="Föregående dag"${d<=0?' disabled':''}>‹</button><h2>${DOWL[dy.dow]} <span class="muted">vecka ${dy.w+1}</span></h2><button class="btn ghost icon" data-dstep="1" aria-label="Nästa dag"${d>=m.N-1?' disabled':''}>›</button></div><button class="btn ghost" id="shClose">Stäng</button></div>
    <nav class="subnav" aria-label="Visa"><button data-dscope="${scopeG}"${all?'':' aria-current="true"'}>${esc(gFull(scopeG))}</button><button data-dscope="-1"${all?' aria-current="true"':''}>Alla avdelningar och grupper</button></nav>
    ${all?m.G.map((G,gi)=>groupHtml(gi)).join(''):groupHtml(g)}
    <p class="small muted">Klicka på ett namn för att se personen. Pass ändras genom att klicka på dem i schemat.</p>`);
  sheet.lastG=scopeG;
  $('#sheet').scrollTop=scroll;
}
/* Bemanningen som diagram. segs är intervall {a,b,need,have}: kurvan ritas som en trappa och, när have finns,
   hur många som arbetar som staplar, röda där kurvan inte täcks. Utan have fylls ytan under kurvan och talen skrivs ut. */
function covChart(segs,d0,d1,label,inner){
  if(!segs.length||d1<=d0)return '';
  const W=inner?320:420,H=inner?150:150,pl=inner?0:22,pr=inner?0:8,pt=inner?14:18,pb=inner?2:20,has=segs.some(s=>s.have!=null),mx=Math.max(2,...segs.map(s=>Math.max(s.need,(s.have||0)+(s.sub||0))));
  const x=t=>(pl+(t-d0)/(d1-d0)*(W-pl-pr)).toFixed(1),y=n=>(pt+(1-n/mx)*(H-pt-pb)).toFixed(1);
  let g='';
  const step=mx>12?4:mx>6?2:1;
  for(let n=0;n<=mx;n+=step)g+=`<line x1="${pl}" x2="${W-pr}" y1="${y(n)}" y2="${y(n)}" class="cg"/>`+(inner?(n?`<text x="2" y="${(+y(n)-2).toFixed(1)}" class="cy" style="text-anchor:start">${n}</text>`:''):`<text x="${pl-6}" y="${(+y(n)+3.5).toFixed(1)}" class="cy">${n}</text>`);
  if(!inner)for(let t=Math.ceil(d0/120)*120;t<=d1;t+=120)g+=`<text x="${x(t)}" y="${H-6}" class="cx">${fmtShort(t)}</text>`;
  if(has)segs.forEach(s=>{if(!s.have)return;g+=`<rect x="${(+x(s.a)+.5).toFixed(1)}" y="${y(s.have)}" width="${Math.max(0,x(s.b)-x(s.a)-1).toFixed(1)}" height="${(y(0)-y(s.have)).toFixed(1)}" class="cb${s.have+(s.sub||0)<s.need?' bad':''}"/>`;});
  // vikariens del ritas streckad ovanpå den egna personalen
  segs.forEach(s=>{if(!s.sub)return;const h=s.have||0;g+=`<rect x="${(+x(s.a)+.5).toFixed(1)}" y="${y(h+s.sub)}" width="${Math.max(0,x(s.b)-x(s.a)-1).toFixed(1)}" height="${(y(h)-y(h+s.sub)).toFixed(1)}" class="cs"/>`;});
  let path='';segs.forEach((s,i)=>{path+=`${i?'L':'M'}${x(s.a)} ${y(s.need)}L${x(s.b)} ${y(s.need)}`;});
  if(!has)g+=`<path d="${path}L${x(segs[segs.length-1].b)} ${y(0)}L${x(segs[0].a)} ${y(0)}Z" class="ca"/>`;
  g+=`<path d="${path}" class="cl"/>`;
  if(!has)segs.forEach((s,i)=>{if(i&&segs[i-1].need===s.need)return;let e=i;while(e+1<segs.length&&segs[e+1].need===s.need)e++;
    const mid=(+x(s.a)+ +x(segs[e].b))/2;if(x(segs[e].b)-x(s.a)>16)g+=`<text x="${mid.toFixed(1)}" y="${(+y(s.need)-5).toFixed(1)}" class="cn">${s.need}</text>`;});
  return `<svg class="cchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label||'Bemanningskurva')}">${g}</svg>`;
}
// Kurvans punkter som intervall från arbetsdagens start till slut.
function curveSegs(pts,d0,d1){const segs=[];const ms=pts.map(([t,n])=>[hm(t),n]);
  if(!ms.length||ms[0][0]>d0)segs.push({a:d0,b:ms.length?ms[0][0]:d1,need:0});
  ms.forEach(([t,n],i)=>segs.push({a:t,b:i+1<ms.length?ms[i+1][0]:d1,need:n,i}));return segs;}
// Kurvan i Inställningar som stegdiagram. Varje steg har samma data-cvi som sin rad i listan under.
function curveChart(pts,d0,d1,label){
  const segs=curveSegs(pts,d0,d1),mx=Math.max(2,...segs.map(s=>s.need)),step=mx>12?4:mx>4?2:1;
  const x=t=>(t-d0)/(d1-d0)*100,y=n=>100-n/mx*100,f=v=>v.toFixed(2);
  let svg=`<defs><linearGradient id="cvFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--accent);stop-opacity:.18"/><stop offset="1" style="stop-color:var(--accent);stop-opacity:.03"/></linearGradient></defs>`,txt='';
  for(let n=0;n<=mx;n+=step){svg+=`<line x1="0" x2="100" y1="${f(y(n))}" y2="${f(y(n))}" class="${n?'cg':'c0'}" vector-effect="non-scaling-stroke"/>`;
    if(n)txt+=`<span class="cy" style="bottom:${f(100-y(n))}%">${n}</span>`;}
  segs.forEach(s=>{if(s.i!=null)svg+=`<rect x="${f(x(s.a))}" y="0" width="${f(x(s.b)-x(s.a))}" height="100" class="cb" data-cvi="${s.i}"/>`;});
  let path='';segs.forEach((s,i)=>{path+=`${i?'L':'M'}${f(x(s.a))} ${f(y(s.need))}L${f(x(s.b))} ${f(y(s.need))}`;});
  svg+=`<path d="${path}L100 100L0 100Z" fill="url(#cvFill)"/><path d="${path}" class="cl" vector-effect="non-scaling-stroke"/>`;
  // antalet över varje steg som är brett nog; steg i rad med samma antal får en siffra
  segs.forEach((s,i)=>{if(!s.need||i&&segs[i-1].need===s.need)return;let e=i;while(e+1<segs.length&&segs[e+1].need===s.need)e++;
    if(segs[e].b-s.a>=(d1-d0)*.06)txt+=`<span class="cv" style="left:${f((x(s.a)+x(segs[e].b))/2)}%;bottom:${f(100-y(s.need))}%">${s.need}</span>`;});
  for(let t=Math.ceil(d0/120)*120;t<=d1;t+=120)txt+=`<span class="cx" style="left:${f(x(t))}%">${fmtShort(t)}</span>`;
  return `<div class="cvchart" role="img" aria-label="${esc(label)}"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${svg}</svg>${txt}</div>`;
}
function curveHas(gid){const c=S.settings.curves[gid];return !!c&&['weekday','weekend'].some(w=>c[w].some(x=>x[1]>0));}

/* ---------- personal ---------- */
/* Tolkar rader som klistrats in från Excel: namn, tjänstgöringsgrad och grupp i valfri ordning.
   groups är en lista med {id,name,unit:{name}}. En kolumn med ett gruppnamn väljer gruppen för raden. */
function parsePaste(text,groups){
  groups=groups||allGroups();
  const rows=[];
  String(text||'').split(/\r?\n/).forEach((line,li)=>{
    if(!line.trim())return;
    let cols=line.split('\t');if(cols.length===1&&line.includes(';'))cols=line.split(';');
    cols=cols.map(c=>c.trim()).filter(Boolean);if(!cols.length)return;
    if(li===0&&cols.some(c=>/^(namn|name|förnamn|efternamn|personal)$/i.test(c)))return;
    let p=null,gid=null;const nameParts=[];
    cols.forEach(c=>{const low=c.toLowerCase();
      if(low==='heltid'){if(p===null)p=100;return;}
      if(/^[\d\s.,% ]+$/.test(c)){let v=num(c,NaN);if(isFinite(v)){if(v>0&&v<=1&&!c.includes('%'))v*=100;if(v>=5&&v<=100&&p===null){p=Math.round(v);return;}}return;}
      // avdelnings- och gruppnamn i en egen kolumn hör inte till namnet
      const gm=groups.find(g=>g.name.toLowerCase()===low);if(gm){gid=gm.id;return;}
      if(groups.some(g=>g.unit.name.toLowerCase()===low))return;
      nameParts.push(c);});
    const name=nameParts.join(' ').replace(/\s+/g,' ').trim().slice(0,60);if(!name)return;
    rows.push({name,pct:p===null?100:p,gid,note:p===null?'Tjänstgöringsgrad saknas, blir 100 %':''});});
  return rows;
}
// Ny person hamnar i det helglag i gruppen som har minst personal.
function newPerson(gid,name,pct){
  const n=[0,1].map(k=>S.staff.filter(x=>x.group===gid&&wgIndex(x)===k).length);
  return {id:newId(),name,group:gid,pct,wg:WG[n[0]<=n[1]?0:1],earliest:null,latest:null,maxLen:null};}
function addPerson(gid){const x=newPerson(gid,'Ny person',100);
  if(!edit(()=>{S.staff.push(x);}))return;
  const p=M.staff.findIndex(y=>y.id===x.id);if(p<0)return;openPerson(p);
  const el=$('#pf-name');if(el){el.focus();el.select();}}

/* ---------- inställningar ---------- */
// Tar bort låsningar och pass i schemat som ligger i grupper som tas bort.
function dropCodes(gids){[S.locks,S.schedule].forEach(map=>{if(!map)return;Object.values(map).forEach(row=>{Object.keys(row).forEach(k=>{const c=parseCode(row[k]);if(c&&c.g&&gids.includes(c.g))delete row[k];});});});}
// Bemanningskurvan för den valda gruppen och vardag eller helg: diagram överst, punkterna under.
function curveEditor(){
  const st=S.settings,gs=allGroups();if(!gs.some(g=>g.id===cvG))cvG=gs[0].id;
  const G=gs.find(g=>g.id===cvG),pts=st.curves[cvG][cvW],d0=hm(st.day.start),d1=hm(st.day.end),other=cvW==='weekday'?'helg':'vardag';
  // grupperna under sin avdelning; avdelningens namn visas bara när det finns flera
  const many=st.units.length>1;
  const tabs=gs.length>1?`<nav class="cvtabs" aria-label="Grupp">${st.units.map(u=>`<div class="cvunit">${many?`<span class="cvun">${esc(u.name)}</span>`:''}<div class="cvgs">${u.groups.map(g=>
    `<button data-cvg="${g.id}"${g.id===cvG?' aria-current="true"':''}${many?` aria-label="${esc(u.name)} ${esc(g.name)}"`:''}>${esc(g.name)}</button>`).join('')}</div></div>`).join('')}</nav>`:'';
  const rows=pts.map(([t,n],i)=>`<div class="cvrow" data-cvi="${i}">
      <span class="cvtime"><input data-cvt="${i}" value="${t}" aria-label="Från klockan">–&nbsp;${i+1<pts.length?pts[i+1][0]:st.day.end}</span>
      <span class="cvstep"><button data-cvd="${i}:-1" aria-label="En färre från ${t}"${n>0?'':' disabled'}>${ICON_MINUS}</button><input data-cvn="${i}" value="${n}" inputmode="numeric" aria-label="Minst antal personer från ${t}"><button data-cvd="${i}:1" aria-label="En fler från ${t}"${n<30?'':' disabled'}>${ICON_PLUS}</button></span>
      <button class="cvrm" data-cvrm="${i}" title="Ta bort tiden" aria-label="Ta bort ${t}">${ICON_X}</button></div>`).join('');
  return `${tabs}
    <nav class="cvdays" aria-label="Dagar">${[['weekday','Vardag','mån–fre'],['weekend','Helg','lör–sön']].map(([k,l,s])=>`<button data-cvw="${k}"${k===cvW?' aria-current="true"':''}>${l}<span>${s}</span></button>`).join('')}</nav>
    ${curveChart(pts,d0,d1,`Bemanningskurva ${G.unit.name} ${G.name}, ${cvW==='weekday'?'vardag':'helg'}`)}
    <div class="cvlist"><div class="cvhead"><span>Tid</span><span>Minst antal</span></div>${rows||'<div class="cvempty">Ingen bemanning. Lägg till en tid.</div>'}</div>
    <div class="cvfoot"><button id="cvAdd">${ICON_PLUS}Lägg till tid</button><span class="cvmore"><button id="cvCopyW">Kopiera till ${other}</button>${G.unit.groups.length>1?`<button id="cvCopyU" title="Samma kurva för ${cvW==='weekday'?'vardag':'helg'} i alla grupper i ${esc(G.unit.name)}">Kopiera till hela ${esc(G.unit.name)}</button>`:''}</span></div>`;
}
function renderRegler(){
  const st=S.settings,col={ok:'ok',warn:'vik',bad:'hard'};
  const ruleList=list=>list.map(x=>`<div class="rule"><span class="rn">${x.n}</span><span class="rt">${esc(x.paper)}</span><span class="rv"><i class="sev ${col[x.st]}"></i>${esc(x.val)}</span><span class="rh">${esc(x.how)}</span></div>`).join('');
  const lawN=A.dailyV+A.weeklyV;
  const staffIn=gid=>S.staff.filter(x=>x.group===gid).length;
  const unitsHtml=st.units.map((u,ui)=>`<div class="ued">
      <div class="frow"><input class="finput nm" data-un="${ui}" value="${esc(u.name)}" aria-label="Avdelningens namn">${st.units.length>1?`<button class="btn ghost small" data-unrm="${ui}">Ta bort avdelningen</button>`:''}</div>
      <div class="gchips">${u.groups.map((g,gi)=>`<span class="gchip"><input data-gn="${ui}.${gi}" value="${esc(g.name)}" aria-label="Gruppens namn"><span class="muted small">${staffIn(g.id)} pers.</span>${u.groups.length>1?`<button data-grm="${ui}.${gi}" title="Ta bort ${esc(g.name)}" aria-label="Ta bort ${esc(g.name)}">${ICON_X}</button>`:''}</span>`).join('')}
        <button class="btn ghost small" data-gadd="${ui}">+ Grupp</button></div></div>`).join('');
  const R=st.rules,hrs=m=>fmtH(Math.round(m/15)/4);
  const segBtns=(attr,opts,cur)=>`<div class="seg sm">${opts.map(([v,l])=>`<button ${attr}="${v}" aria-pressed="${String(cur)===String(v)}">${l}</button>`).join('')}</div>`;
  const ruleIn=(k,label,unit)=>`<div class="frow"><label for="st-${k}">${label}</label><span class="unit"><input id="st-${k}" class="time" data-rule="${k}" value="${fmtH(R[k])}">${unit||''}</span></div>`;
  $('#tab-regler').innerHTML=`<div class="cols">
    <div class="stack">
      <div class="card"><h2>Bemanning</h2>${curveEditor()}
        <p class="note">Varje tid gäller fram till nästa. Motorn väljer passens start och slut så att kurvan täcks, och lägger personal utöver kurvan helst på dagen.</p></div>
      <div class="card"><h2>Arbetsdag och pass</h2><div class="form">
        <div class="frow"><label for="st-d0">Arbetsdagen börjar</label><input id="st-d0" class="time" value="${st.day.start}"></div>
        <div class="frow"><label for="st-d1">Arbetsdagen slutar</label><input id="st-d1" class="time" value="${st.day.end}"></div>
        <div class="frow"><label for="st-smin">Kortaste pass, timmar</label><input id="st-smin" class="time" value="${hrs(st.shift.min)}"></div>
        <div class="frow"><label for="st-smax">Längsta pass, timmar</label><input id="st-smax" class="time" value="${hrs(st.shift.max)}"></div></div>
        <p class="note">Motorn väljer varje pass start och slut inom arbetsdagen, på hela och halva timmar och kurvans egna tider. Passets längd räknas med rast: pass över 5 timmar har 30 minuters rast och pass över 10 timmar en timme.</p></div>
    </div>
    <div class="stack">
      <div class="card"><h2>Verksamhet</h2><div class="form">
        <div class="frow"><label for="st-org">Namn</label><input id="st-org" class="finput wide" value="${esc(st.orgName)}" placeholder="Till exempel Solgårdens äldreboende" autocomplete="off"></div>
        <div class="frow"><span>Färg</span><span class="swatches">${ACCENTS.map(([c,n])=>`<button class="swatch${st.accent===c?' on':''}" data-accent="${c}" style="--c:${c}" title="${n}" aria-label="${n}" aria-pressed="${st.accent===c}"></button>`).join('')}</span></div></div>
        <p class="note">Namnet visas i toppfältet och i Excel-filen.</p></div>
      <div class="card"><h2>Grundschema</h2><div class="form">
        <div class="frow"><span>Längd</span>${segBtns('data-weeks',WEEK_OPTIONS.map(w=>[w,w+' veckor']),st.weeks)}</div>
        <div class="frow"><span>Långledighet</span>${segBtns('data-longoff',LO_LENS.map(n=>[n,n+' dagar']),st.longOff||4)}</div>
        <div class="frow"><label for="st-fullTime">Heltid, timmar per vecka</label><input id="st-fullTime" type="text" inputmode="decimal" value="${String(st.fullTime).replace('.',',')}"></div></div>
        <p class="note">Grundschemat upprepas. Timmarna ska stämma för varje fyraveckorsperiod: heltid ${fmtH(st.fullTime)} h × 4 = ${fmtDur(st.fullTime*240)} h. Alla arbetar varannan helg, udda eller jämna veckor.</p></div>
      <div class="card"><h2>Avdelningar och grupper</h2>${unitsHtml}<div><button class="btn ghost small" id="uadd">+ Lägg till avdelning</button></div>
        <div class="form"><div class="frow wrap"><span>Låna personal mellan grupper</span>${segBtns('data-lend',Object.entries(LEND_LABEL),R.lend)}</div></div>
        <p class="note">Personalen har en hemgrupp. ${{aldrig:'Ingen lånas till en annan grupp.',behov:'Motorn lånar ut personal till en annan grupp i samma avdelning bara när bemanningen kräver det.',fritt:'Motorn får lägga personal i alla grupper i avdelningen.'}[R.lend]} Mellan avdelningar flyttar bara du, i dagmenyn.</p></div>
      <div class="card"><h2>Arbetsdagar och vila</h2><div class="form">
        ${ruleIn('maxRow','Högst arbetsdagar i rad')}${ruleIn('maxWeekDays','Högst arbetsdagar per vecka')}</div>
        <p class="note">Fler än fem dagar i en vecka undviks men är tillåtet upp till gränsen. Dygnsvila ${DAILY_REST} timmar och veckovila ${WEEKLY_REST} timmar följer arbetstidslagen och går inte att ändra.</p></div>
      <div class="card"><h2>Lägg om hela schemat</h2><p class="note">Lägger ett nytt schema från början. Dagar du har ändrat eller låst står kvar. Det går att ångra.</p><div><button class="btn" id="btnNew"${busy?' disabled':''}>Lägg om schemat</button></div></div>
      <div class="card"><h2>Säkerhetskopia</h2><p class="note">Allt sparas bara i den här webbläsaren. Spara en säkerhetskopia till fil med jämna mellanrum, och för att flytta schemat till en annan dator eller webbläsare.</p>
        <div class="btns"><button class="btn" id="bkSave">Spara till fil</button><button class="btn ghost" id="bkOpen">Öppna fil</button></div></div>
      <div class="card"><h2>Börja om</h2><p class="note">Raderar allt i den här webbläsaren: personal, inställningar och schema. Spara en säkerhetskopia först om du vill kunna gå tillbaka.</p>
        <div class="btns"><button class="btn ghost" id="rsDemo">Prova med demodata</button><button class="btn del${resetArm?' armed':''}" id="rsAll">${resetArm?'Klicka igen för att radera allt':'Radera allt och börja om'}</button></div></div>
    </div></div>
    <details class="rules"${rulesOpen?' open':''}><summary>Visa hur reglerna följs <span>${lawN?`${lawN} brister mot arbetstidslagen`:'Arbetstidslagen följs'} ${CHEV}</span></summary>
    <div class="cols">
      <div class="card"><h2>Arbetstidslagen</h2><div>${ruleList(A.law)}</div><p class="note">Lagen går alltid före bemanningen. Systemet lämnar hellre en lucka i kurvan än bryter mot vilan.</p></div>
      <div class="card"><h2>Återhämtning</h2><div>${ruleList(A.rec)}</div></div>
      <div class="card"><h2>Era regler</h2><div>${ruleList(A.rules)}</div></div>
      <div class="card"><h2>Rättvisa</h2><div>${ruleList(A.fair)}</div><p class="note">Lägsta och högsta värde per person, och hur många som har det vanligaste värdet. Olika tjänstgöringsgrad ger naturligt olika antal pass.</p></div>
    </div></details>`;
  $('#tab-regler details').addEventListener('toggle',e=>{rulesOpen=e.target.open;});
}
const RULE_LIMITS={maxRow:[3,7,1],maxWeekDays:[4,7,1]};
function nextId(prefix,list){let i=1;while(list.includes(prefix+i))i++;return prefix+i;}
function allIds(){const st=S.settings;return [...st.units.map(u=>u.id),...st.units.flatMap(u=>u.groups.map(g=>g.id))];}

/* ---------- välkomstsida och guide ----------
   Första gången visas en välkomstsida: prova med demodata eller lägg upp verksamheten. Guiden frågar efter namn,
   avdelningar med grupper och personal. Arbetsdag, bemanning och regler ändras under Inställningar efteråt. */
function renderWelcome(){
  const el=$('#tab-welcome');
  if(welcome!=='guide'){
    el.innerHTML=`<div class="welcome"><div class="card hero">
      <h2>Välkommen till Schemaplaneraren</h2>
      <p class="lead">Schemaplaneraren lägger ett grundschema för vård och omsorg. Schemat följer arbetstidslagen, ger alla exakt sina timmar och samlar ledigheten i sammanhängande block.</p>
      <ul class="facts"><li>Allt sparas bara i den här webbläsaren. Inget skickas till någon server.</li>
        <li>Spara en säkerhetskopia till fil under Inställningar, så kan du flytta schemat till en annan dator.</li>
        <li>Avdelningar, grupper, arbetsdag och bemanning ställer du in själv.</li></ul>
      <div class="btns"><button class="btn primary" id="wGuide">Lägg upp er verksamhet</button><button class="btn" id="wDemo">Prova med demodata</button><button class="btn ghost" id="wOpen">Öppna säkerhetskopia</button></div>
    </div></div>`;return;}
  const g=guide;
  el.innerHTML=`<div class="welcome"><div class="sethead"><h2>Lägg upp er verksamhet</h2><button class="btn ghost" id="gCancel">Avbryt</button></div>
    <div class="wsteps stack">
    <div class="card"><h2>Verksamhetens namn</h2><div class="form"><div class="frow"><label for="gName">Namn</label><input id="gName" class="finput wide" value="${esc(g.name)}" placeholder="Till exempel Solgårdens äldreboende" autocomplete="off"></div></div></div>
    <div class="card"><h2>Avdelningar och grupper</h2>
      <p class="note">En rad per avdelning. Skriv avdelningens grupper med kommatecken emellan. Personalen har en hemgrupp, och bemanningen anges per grupp.</p>
      ${g.units.map((u,i)=>`<div class="gu"><input data-gu="${i}" data-f="name" value="${esc(u.name)}" placeholder="Avdelning" aria-label="Avdelning ${i+1}"><input data-gu="${i}" data-f="groups" value="${esc(u.groups)}" placeholder="Grupp A, Grupp B" aria-label="Grupper i avdelning ${i+1}">${g.units.length>1?`<button class="btn ghost small" data-gurm="${i}">Ta bort</button>`:'<span></span>'}</div>`).join('')}
      <div><button class="btn ghost small" id="guAdd">+ Lägg till avdelning</button></div></div>
    <div class="card"><h2>Arbetsdag och bemanning</h2><p class="note">Schemat börjar med arbetsdagen 06:45–21:30 och en bemanningskurva för vardag och helg i varje grupp. Båda ändrar du under Inställningar, där kurvan visas som ett diagram.</p></div>
    <div class="card"><h2>Personal</h2><p class="note">Kopiera från Excel och klistra in: namn, tjänstgöringsgrad och grupp, en person per rad. Utan grupp hamnar personen i den första gruppen. Du kan också lägga till personal senare.</p>
      <textarea class="paste" id="gStaff" placeholder="Anna Larsson&#9;100&#9;Grupp A&#10;Bertil Karlsson&#9;75&#9;Grupp B" aria-label="Personal">${esc(g.staff)}</textarea>
      <p class="small muted" id="gStaffInfo">${guideStaffInfo()}</p></div>
    <div class="btns"><button class="btn primary" id="gCreate">Skapa schema</button></div>
    </div></div>`;
}
// Avdelningar och grupper ur guiden, med id:n som motorn kan använda.
function guideUnits(){let gn=0;
  return guide.units.map((u,i)=>({id:'u'+(i+1),name:u.name.replace(/\s+/g,' ').trim().slice(0,30)||'Avdelning '+(i+1),
    groups:u.groups.split(/[,;]/).map(x=>x.replace(/\s+/g,' ').trim().slice(0,20)).filter(Boolean).filter((x,k,a)=>a.indexOf(x)===k).slice(0,8).map(x=>({id:'g'+(++gn),name:x}))}))
    .map(u=>u.groups.length?u:Object.assign(u,{groups:[{id:'g'+(++gn),name:'Grupp 1'}]})).slice(0,8);}
function guideStaffInfo(){const units=guideUnits(),groups=units.flatMap(u=>u.groups.map(g=>({id:g.id,name:g.name,unit:u})));
  const rows=parsePaste(guide.staff,groups);if(!rows.length)return 'Ingen personal ännu.';
  const per=groups.map(g=>`${g.name} ${rows.filter(r=>(r.gid||groups[0].id)===g.id).length}`).join(', ');
  return `${rows.length} ${rows.length===1?'person':'personer'}: ${per}.`;}
function openGuide(){
  guide={name:S.example?'':S.settings.orgName,units:[{name:'Avdelning 1',groups:'Grupp A, Grupp B'}],staff:''};
  welcome='guide';tab='welcome';closePop();closeSheet();renderAll();window.scrollTo({top:0});
  setTimeout(()=>{const n=$('#gName');n&&n.focus();},50);}
function createFromGuide(){
  const units=guideUnits(),groups=units.flatMap(u=>u.groups.map(g=>({id:g.id,name:g.name,unit:u})));
  const ns=blank(guide.name.replace(/\s+/g,' ').trim().slice(0,60),units),old=S;
  S=ns;parsePaste(guide.staff,groups).forEach(r=>S.staff.push(newPerson(r.gid||groups[0].id,r.name,r.pct)));S=old;
  loadState(normalize(ns),ns.staff.length?'Verksamheten är upplagd. Schemat läggs nu.':'Verksamheten är upplagd. Lägg till personal i varje grupp.');
}

/* ---------- export till Excel (inbyggd OOXML-skrivare utan externa bibliotek) ---------- */
function cellText(p,d){const v=M.row[p][d];if(v<0)return '';const g=awayLabel(p,d);return `${fmtHM(M.sh.V[v].st)}–${fmtHM(M.sh.V[v].en)}${g?' i '+g:''}`;}
const hNum=min=>Math.round(min/60*100)/100;
function buildWorkbookSheets(){
  const m=M,sheets=[];
  for(let w=0;w<m.WK;w++){
    const aoa=[[`${orgTitle()} · grundschema vecka ${w+1} av ${m.WK}`],[],['Namn','Grupp','Tjänstgöring',...DOWL,'Timmar']];
    m.G.forEach((G,g)=>{const ps=staffIdx(g);if(!ps.length)return;
      ps.forEach(p=>{const x=m.staff[p],row=[x.name,gFull(g),x.pct/100];for(let d=w*7;d<w*7+7;d++)row.push(cellText(p,d));row.push(hNum(A.persons[p].weeks[w]||0));aoa.push(row);});
      aoa.push([]);});
    sheets.push({name:`Vecka ${w+1}`,aoa,cols:[24,16,12,...Array(7).fill(15),9],pctCols:new Set([2])});
  }
  const sum=[['Summering och rättvisa för hela perioden'],[],['Namn','Grupp','Tjänstgöring','Timmar','Ska ha','Pass','Kvällar','Helgpass','Helgkvällar','Fredagskvällar','Måndagsmorgnar','Timmar efter 19','Lediga dagar','Ledighet i block','Ledighetsblock (2+ d)','Längsta ledighet','Ensamma lediga','Helgvila snitt (h)','Max i rad','Tyngsta vecka (h)','Pass i annan grupp','Sammanlagd balans']];
  m.G.forEach((G,g)=>staffIdx(g).forEach(p=>{const x=m.staff[p],s=A.persons[p];sum.push([x.name,gFull(g),x.pct/100,hNum(s.mins),hNum(s.target),s.n,s.ev,s.we,s.weEve,s.friEve,s.monDay,Math.round(s.late/60),s.free,Math.round(s.blockPct*100)/100,s.restBlocks,s.maxOff,s.singles,s.wkRestN?Math.round(s.wkRestSum/s.wkRestN/60):0,s.maxRun,Math.round(s.maxWeek/60),s.away,s.fair?s.fair.label:'–']);}));
  sheets.push({name:'Summering',aoa:sum,cols:[24,16,12,9,9,7,8,9,11,14,15,15,12,15,18,15,14,16,10,16,16,18],pctCols:new Set([2,13])});
  const rr=[['Regler och lag'],[],['Krav','Resultat']];A.law.concat(A.rules,A.rec).forEach(r=>rr.push([r.paper,r.val]));
  rr.push([],['Rättvisa mellan personer',A.fairSummary?`${A.fairSummary.score}/100 (${A.fairSummary.label}) · ${A.fairSummary.optN} av ${A.fairSummary.keyN} nyckelmått på minsta möjliga skillnad`:'']);A.fair.forEach(r=>rr.push([r.paper,r.val]));
  {const t=subTotals();rr.push([],[`Vikarietimmar på ${M.WK} veckor (minst ${SUB_MIN/60} h per pass)`,`Vardag före ${LATE/60}: ${fmtDur(t.day)} h · vardag efter ${LATE/60}: ${fmtDur(t.eve)} h · helg: ${fmtDur(t.we)} h · ${t.n} pass`]);}
  sheets.push({name:'Regler',aoa:rr,cols:[60,60],pctCols:new Set()});
  return sheets;
}
function buildCSV(){
  const q=v=>{const s=String(v??'');return /[";\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};
  const lines=[['Namn','Grupp','Tjänstgöring',...M.days.map(dy=>`V${dy.w+1} ${DOW[dy.dow]}`),'Timmar'].map(q).join(';')];
  M.G.forEach((G,g)=>staffIdx(g).forEach(p=>{const x=M.staff[p];const r=[x.name,gFull(g),x.pct+' %'];for(let d=0;d<M.N;d++)r.push(cellText(p,d));r.push(String(hNum(A.persons[p].mins)).replace('.',','));lines.push(r.map(q).join(';'));}));
  return lines.join('\r\n');
}
function saveFile(filename,data,msg){
  const blob=data instanceof Blob?data:new Blob([data]);
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},3000);
  toast(msg||'Filen laddas ner. Öppna den i Excel för att skriva ut.');
}
const orgTitle=()=>S.settings.orgName||'Schemaplaneraren';
const fileSafe=t=>t.replace(/[\\/:*?"<>|]+/g,'').trim()||'Schemaplaneraren';
async function exportExcel(){
  if(busy||!M||!M.P){toast('Lägg in personal och skapa ett schema först.');return;}
  const btn=$('#btnExcel');btn.disabled=true;
  try{
    const fn=`${fileSafe(orgTitle())} grundschema ${M.WK} veckor`;
    try{
      const out=await buildXlsxBytes(buildWorkbookSheets());
      saveFile(fn+'.xlsx',new Blob([out],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    }catch(e){
      saveFile(fn+'.csv',new Blob(['\ufeff'+buildCSV()],{type:'text/csv;charset=utf-8'}));
    }
  }catch(e){console.error(e);toast('Filen kunde inte skapas. Försök igen.');}
  btn.disabled=false;
}

/* ---------- PDF-export (en avdelning i taget, A4 liggande, en vecka per sida) ---------- */
function unitGroups(ui){return M.G.map((G,g)=>({G,g})).filter(x=>x.G.unit===ui);}
function unitStaffCount(ui){return M.staff.reduce((n,_,p)=>n+(M.unit[p]===ui?1:0),0);}
function buildPdfSpec(ui,scope,gi){
  const m=M,a=A,st=S.settings,u=m.U[ui];if(!u)return null;
  const allGs=unitGroups(ui);
  const oneG=gi>=0?allGs.find(x=>x.g===gi):null;
  const gs=oneG?[oneG]:allGs;
  const weeks=scope==='week'?[Math.max(0,Math.min(week,m.WK-1))]:[...Array(m.WK).keys()];
  return {
    orgTitle:orgTitle(),unitName:oneG?`${u.name} · ${oneG.G.name}`:u.name,accent:st.accent,
    dayStart:st.day.start,dayEnd:st.day.end,totalWeeks:m.WK,
    dayNames:DOWL,kindNames:KINDS.map(k=>k.name),
    pages:weeks.map(w=>{
      const days=m.days.filter(d=>d.w===w);
      return {
        weekNum:w+1,
        groups:gs.map(({G,g})=>({
          name:G.name,
          rows:staffIdx(g).map(p=>{
            const x=m.staff[p],s=a.persons[p];
            return {
              name:x.name,pct:x.pct,hours:fmtDur(s.weeks[w]||0)+' h',
              cells:days.map(dy=>{
                const v=m.row[p][dy.d];
                return v>=0?{kind:m.sh.kind[v],range:range(v),away:awayLabel(p,dy.d)}:null;
              }),
            };
          }),
        })),
      };
    }),
  };
}
function openPdf(){
  if(busy||!M||!M.P){toast('Lägg in personal och skapa ett schema först.');return;}
  if(printUnit<0||printUnit>=M.U.length){printUnit=Math.max(0,M.U.findIndex((_,ui)=>unitStaffCount(ui)>0));printGroup=-1;}
  if(printGroup>=0&&!unitGroups(printUnit).some(x=>x.g===printGroup))printGroup=-1;
  sheet={kind:'pdf'};
  renderPdfSheet();
}
function renderPdfSheet(){
  const u=M.U[printUnit]||M.U[0];
  const allGs=unitGroups(printUnit);
  const oneG=printGroup>=0?allGs.find(x=>x.g===printGroup):null;
  const gs=oneG?[oneG]:allGs;
  const cnt=gs.reduce((n,x)=>n+staffIdx(x.g).length,0);
  const pages=printScope==='week'?1:M.WK;
  const uOpts=M.U.map((x,ui)=>{const c=unitStaffCount(ui);return `<option value="${ui}"${ui===printUnit?' selected':''}>${esc(x.name)} (${c} ${c===1?'person':'personer'})</option>`;}).join('');
  const gRow=allGs.length>1?`<div class="frow"><label for="prGroup">Grupp</label><select id="prGroup"><option value="-1"${printGroup<0?' selected':''}>Alla grupper (${unitStaffCount(printUnit)} pers)</option>${allGs.map(({G,g})=>{const c=staffIdx(g).length;return `<option value="${g}"${g===printGroup?' selected':''}>${esc(G.name)} (${c} ${c===1?'person':'personer'})</option>`;}).join('')}</select></div>`:'';
  showSheet(`<div class="shtop"><h2>Ladda ner PDF</h2><button class="btn ghost" id="shClose">Stäng</button></div>
    <p class="small muted">Skapar en PDF i <b>A4 liggande</b> med en vecka per sida för vald avdelning eller grupp.</p>
    <div class="form">
      <div class="frow"><label for="prUnit">Avdelning</label><select id="prUnit">${uOpts}</select></div>
      ${gRow}
      <div class="frow wrap"><label>Veckor</label><div class="seg sm" role="group" aria-label="Veckor">
        <button data-prscope="all" aria-pressed="${printScope==='all'}">Alla veckor (${M.WK} sidor)</button>
        <button data-prscope="week" aria-pressed="${printScope==='week'}">Vecka ${week+1} (1 sida)</button>
      </div></div>
    </div>
    <div class="prsum">
      <b>${esc(oneG?`${u.name} · ${oneG.G.name}`:u.name)}</b>
      <span>${esc(gs.map(x=>x.G.name).join(', '))} · ${cnt} ${cnt===1?'person':'personer'}</span>
      <span>${pages} ${pages===1?'sida':'sidor'} · A4 liggande · en vecka per sida</span>
    </div>
    <div class="sec"><button class="btn primary" id="prGo"${cnt?'':' disabled'}>Ladda ner PDF</button></div>`);
}
function downloadPdf(ui,scope,gi){
  if(busy||!M||!M.P)return;
  const spec=buildPdfSpec(ui,scope,gi);if(!spec)return;
  try{
    const bytes=buildSchedulePdfBytes(spec);
    const wkSuffix=scope==='week'?` vecka ${week+1}`:` ${M.WK} veckor`;
    const fn=`${fileSafe(orgTitle())} – ${fileSafe(spec.unitName)} – grundschema${wkSuffix}.pdf`;
    saveFile(fn,new Blob([bytes],{type:'application/pdf'}),'PDF-filen laddas ner.');
  }catch(e){console.error(e);toast('PDF-filen kunde inte skapas. Försök igen.');}
}

/* ---------- toast ---------- */
function toast(t,withUndo){const el=$('#toast');clearTimeout(toastT);
  el.innerHTML=`<span>${esc(t)}</span>${withUndo&&hist.length?'<button id="toastUndo">Ångra</button>':''}`;el.hidden=false;
  toastT=setTimeout(()=>el.hidden=true,5500);}

/* ---------- händelser ---------- */
function setTab(t){tab=t;closePop();renderAll();window.scrollTo({top:0});}
$('#banner').addEventListener('click',e=>{if(e.target.closest('#bnUpdate'))updateSchedule();if(e.target.closest('#bnGuide'))openGuide();});
$('#modeSeg').addEventListener('click',e=>{const b=e.target.closest('button[data-mode]');if(b){mode=b.dataset.mode;closePop();renderSchema();}});
$('#wPrev').onclick=()=>{week=Math.max(0,week-1);renderSchema();};
$('#wNext').onclick=()=>{week=Math.min(M.WK-1,week+1);renderSchema();};
$('#mainNav').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b&&b.dataset.tab!==tab)setTab(b.dataset.tab);});
$('#btnPdf').onclick=openPdf;
$('#btnExcel').onclick=exportExcel;
$('#btnUndo').onclick=undo;
$('#toast').addEventListener('click',e=>{if(e.target.id==='toastUndo'){$('#toast').hidden=true;undo();}});
$('#status').addEventListener('click',e=>{
  if(e.target.closest('#btnStop')){stopSolve();return;}
  if(e.target.closest('#goFair')){mode='rattvisa';closePop();renderSchema();return;}
  if(e.target.closest('#sToggle')){todoOpen=!todoOpen;renderStatus();return;}
  const b=e.target.closest('button[data-k]');if(!b)return;const it=statusItems[+b.dataset.k];if(!it)return;
  if(it.p>=0)openPerson(it.p);else if(it.d>=0){mode='vecka';week=M.days[it.d].w;renderSchema();}
});
$('#schemaView').addEventListener('click',e=>{if(busy)return;
  const fc=e.target.closest('[data-fcohort]');if(fc){fairCohort=fc.dataset.fcohort;renderSchema();return;}
  const fs=e.target.closest('[data-fsort]');if(fs){const k=fs.dataset.fsort;if(fairSort===k)fairSortDir=-fairSortDir;else{fairSort=k;fairSortDir=k==='name'?1:-1;}renderSchema();return;}
  const fm=e.target.closest('[data-fme]');if(fm){fairMe=+fm.dataset.fme;renderSchema();const card=$('#fairMeCard');if(card)card.scrollIntoView({behavior:'smooth',block:'nearest'});return;}
  if(e.target.closest('[data-fmeclear]')){fairMe=-1;renderSchema();return;}
  const fmo=e.target.closest('#fairMeOpen');if(fmo){closePop();openPerson(+fmo.dataset.p);return;}
  const fd=e.target.closest('.fdot[data-p],.frbar[data-p]');if(fd){closePop();openPerson(+fd.dataset.p);return;}
  const ab=e.target.closest('[data-add]');if(ab){closePop();addPerson(ab.dataset.add);return;}
  const who=e.target.closest('.who');if(who){closePop();openPerson(+who.dataset.p);return;}
  const day=e.target.closest('[data-day]');if(day){closePop();openDay(+day.dataset.day,+day.dataset.g);return;}
  const c=e.target.closest('.cell,.c');if(c){e.stopPropagation();openDayPop(+c.dataset.p,+c.dataset.d,c);}
});
$('#schemaView').addEventListener('change',e=>{
  if(e.target.id==='fairMe'){fairMe=+e.target.value;renderSchema();}
});
$('#schemaView').addEventListener('input',e=>{
  if(e.target.id==='fairSearch'){fairQuery=e.target.value;const tb=$('#fairTbody');
    if(tb&&A){const curC=fairCohort==='all'?null:(A.fairSummary.cohorts||[]).find(c=>c.key===fairCohort);
      const pool=curC?curC.idxs.map(p=>A.persons[p]):A.persons.filter(x=>x.n);tb.innerHTML=fairTableRows(pool);}}
});
$('#schemaView').addEventListener('toggle',e=>{if(e.target.id==='fairDetails')fairDetailsOpen=e.target.open;},true);
$('#pop').addEventListener('click',e=>{e.stopPropagation();const b=e.target.closest('button[data-act]');if(b)popAction(b);});
$('#sheet').addEventListener('click',e=>{
  if(e.target.closest('#shClose')){closeSheet();return;}
  const pst=e.target.closest('[data-pstep]');if(pst){stepPerson(+pst.dataset.pstep);return;}
  if(e.target.closest('#shEdit')){const z=$('#shZone');if(z)z.scrollIntoView({behavior:'smooth',block:'start'});return;}
  const dn=e.target.closest('.dname');if(dn){openPerson(+dn.dataset.p);return;}
  const ds=e.target.closest('[data-dscope]');if(ds&&sheet&&sheet.kind==='day'){openDay(sheet.d,+ds.dataset.dscope);return;}
  const dst=e.target.closest('[data-dstep]');if(dst&&sheet&&sheet.kind==='day'){stepDay(+dst.dataset.dstep);return;}
  const cc=e.target.closest('.cc');if(cc&&!busy){e.stopPropagation();openDayPop(+cc.dataset.p,+cc.dataset.d,cc);return;}
  const db=e.target.closest('[data-del]');if(db){const id=db.dataset.del;
    if(delArm!==id){delArm=id;renderAll();return;}
    delArm=null;const x=S.staff.find(y=>y.id===id);closeSheet();
    edit(()=>{S.staff=S.staff.filter(y=>y.id!==id);delete S.locks[id];if(S.schedule)delete S.schedule[id];});
    toast(`${x?x.name:'Personen'} är borttagen`,true);return;}
  const prS=e.target.closest('[data-prscope]');if(prS&&sheet&&sheet.kind==='pdf'){printScope=prS.dataset.prscope;renderPdfSheet();return;}
  if(e.target.closest('#prGo')&&sheet&&sheet.kind==='pdf'){downloadPdf(printUnit,printScope,printGroup);return;}
});
$('#sheet').addEventListener('change',e=>{
  const el=e.target;
  if(el.id==='prUnit'&&sheet&&sheet.kind==='pdf'){printUnit=+el.value;printGroup=-1;renderPdfSheet();return;}
  if(el.id==='prGroup'&&sheet&&sheet.kind==='pdf'){printGroup=+el.value;renderPdfSheet();return;}
  const id=el.dataset.id,k=el.dataset.k;if(!id||!k)return;
  const x=S.staff.find(s=>s.id===id);if(!x)return;
  if(k==='name'){const v=el.value.replace(/\s+/g,' ').trim().slice(0,60);if(!v){el.value=x.name;toast('Namnet kan inte vara tomt.');return;}
    if(v===x.name)return;
    // namnbyte lägger inte om något och ritar inte om tabellen, så markören stannar där den är
    snapshot();x.name=v;el.value=v;S.example=false;persist();renderBanner();renderSchema();$('#btnUndo').disabled=false;
    $('#shName').textContent=v;$('#shAv').textContent=initials(v);return;}
  if(k==='pct')edit(()=>{x.pct=Math.max(5,Math.min(100,Math.round(num(el.value,x.pct))));});
  if(k==='group')edit(()=>{x.group=el.value;});
  if(k==='earliest'||k==='latest'){const raw=el.value.trim();const t=raw?parseTime(raw):null;
    if(raw&&!t){toast('Skriv tiden som till exempel 07:00, eller lämna tomt.');el.value=x[k]||'';return;}
    const e0=k==='earliest'?t:x.earliest,l0=k==='latest'?t:x.latest;
    if(e0&&l0&&hm(l0)<=hm(e0)){toast('Senast slut måste vara efter tidigast start.');el.value=x[k]||'';return;}
    edit(()=>{x[k]=t;});}
  if(k==='maxLen'){const raw=el.value.trim();const v=raw?num(raw,NaN):null;
    if(raw&&(!isFinite(v)||v<1||v>12)){toast('Skriv antal timmar, till exempel 6, eller lämna tomt.');el.value=x.maxLen?String(x.maxLen/60).replace('.',','):'';return;}
    edit(()=>{x.maxLen=v?Math.round(v*4)*15:null;});}
});
// En tid i kurvans lista och dess steg i diagrammet markeras tillsammans.
const cvMark=e=>{const r=e.type==='pointerleave'?null:e.target.closest('[data-cvi]'),i=r?r.dataset.cvi:null;
  document.querySelectorAll('#tab-regler [data-cvi]').forEach(x=>x.classList.toggle('hl',x.dataset.cvi===i));};
['pointerover','pointerleave','focusin'].forEach(k=>$('#tab-regler').addEventListener(k,cvMark));
$('#tab-regler').addEventListener('click',e=>{
  const st=S.settings,t=e.target;
  if(t.closest('#btnNew')){if(!M.P){toast('Lägg till personal först.');setTab('schema');return;}setTab('schema');solveFresh(true);return;}
  const acc=t.closest('[data-accent]');if(acc){edit(()=>{st.accent=acc.dataset.accent;},{stale:false});return;}
  const lend=t.closest('[data-lend]');if(lend){if(lend.dataset.lend!==st.rules.lend)edit(()=>{st.rules.lend=lend.dataset.lend;});return;}
  if(t.closest('#bkSave')){saveBackup();return;}
  if(t.closest('#bkOpen')){openBackup();return;}
  if(t.closest('#rsDemo')){loadState(defaults(),'Demodata är inlagd');return;}
  if(t.closest('#rsAll')){if(!resetArm){resetArm=true;renderRegler();return;}resetAll();return;}
  const b=t.closest('[data-weeks]');if(b){const w=+b.dataset.weeks;
    if(w!==st.weeks){edit(()=>{st.weeks=w;});toast(`Grundschemat är ${w} veckor. Uppdatera schemat för att lägga om det.`);}return;}
  const lb=t.closest('[data-longoff]');if(lb){const n=+lb.dataset.longoff;
    if(n!==(st.longOff||4)){if(edit(()=>{st.longOff=n;}))toast(`Långledigheten är ${n} dagar. Uppdatera schemat för att lägga om det.`);}return;}
  // bemanningskurvan: vilken som visas, och ändringar i den
  const cg=t.closest('[data-cvg]');if(cg){cvG=cg.dataset.cvg;renderRegler();return;}
  const cw=t.closest('[data-cvw]');if(cw){cvW=cw.dataset.cvw;renderRegler();return;}
  const cr=t.closest('[data-cvrm]');if(cr){edit(()=>{st.curves[cvG][cvW].splice(+cr.dataset.cvrm,1);});return;}
  const cd=t.closest('[data-cvd]');if(cd){const [i,d]=cd.dataset.cvd.split(':').map(Number),p=st.curves[cvG][cvW][i],v=Math.max(0,Math.min(30,p[1]+d));
    // fokus stannar på knappen, eller på antalet när knappen tar slut, så att man kan fortsätta med tangentbordet
    if(v!==p[1]&&edit(()=>{p[1]=v;})){const b=$(`[data-cvd="${cd.dataset.cvd}"]`);(b&&!b.disabled?b:$(`[data-cvn="${i}"]`)).focus();}return;}
  if(t.closest('#cvAdd')){const pts=st.curves[cvG][cvW],segs=curveSegs(pts,hm(st.day.start),hm(st.day.end));
    // ny tid mitt i det längsta intervallet, på en halvtimme, med samma antal som där
    const lg=segs.reduce((a,x)=>x.b-x.a>a.b-a.a?x:a,segs[0]),m0=Math.round((lg.a+lg.b)/60)*30;
    if(pts.some(x=>hm(x[0])===m0)||lg.b-lg.a<60){toast('Det finns ingen plats för en ny tid. Ändra en befintlig.');return;}
    edit(()=>{pts.push([fmtHM(m0),lg.need]);});return;}
  if(t.closest('#cvCopyW')){const to=cvW==='weekday'?'weekend':'weekday';edit(()=>{st.curves[cvG][to]=clone(st.curves[cvG][cvW]);});toast(`Kurvan är kopierad till ${to==='weekday'?'vardag':'helg'}`,true);return;}
  if(t.closest('#cvCopyU')){const u=st.units.find(u=>u.groups.some(g=>g.id===cvG));
    edit(()=>{u.groups.forEach(g=>{if(g.id!==cvG)st.curves[g.id][cvW]=clone(st.curves[cvG][cvW]);});});toast(`Kurvan gäller nu alla grupper i ${u.name}`,true);return;}
  if(t.closest('#uadd')){const ids=allIds(),uid=nextId('u',ids),gid=nextId('g',ids);
    edit(()=>{st.units.push({id:uid,name:'Ny avdelning',groups:[{id:gid,name:'Grupp 1'}]});st.curves[gid]=clone(DEFAULT_CURVE);});return;}
  const gadd=t.closest('[data-gadd]');if(gadd){const u=st.units[+gadd.dataset.gadd],gid=nextId('g',allIds());
    edit(()=>{u.groups.push({id:gid,name:'Grupp '+(u.groups.length+1)});st.curves[gid]=clone(st.curves[u.groups[0].id]||DEFAULT_CURVE);});return;}
  const urm=t.closest('[data-unrm]');if(urm){const u=st.units[+urm.dataset.unrm],ids=u.groups.map(g=>g.id);
    if(S.staff.some(x=>ids.includes(x.group))){toast(`Flytta eller ta bort personalen i ${u.name} först.`);return;}
    edit(()=>{st.units.splice(+urm.dataset.unrm,1);ids.forEach(g=>delete st.curves[g]);dropCodes(ids);});
    toast(`${u.name} är borttagen`,true);return;}
  const grm=t.closest('[data-grm]');if(grm){const [ui,gi]=grm.dataset.grm.split('.').map(Number),u=st.units[ui],g=u.groups[gi],to=u.groups.find(x=>x.id!==g.id);
    const n=S.staff.filter(x=>x.group===g.id).length;
    edit(()=>{S.staff.forEach(x=>{if(x.group===g.id)x.group=to.id;});u.groups.splice(gi,1);delete st.curves[g.id];dropCodes([g.id]);});
    toast(`${g.name} är borttagen${n?`. ${n} personer flyttades till ${to.name}`:''}`,true);return;}
});
$('#tab-regler').addEventListener('change',e=>{
  const el=e.target,st=S.settings;
  if(el.id==='st-fullTime'){const v=num(el.value,NaN);if(!isFinite(v)||v<20||v>45){toast('Heltid ska vara mellan 20 och 45 timmar per vecka.');el.value=String(st.fullTime).replace('.',',');return;}
    edit(()=>{st.fullTime=Math.round(v*4)/4;});return;}
  if(el.id==='st-org'){const v=el.value.replace(/\s+/g,' ').trim().slice(0,60);if(v===st.orgName)return;edit(()=>{st.orgName=v;},{stale:false});return;}
  if(el.id==='st-d0'||el.id==='st-d1'){const k=el.id==='st-d0'?'start':'end',tm=parseTime(el.value);
    const nx=Object.assign({},st.day,{[k]:tm});
    if(!tm||(k==='start'&&tm==='24:00')){toast('Skriv tiden som till exempel 06:45.');el.value=st.day[k];return;}
    if(hm(nx.start)<300){toast('Arbetsdagen kan börja tidigast 05:00. Nattpass finns inte.');el.value=st.day[k];return;}
    if(hm(nx.end)-hm(nx.start)<180){toast('Arbetsdagen måste vara minst tre timmar.');el.value=st.day[k];return;}
    edit(()=>{st.day[k]=tm;});return;}
  if(el.id==='st-smin'||el.id==='st-smax'){const k=el.id==='st-smin'?'min':'max',v=num(el.value,NaN);
    if(!isFinite(v)||v<2||v>12){toast('Skriv antal timmar mellan 2 och 12, till exempel 9,5.');el.value=fmtH(st.shift[k]/60);return;}
    const mins=Math.round(v*4)*15;if(k==='min'&&mins>st.shift.max||k==='max'&&mins<st.shift.min){toast('Kortaste pass kan inte vara längre än längsta pass.');el.value=fmtH(st.shift[k]/60);return;}
    edit(()=>{st.shift[k]=mins;});return;}
  if(el.dataset.cvt!==undefined){const i=+el.dataset.cvt,pts=st.curves[cvG][cvW],tm=parseTime(el.value),m0=tm?hm(tm):NaN;
    if(!tm||m0<hm(st.day.start)||m0>=hm(st.day.end)){toast(`Skriv en tid mellan ${st.day.start} och ${st.day.end}.`);el.value=pts[i][0];return;}
    if(pts.some((x,j)=>j!==i&&hm(x[0])===m0)){toast(`${tm} finns redan i kurvan.`);el.value=pts[i][0];return;}
    edit(()=>{pts[i][0]=tm;});return;}
  if(el.dataset.cvn!==undefined){const i=+el.dataset.cvn,pts=st.curves[cvG][cvW],v=Math.round(num(el.value,NaN));
    if(!isFinite(v)||v<0||v>30){toast('Skriv ett antal mellan 0 och 30.');el.value=pts[i][1];return;}
    edit(()=>{pts[i][1]=v;});return;}
  if(el.dataset.rule){const k=el.dataset.rule,[lo,hi,step]=RULE_LIMITS[k],raw=num(el.value,NaN),v=Math.round(raw/step)*step;
    if(!isFinite(raw)||v<lo||v>hi){toast(`Skriv ett tal mellan ${fmtH(lo)} och ${fmtH(hi)}.`);el.value=fmtH(st.rules[k]);return;}
    edit(()=>{st.rules[k]=v;});return;}
  if(el.dataset.un!==undefined){const u=st.units[+el.dataset.un],v=el.value.replace(/\s+/g,' ').trim().slice(0,30);if(!v){el.value=u.name;return;}
    edit(()=>{u.name=v;},{stale:false});return;}
  if(el.dataset.gn){const [ui,gi]=el.dataset.gn.split('.').map(Number),g=st.units[ui].groups[gi],v=el.value.replace(/\s+/g,' ').trim().slice(0,20);if(!v){el.value=g.name;return;}
    edit(()=>{g.name=v;},{stale:false});return;}
});
$('#tab-welcome').addEventListener('click',e=>{const t=e.target;
  if(t.closest('#wDemo')){loadState(defaults());return;}
  if(t.closest('#wGuide')){openGuide();return;}
  if(t.closest('#wOpen')){openBackup();return;}
  if(t.closest('#gCancel')){guide=null;if(S.savedAt||S.schedule){welcome='';setTab('schema');}else{welcome='start';renderAll();}return;}
  if(t.closest('#guAdd')){guide.units.push({name:'Avdelning '+(guide.units.length+1),groups:'Grupp 1'});renderWelcome();return;}
  const rm=t.closest('[data-gurm]');if(rm){guide.units.splice(+rm.dataset.gurm,1);renderWelcome();return;}
  if(t.closest('#gCreate'))createFromGuide();});
$('#tab-welcome').addEventListener('input',e=>{const el=e.target;if(!guide)return;
  if(el.id==='gName')guide.name=el.value;
  if(el.dataset.gu!==undefined)guide.units[+el.dataset.gu][el.dataset.f]=el.value;
  if(el.id==='gStaff')guide.staff=el.value;
  if(el.id==='gStaff'||el.dataset.f==='groups'){const i=$('#gStaffInfo');if(i)i.textContent=guideStaffInfo();}});
$('#scrim').onclick=closeSheet;
document.addEventListener('click',e=>{if(!$('#pop').hidden&&!e.target.closest('#pop'))closePop();
  if(resetArm&&!e.target.closest('#rsAll')){resetArm=false;if(tab==='regler')renderRegler();}
  if(delArm&&!e.target.closest('[data-del]')){delArm=null;const p=sheet&&sheet.kind==='person'?M.staff.findIndex(x=>x.id===sheet.id):-1;if(p>=0)openPerson(p,true);}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('#pop').hidden)closePop();else closeSheet();}
  // pil upp och ner byter person på personens sida, utom när man skriver i ett fält eller har en meny öppen
  if((e.key==='ArrowUp'||e.key==='ArrowDown')&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&!e.shiftKey&&sheet&&sheet.kind==='person'&&$('#pop').hidden
    &&!/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)){e.preventDefault();stepPerson(e.key==='ArrowUp'?-1:1);}
  if((e.key==='ArrowLeft'||e.key==='ArrowRight')&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&!e.shiftKey&&sheet&&sheet.kind==='day'&&$('#pop').hidden
    &&!/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)){e.preventDefault();stepDay(e.key==='ArrowLeft'?-1:1);}
  if((e.metaKey||e.ctrlKey)&&e.key==='z'&&!/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)){e.preventDefault();undo();}});
window.addEventListener('resize',closePop);

/* ---------- start ---------- */
(function start(){
  try{
    if(welcome){tab='welcome';M=buildModel(S);computeAll();A=analyze();renderAll();return;}
    if(S.schedule&&Object.keys(S.schedule).length){refresh();}
    else{M=buildModel(S);computeAll();A=analyze();busy=true;renderAll();busy=false;if(S.staff.length)solveFresh(false);else renderAll();}
  }catch(e){console.error(e);S=defaults();M=buildModel(S);computeAll();A=analyze();renderAll();solveFresh(false);}
})();
