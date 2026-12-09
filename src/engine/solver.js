/* ================= Huvudorkestrering: Avdelningsvis 3-faslösare =================
   Löser en avdelning i taget (eller per grupp vid lend==='aldrig'), både för ny läggning
   och för snabb lokal anpassning (adjust) som lämnar övriga avdelningar helt orörda. */
import { normalize } from './constants.js';
import { M, buildModel, warmStart, tokenOfShift } from './model.js';
import { evalPerson, computeCohortTargets, evalBurden } from './fairness.js';
import { runPhase1DP } from './dp.js';
import { createUnitContext, runPhase2Search } from './search.js';
import { assignExactTimingsForUnit, polishFairnessUnit } from './timing.js';

function unitQualityScore(m,uPersons,uGroups){
  let hard=0,wdGap=0,weGap=0,hrsMiss=0,quick=0,midN=0,singles=0,away=0,friOff=0;
  for(const p of uPersons){
    const out=[],s=evalPerson(p,out);
    out.forEach(i=>{if(i.sev==='hard')hard++;});
    if(!s.hoursOk)hrsMiss++;
    quick+=s.quick;midN+=(s.n-s.edgeN);singles+=s.singles;away+=s.away;friOff+=s.friOff;
  }
  for(let d=0;d<m.N;d++)for(const g of uGroups){
    const b=(d*m.nG+g)*m.K,we=m.days[d].we;
    for(let k=0;k<m.K;k++){const x=m.need[b+k]-m.cnt[b+k];if(x>0){if(we)weGap+=x*m.sh.kLen[k];else wdGap+=x*m.sh.kLen[k];}}
  }
  // Beräkna rättvisebalans inom avdelningen med enade evalBurden()
  const byPct=new Map();
  for(const p of uPersons){const s=evalPerson(p);if(!s.n)continue;const o=Object.assign({p,pct:m.staff[p].pct,canEve:m.shareE[p]>0},s);(byPct.get(o.pct)||byPct.set(o.pct,[]).get(o.pct)).push(o);}
  let bSq=0;
  byPct.forEach(ls=>{if(ls.length<2)return;const t=computeCohortTargets(ls);ls.forEach(s=>{const {burden}=evalBurden(s,t,s.canEve);bSq+=burden*burden;});});
  return {hard,score:hard*1e7+wdGap*50+hrsMiss*8000+weGap*2+friOff*800+quick*400+midN*60+bSq*120+singles*8+away*(m.rules.lend==='fritt'?1:25)};
}

/* Löser en enskild avdelning (ui) komplett genom Fas 1 (DP) -> Fas 2 (Kantbaserad) -> Fas 3 (Exakt tid) -> Polering. */
function solveUnit(S,ui,opts){
  opts=opts||{};
  const m=buildModel(S);
  const uGroups=m.U[ui].groups;
  const uPersons=[];for(let p=0;p<m.P;p++)if(m.unit[p]===ui)uPersons.push(p);
  if(!uPersons.length)return {ui,rows:{},hard:0,score:0};

  const isAdjust=opts.kind==='adjust'&&!!opts.prev;
  const seed=opts.seed||11;
  const baseIters=opts.iters||(isAdjust?80000:S.settings.iterations||1000000);
  const splits=m.rules.lend==='aldrig'
    ?uGroups.map(g=>({gs:[g],ps:uPersons.filter(p=>m.home[p]===g)}))
    :[{gs:uGroups,ps:uPersons}];

  const skelKind=new Int8Array(m.P*m.N);
  const skelGrp=new Int16Array(m.P*m.N).fill(-1);

  // Vid adjust: läs in befintligt schema som varm start för den redigerade avdelningen
  if(isAdjust){
    warmStart(opts.prev);
    for(const p of uPersons){
      for(let d=0;d<m.N;d++){
        const v=m.row[p][d];
        if(v>=0){skelKind[p*m.N+d]=tokenOfShift(m,v);skelGrp[p*m.N+d]=m.grp[p*m.N+d];}
      }
    }
  }

  splits.forEach((sp,si)=>{
    if(!sp.ps.length)return;
    const gLocal=new Int16Array(m.nG).fill(-1);sp.gs.forEach((g,i)=>gLocal[g]=i);
    let warm=null;
    if(isAdjust){
      warm={
        kind:sp.ps.map(p=>{const a=new Int8Array(m.N);for(let d=0;d<m.N;d++)a[d]=skelKind[p*m.N+d];return a;}),
        grp:sp.ps.map(p=>{const a=new Int8Array(m.N).fill(-1);for(let d=0;d<m.N;d++)if(skelKind[p*m.N+d]>0)a[d]=gLocal[skelGrp[p*m.N+d]];return a;})
      };
    }
    const ctx=createUnitContext(m,sp.ps,sp.gs,warm,isAdjust?m.w.stab:0);
    if(!isAdjust)runPhase1DP(ctx);
    const scale=Math.max(.25,(sp.ps.length*m.N)/(28*28));
    const it=Math.round(baseIters*scale);
    runPhase2Search(ctx,it,seed+ui*97+si*31,{
      shouldStop:opts.shouldStop,
      onProgress:opts.onProgress?(f=>opts.onProgress((si+f)/splits.length)):null
    });
    sp.ps.forEach((p,pi)=>{
      for(let d=0;d<m.N;d++){
        skelKind[p*m.N+d]=ctx.kind[pi][d];
        skelGrp[p*m.N+d]=ctx.grp[pi][d]>=0?sp.gs[ctx.grp[pi][d]]:-1;
      }
    });
  });

  assignExactTimingsForUnit(m,uPersons,uGroups,skelKind,skelGrp,isAdjust);
  if(!isAdjust)polishFairnessUnit(m,uPersons);

  const q=unitQualityScore(m,uPersons,uGroups);
  const rows={};
  for(const p of uPersons){
    const o={};
    for(let d=0;d<m.N;d++){const v=m.row[p][d];if(v>=0)o[d]=m.sh.V[v].code+'@'+m.G[m.grp[p*m.N+d]].id;}
    rows[m.staff[p].id]=o;
  }
  return {ui,rows,hard:q.hard,score:q.score};
}

/* Löser hela verksamheten (alla avdelningar oberoende) synkront — används av tester och reserv på huvudtråden. */
function solve(S,opts){
  opts=opts||{};
  const Sn=normalize(S);
  const seed=opts.seed||11;
  const starts=opts.starts||1;
  buildModel(Sn);
  const nU=M.U.length;
  const merged={};
  for(let ui=0;ui<nU;ui++){
    let best=null;
    for(let k=0;k<starts;k++){
      const r=solveUnit(Sn,ui,Object.assign({},opts,{
        seed:(seed+k*7919+ui*131)>>>0,
        onProgress:opts.onProgress?(f=>opts.onProgress(((ui*starts+k)+f)/(nU*starts))):null
      }));
      if(!best||r.hard<best.hard||(r.hard===best.hard&&r.score<best.score))best=r;
    }
    Object.assign(merged,best.rows);
  }
  buildModel(Sn);warmStart(merged);
  M.total=0;
  return merged;
}

/* Bakåtkompatibel hjälpmetod som uppdaterar M.total efter warmStart(). */
function computeAll(){if(!M)return;M.total=0;for(let ui=0;ui<M.U.length;ui++){const ps=[];for(let p=0;p<M.P;p++)if(M.unit[p]===ui)ps.push(p);M.total+=unitQualityScore(M,ps,M.U[ui].groups).score;}}

export { unitQualityScore, solveUnit, solve, computeAll };
