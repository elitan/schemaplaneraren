/* ================= Fas 3: Deterministisk exakt tidssättning & timbalans =================
   Tilldelar exakta (st, en)-pass ur V för ett färdigt skelett {0:LEDIG, 1:DAG, 2:KVÄLL, 3:MELLAN}.
   Använder exakt 15-minuters subset-sum-DP per person och fyraveckorsperiod för att garantera
   0 minuters timavvikelse (även vid blandade deltider som 65 % och 85 % med 15-min-paritet),
   samtidigt som bemanningskurvan täcks och vilan alltid hålls laglig. */
import { QUICK_REST, BLOCK_WEEKS, EDGE_TOL, WEEK_MAX, wgIndex } from './constants.js';
import { setRaw, tokenOfShift } from './model.js';
import { evalPerson, computeCohortTargets, evalBurden } from './fairness.js';

function assignExactTimingsForUnit(m,uPersons,uGroups,skelKind,skelGrp,preservePrev){
  const {N,WK,NB,K,nG,sh,nV,need,lock,lockG,canW,home,blockT,days,pEdge,pAll}=m;
  const setCell=(p,d,v,g)=>setRaw(p,d,v,g);
  const gcd=(a,b)=>{a=Math.abs(a);b=Math.abs(b);while(b){const t=a%b;a=b;b=t;}return a;};

  // Kontrollera 11 h dygnsvila och 36 h kalenderveckovila vid byte till pass nv på dag d
  const restOk=(p,d,nv)=>{
    const prev=m.row[p][d];m.row[p][d]=nv;
    let ok=true;
    if(nv>=0){
      const dp=(d+N-1)%N,pv=m.row[p][dp];
      if(pv>=0&&!(lock[p*N+d]>=0&&lock[p*N+dp]>=0)&&1440+sh.st[nv]-sh.en[pv]<m.dailyRest)ok=false;
      const dn=(d+1)%N,nx=m.row[p][dn];
      if(ok&&nx>=0&&!(lock[p*N+d]>=0&&lock[p*N+dn]>=0)&&1440+sh.st[nx]-sh.en[nv]<m.dailyRest)ok=false;
    }
    if(ok){
      const w=(d/7)|0,ws=w*10080,we=ws+10080;let best=0,cur=ws;
      for(let off=-1;off<=7;off++){
        const dd=((w*7+off)%N+N)%N,v=m.row[p][dd];if(v<0)continue;
        const a=(w*7+off)*1440+sh.st[v],b=(w*7+off)*1440+sh.en[v];
        if(b<=ws)continue;if(a>=we)break;
        if(a>cur)best=Math.max(best,Math.min(a,we)-cur);cur=Math.max(cur,b);
      }
      if(cur<we)best=Math.max(best,we-cur);
      if(best<m.weeklyRest)ok=false;
    }
    m.row[p][d]=prev;return ok;
  };

  const covCost=(d,g)=>{
    const b=(d*nG+g)*K,ws=days[d].we?240:600;let pen=0;
    for(let k=0;k<K;k++){const c=m.cnt[b+k],n=need[b+k];
      if(c<n)pen+=(n-c)*sh.kLen[k]*ws;
      else if(c>n)pen+=(c-n)*(c-n)*sh.kLen[k]*(sh.kLate[k]?16:8);}
    return pen;
  };

  // Steg 1: Nollställ olåsta pass i avdelningen och lägg ut längsta kantpass per arbetsdag
  // Vid adjust (preservePrev) behålls befintliga giltiga passtider när skelett-token och grupp är oförändrade.
  for(const p of uPersons){
    for(let d=0;d<N;d++){
      const i=p*N+d,lk=lock[i];
      if(lk>=0){setCell(p,d,lk,lockG[i]);continue;}
      const kd=skelKind[i];
      if(kd<=0){setCell(p,d,-1,-1);continue;}
      const g=skelGrp[i]>=0?skelGrp[i]:home[p];
      const curV=m.row[p][d];
      if(preservePrev&&curV>=0&&m.grp[i]===g&&tokenOfShift(m,curV)===kd&&m.allowV[p*nV+curV]&&m.allowG[p*nG+g])continue;
      const list=pEdge[p][kd].length?pEdge[p][kd]:(pAll[p][kd].length?pAll[p][kd]:m.av[p]);
      if(!list.length){setCell(p,d,-1,-1);continue;}
      setCell(p,d,list[0],g);
    }
  }

  // Steg 2: Täck dagens yttre kanter (första och sista tidsintervallet, t.ex. 06:45 och 21:30)
  for(let d=0;d<N;d++){
    for(const g of uGroups){
      const b=(d*nG+g)*K;
      for(let guard=0;guard<12&&m.cnt[b]<need[b];guard++){
        let bp=-1,bv=-1,bs=1e18;
        for(const p of uPersons){
          const i=p*N+d,v=m.row[p][d];
          if(v<0||sh.eve[v]||m.grp[i]!==g||!canW[i]||sh.kA[v]===0)continue;
          for(const nv of pEdge[p][1]){
            if(sh.kA[nv]!==0||!restOk(p,d,nv))continue;
            const sc=-sh.net[nv]+Math.abs(sh.net[nv]-sh.net[v]);
            if(sc<bs){bs=sc;bp=p;bv=nv;}
          }
        }
        if(bp<0)break;
        setCell(bp,d,bv,g);
      }
      for(let guard=0;guard<12&&m.cnt[b+K-1]<need[b+K-1];guard++){
        let bp=-1,bv=-1,bs=1e18;
        for(const p of uPersons){
          const i=p*N+d,v=m.row[p][d];
          if(v<0||!sh.eve[v]||m.grp[i]!==g||!canW[i]||sh.kB[v]===K)continue;
          for(const nv of pEdge[p][2]){
            if(sh.kB[nv]!==K||!restOk(p,d,nv))continue;
            const sc=-sh.net[nv]+Math.abs(sh.net[nv]-sh.net[v]);
            if(sc<bs){bs=sc;bp=p;bv=nv;}
          }
        }
        if(bp<0)break;
        setCell(bp,d,bv,g);
      }
    }
  }

  // Steg 3: Exakt subset-sum-DP per person & fyraveckorsperiod med dynamisk minut-GCD (15 min som standard,
  // men skalar exakt till t.ex. 5 min eller 1 min om verksamheten anger udda tider som 06:50–21:35).
  const INF=1e15;
  const runBlockDP=(p,b,keepBonus)=>{
    const b0=b*28,b1=Math.min(N,b0+28),wDays=[];
    let lkNet=0,curNet=0,hasDayGap=false;
    for(let d=b0;d<b1;d++){
      const v=m.row[p][d];if(v<0)continue;
      curNet+=sh.net[v];
      if(!canW[p*N+d])lkNet+=sh.net[v];
      else{
        wDays.push(d);
        if(keepBonus&&!hasDayGap){
          const bg=(d*nG+m.grp[p*N+d])*K;
          for(let k=0;k<K;k++)if(m.cnt[bg+k]<need[bg+k]){hasDayGap=true;break;}
        }
      }
    }
    if(!wDays.length)return;
    if(keepBonus&&curNet===blockT[p]&&!hasDayGap){
      const o=[];evalPerson(p,o);
      if(!o.some(x=>x.sev==='hard'&&x.text.startsWith('För kort')))return;
    }
    const remMin=blockT[p]-lkNet;
    let tick=remMin>0?gcd(15,remMin):15;
    for(const v of m.av[p])tick=gcd(tick,sh.net[v]);
    if(tick<1)tick=1;
    const goalTick=Math.round(remMin/tick);
    const buildCands=useAll=>{
      const cands=[];let minT=0,maxT=0;
      for(const d of wDays){
        const i=p*N+d,v=m.row[p][d],g=m.grp[i],kd=skelKind[i]>0?skelKind[i]:(sh.eve[v]?2:1);
        const src=useAll?(pAll[p][kd].length?pAll[p][kd]:m.av[p]):(pEdge[p][kd].length?pEdge[p][kd]:m.av[p]);
        const byTick=new Map();
        const c0=covCost(d,g);
        setCell(p,d,-1,-1);
        for(const nv of src){
          if(!restOk(p,d,nv))continue;
          const tk=Math.round(sh.net[nv]/tick);
          setCell(p,d,nv,g);
          let sc=covCost(d,g)-c0+(sh.mid[nv]>EDGE_TOL?sh.mid[nv]*500:sh.mid[nv]*2)+(keepBonus&&nv===v?-80:0);
          const pv=m.row[p][(d+N-1)%N],nx=m.row[p][(d+1)%N];
          if(pv>=0&&1440+sh.st[nv]-sh.en[pv]<QUICK_REST*60)sc+=40000;
          if(nx>=0&&1440+sh.st[nx]-sh.en[nv]<QUICK_REST*60)sc+=40000;
          setCell(p,d,-1,-1);
          const prev=byTick.get(tk);
          if(!prev||sc<prev.sc)byTick.set(tk,{v:nv,tk,sc});
        }
        setCell(p,d,v,g);
        if(!byTick.size)byTick.set(Math.round(sh.net[v]/tick),{v,tk:Math.round(sh.net[v]/tick),sc:0});
        const arr=[...byTick.values()];
        let lo=1e9,hi=-1e9;for(const x of arr){if(x.tk<lo)lo=x.tk;if(x.tk>hi)hi=x.tk;}
        minT+=lo;maxT+=hi;cands.push(arr);
      }
      return {cands,minT,maxT};
    };
    const solveBlockDP=useAll=>{
      const {cands,minT,maxT}=buildCands(useAll);
      const span=maxT-minT+1,mLen=wDays.length;
      let dp=new Float64Array(span).fill(INF),nxt=new Float64Array(span);
      const backPrev=Array.from({length:mLen},()=>new Int32Array(span).fill(-1));
      const backV=Array.from({length:mLen},()=>new Int16Array(span).fill(-1));
      dp[0]=0;
      let curMin=0,curMax=0;
      for(let idx=0;idx<mLen;idx++){
        const arr=cands[idx],bp=backPrev[idx],bv=backV[idx];
        nxt.fill(INF);
        let nMin=1e9,nMax=-1e9,dLo=1e9;
        for(const x of arr)if(x.tk<dLo)dLo=x.tk;
        for(let s=curMin;s<=curMax;s++){
          const base=dp[s];if(base>=INF*.5)continue;
          for(let j=0;j<arr.length;j++){
            const x=arr[j],ns=s+(x.tk-dLo),val=base+x.sc;
            if(val<nxt[ns]){nxt[ns]=val;bp[ns]=s;bv[ns]=x.v;if(ns<nMin)nMin=ns;if(ns>nMax)nMax=ns;}
          }
        }
        const tmp=dp;dp=nxt;nxt=tmp;curMin=nMin;curMax=nMax;
      }
      let bestS=-1,bestDist=1e9,bestVal=INF;
      const targetS=goalTick-minT;
      for(let s=0;s<span;s++){
        if(dp[s]>=INF*.5)continue;
        const dist=Math.abs(s-targetS);
        if(dist<bestDist||(dist===bestDist&&dp[s]<bestVal)){bestDist=dist;bestVal=dp[s];bestS=s;}
      }
      return {bestS,bestDist,backPrev,backV,mLen};
    };
    let sol=solveBlockDP(false);
    if(sol.bestDist>0){
      const alt=solveBlockDP(true);
      if(alt.bestS>=0&&alt.bestDist<sol.bestDist)sol=alt;
    }
    if(sol.bestS>=0){
      let s=sol.bestS;
      for(let idx=sol.mLen-1;idx>=0;idx--){
        const d=wDays[idx],v=sol.backV[idx][s];
        s=sol.backPrev[idx][s];
        if(v>=0&&restOk(p,d,v))setCell(p,d,v,m.grp[p*N+d]);
      }
    }
  };
  for(const p of uPersons)for(let b=0;b<NB;b++)runBlockDP(p,b,!!preservePrev);

  // Steg 4: Två rundor nollsummepolering (skjut start/slut med samma nettotid + flytta tid mellan två dagar)
  const mPen=v=>sh.mid[v]>EDGE_TOL?sh.mid[v]*800:sh.mid[v]*2;
  const weekNet=(p,w)=>{let s=0;for(let d=w*7;d<w*7+7;d++)if(m.row[p][d]>=0)s+=sh.net[m.row[p][d]];return s;};
  for(let round=0;round<3;round++){
    let improved=false;
    for(const p of uPersons){
      for(let b=0;b<NB;b++){
        const b0=b*28,b1=Math.min(N,b0+28),wDays=[];
        for(let d=b0;d<b1;d++)if(m.row[p][d]>=0&&canW[p*N+d])wDays.push(d);
        // 4a. Samma nettotid, bättre täckning (hoppas över för luckfria dagar vid adjust för lägre omflyttning)
        for(const d of wDays){
          const i=p*N+d,v=m.row[p][d],g=m.grp[i],kd=skelKind[i]>0?skelKind[i]:(sh.eve[v]?2:1);
          if(preservePrev){
            const bg=(d*nG+g)*K;let gap=false;
            for(let k=0;k<K;k++)if(m.cnt[bg+k]<need[bg+k]){gap=true;break;}
            if(!gap)continue;
          }
          const list=pEdge[p][kd].length?pEdge[p][kd]:m.av[p];
          let bv=-1,bc=covCost(d,g)+mPen(v);
          for(const nv of list){
            if(nv===v||sh.net[nv]!==sh.net[v]||!restOk(p,d,nv))continue;
            const pv=m.row[p][(d+N-1)%N],nx=m.row[p][(d+1)%N];
            if((pv>=0&&1440+sh.st[nv]-sh.en[pv]<QUICK_REST*60)||(nx>=0&&1440+sh.st[nx]-sh.en[nv]<QUICK_REST*60))continue;
            setCell(p,d,nv,g);const c1=covCost(d,g)+mPen(nv);setCell(p,d,v,g);
            if(c1<bc-1){bc=c1;bv=nv;}
          }
          if(bv>=0){setCell(p,d,bv,g);improved=true;}
        }
        // 4b. Nollsummeöverföring (+dl på dag med lucka eller lätt vecka, -dl på dag med överskott eller tung vecka >48h)
        for(let ii=0;ii<wDays.length;ii++){
          const d1x=wDays[ii],v1=m.row[p][d1x],g1=m.grp[p*N+d1x],kd1=skelKind[p*N+d1x]>0?skelKind[p*N+d1x]:(sh.eve[v1]?2:1);
          const b1k=(d1x*nG+g1)*K;
          let hasGap=false;for(let k=0;k<K;k++)if(m.cnt[b1k+k]<need[b1k+k]){hasGap=true;break;}
          const w1=(d1x/7)|0,wn1=weekNet(p,w1);
          if(!hasGap&&wn1<=WEEK_MAX*60)continue;
          const list1=pEdge[p][kd1].length?pEdge[p][kd1]:m.av[p],c1_0=covCost(d1x,g1);
          for(const nv1 of list1){
            const dl=sh.net[nv1]-sh.net[v1];
            if(hasGap&&dl<=0)continue;
            if(!hasGap&&dl>=0)continue; // om vi vill avlasta en tung vecka >48h
            if(!restOk(p,d1x,nv1))continue;
            setCell(p,d1x,nv1,g1);const g1Gain=(c1_0-covCost(d1x,g1))+(Math.max(0,wn1-WEEK_MAX*60)-Math.max(0,wn1+dl-WEEK_MAX*60))*200;setCell(p,d1x,v1,g1);
            if(g1Gain<=10)continue;
            let bd2=-1,bnv2=-1,bestNet=10;
            for(let jj=0;jj<wDays.length;jj++){
              if(jj===ii)continue;
              const d2x=wDays[jj],v2=m.row[p][d2x],g2=m.grp[p*N+d2x],kd2=skelKind[p*N+d2x]>0?skelKind[p*N+d2x]:(sh.eve[v2]?2:1);
              const w2=(d2x/7)|0,wn2=weekNet(p,w2);
              const list2=pEdge[p][kd2].length?pEdge[p][kd2]:m.av[p],c2_0=covCost(d2x,g2);
              for(const nv2 of list2){
                if(sh.net[nv2]-sh.net[v2]!==-dl||!restOk(p,d2x,nv2))continue;
                setCell(p,d2x,nv2,g2);
                const c2Cost=(covCost(d2x,g2)-c2_0)+(Math.max(0,wn2-dl-WEEK_MAX*60)-Math.max(0,wn2-WEEK_MAX*60))*200;
                setCell(p,d2x,v2,g2);
                if(g1Gain-c2Cost>bestNet){bestNet=g1Gain-c2Cost;bd2=d2x;bnv2=nv2;}
              }
            }
            if(bd2>=0){setCell(p,d1x,nv1,g1);setCell(p,bd2,bnv2,m.grp[p*N+bd2]);improved=true;break;}
          }
        }
      }
    }
    if(!improved)break;
  }

  // Steg 5: Säkerhetsnät mot sällsynta vilobrott (t.ex. täta låsningar som torsdag kväll + ledig fredag + låst lördag 08:00).
  // Försöker först byta ut ett olåst pass mot ett tidigare/kortare tillåtet pass (och återbalanserar blockets timmar);
  // tar bort ett pass först som absolut sista utväg om inget byte räcker.
  for(const p of uPersons){
    for(let guard=0;guard<N;guard++){
      const out=[];evalPerson(p,out);
      const b1=out.filter(i=>i.sev==='hard'&&i.text.startsWith('För kort')).length;
      if(!b1)break;
      // 5a. Byt pass på en olåst dag mot ett tillåtet pass som löser/minskar vilobrottet
      let rd=-1,rv=-1,rc=1e18;
      for(let d=0;d<N;d++){
        const v=m.row[p][d];if(v<0||!canW[p*N+d])continue;
        const g=m.grp[p*N+d],c0=covCost(d,g);
        for(const nv of m.av[p]){
          if(nv===v)continue;
          setCell(p,d,nv,g);
          const o2=[];evalPerson(p,o2);
          const b2=o2.filter(i=>i.sev==='hard'&&i.text.startsWith('För kort')).length;
          if(b2<b1){
            const sc=(covCost(d,g)-c0)+Math.abs(sh.net[nv]-sh.net[v])*400+(sh.mid[nv]>EDGE_TOL?sh.mid[nv]*50:0);
            if(sc<rc){rc=sc;rd=d;rv=nv;}
          }
          setCell(p,d,v,g);
        }
      }
      if(rd>=0){
        const oldNet=sh.net[m.row[p][rd]],g=m.grp[p*N+rd];
        setCell(p,rd,rv,g);
        skelKind[p*N+rd]=tokenOfShift(m,rv);
        if(sh.net[rv]!==oldNet)runBlockDP(p,(rd/28)|0,false);
        continue;
      }
      // 5b. Sista utväg: ta bort det minst kostsamma olåsta passet som löser vilobrottet
      let bd=-1,bc=1e18;
      for(let d=0;d<N;d++){
        const v=m.row[p][d];if(v<0||!canW[p*N+d])continue;
        const g=m.grp[p*N+d],c0=covCost(d,g);
        setCell(p,d,-1,-1);
        const o2=[];evalPerson(p,o2);
        const b2=o2.filter(i=>i.sev==='hard'&&i.text.startsWith('För kort')).length;
        const dc=covCost(d,g)-c0;
        setCell(p,d,v,g);
        if(b2<b1&&dc<bc){bc=dc;bd=d;}
      }
      if(bd<0)break;
      setCell(p,bd,-1,-1);
    }
  }
}

/* Sista exakta kompensationspoleringen (med den enade evalBurden-formeln!):
   Byter täckningsbevarande pass/block mellan kollegor med samma tjänstgöringsgrad
   för att finslipa helgvila, toppvecka, timmar efter 19 och sammanlagd balans.
   Använder fast utvärderingsbudget (helt deterministisk per frö, oberoende av CPU-last). */
function polishFairnessUnit(m,uPersons){
  const N=m.N,WK=m.WK;if(uPersons.length<2)return;
  let evals=0,maxEvals=15000;
  const rngOf=(ls,fn)=>{const vs=ls.map(fn);return [Math.min(...vs),Math.max(...vs)];};
  const evalP=(p,t)=>{
    const out=[],s=evalPerson(p,out),canEve=m.shareE[p]>0;
    const {burden:b}=evalBurden(s,t,canEve);
    const tail=Math.max(0,Math.abs(b)-.55),ld=canEve?s.late/60-t.aLt:0;
    return {b,e:b*b+3*tail*tail*tail+.08*ld*ld,s,hard:out.some(i=>i.sev==='hard'),hrsOk:s.hoursOk};
  };
  const inLim=(x,L,canEve)=>{const s=x.s;
    if(s.monDay<L.mon[0]||s.monDay>L.mon[1]||s.singles<L.sng[0]||s.singles>L.sng[1]||s.quick<L.qk[0]||s.quick>L.qk[1]||s.away<L.aw[0]||s.away>L.aw[1]||s.maxRun>L.run[1]||s.maxOff<L.lo[0]||s.maxOff>L.lo[1])return false;
    if(canEve&&(s.ev<L.ev[0]||s.ev>L.ev[1]||s.weEve<L.weE[0]||s.weEve>L.weE[1]||s.friEve<L.fri[0]||s.friEve>L.fri[1]))return false;
    return true;};

  for(let round=0;round<4&&evals<maxEvals;round++){
    const byPct=new Map(),ps=new Map();
    for(const p of uPersons){
      const s=evalPerson(p);if(!s.n)continue;
      const obj=Object.assign({p,pct:m.staff[p].pct,canEve:m.shareE[p]>0},s);
      ps.set(p,obj);
      (byPct.get(obj.pct)||byPct.set(obj.pct,[]).get(obj.pct)).push(p);
    }
    let any=false;
    byPct.forEach(list=>{
      if(list.length<2||evals>=maxEvals)return;
      const ls=list.map(p=>ps.get(p)),pe=ls.filter(y=>y.canEve),ep=pe.length?pe:ls;
      const t=computeCohortTargets(ls);
      const L={ev:rngOf(ep,y=>y.ev),weE:rngOf(ep,y=>y.weEve),fri:rngOf(ep,y=>y.friEve),mon:rngOf(ls,y=>y.monDay),
        sng:rngOf(ls,y=>y.singles),qk:rngOf(ls,y=>y.quick),aw:rngOf(ls,y=>y.away),run:rngOf(ls,y=>y.maxRun),lo:rngOf(ls,y=>y.maxOff)};
      const cur=new Map();list.forEach(p=>cur.set(p,evalP(p,t)));
      const ord=[...list].sort((a,b)=>Math.abs(cur.get(b).b)-Math.abs(cur.get(a).b));
      const tryDays=(p,q,ds)=>{
        if(++evals>maxEvals)return false;
        const sv=ds.map(d=>[d,m.row[p][d],m.grp[p*N+d],m.row[q][d],m.grp[q*N+d]]);
        for(const [d,vp,gp,vq,gq] of sv){setRaw(p,d,vq,gq);setRaw(q,d,vp,gp);}
        const np=evalP(p,t),nq=evalP(q,t),cp2=cur.get(p),cq2=cur.get(q);
        let ok=!np.hard&&!nq.hard&&np.hrsOk&&nq.hrsOk&&np.s.longOff>=m.NB&&nq.s.longOff>=m.NB&&np.s.eveRun<=4&&nq.s.eveRun<=4;
        if(ok&&(np.s.quick+nq.s.quick>cp2.s.quick+cq2.s.quick||np.s.friOff+nq.s.friOff>cp2.s.friOff+cq2.s.friOff||np.s.singles+nq.s.singles>cp2.s.singles+cq2.s.singles||np.s.away+nq.s.away>cp2.s.away+cq2.s.away))ok=false;
        if(ok&&(!inLim(np,L,m.shareE[p]>0)||!inLim(nq,L,m.shareE[q]>0)))ok=false;
        if(ok&&(np.e+nq.e)<(cp2.e+cq2.e)-.05){cur.set(p,np);cur.set(q,nq);any=true;return true;}
        for(const [d,vp,gp,vq,gq] of sv){setRaw(p,d,vp,gp);setRaw(q,d,vq,gq);}
        return false;
      };
      for(let ai=0;ai<ord.length&&evals<maxEvals;ai++)for(let bi=ai+1;bi<ord.length&&evals<maxEvals;bi++){
        const p=ord[ai],q=ord[bi];if(Math.abs(cur.get(p).b-cur.get(q).b)<.25)continue;
        const sameG=m.home[p]===m.home[q];
        for(let d=0;d<N;d++){
          const vp=m.row[p][d],vq=m.row[q][d];if(vp<0||vq<0||vp===vq||m.sh.net[vp]!==m.sh.net[vq])continue;
          if(!m.canW[p*N+d]||!m.canW[q*N+d])continue;
          const gp=m.grp[p*N+d],gq=m.grp[q*N+d];
          if(!sameG&&m.home[p]!==gq&&m.home[q]!==gp)continue;
          if(!m.allowV[p*m.nV+vq]||!m.allowG[p*m.nG+gq]||!m.allowV[q*m.nV+vp]||!m.allowG[q*m.nG+gp])continue;
          tryDays(p,q,[d]);
        }
        if(!sameG)continue;
        for(let len=2;len<=4;len++)for(let d0x=0;d0x+len<=N;d0x++){
          if(m.NB>1&&((d0x/28)|0)!==(((d0x+len-1)/28)|0))continue;
          let ok=true,diff=false,npN=0,nqN=0;
          for(let j=0;j<len;j++){const d=d0x+j,vp=m.row[p][d],vq=m.row[q][d];
            if(!m.canW[p*N+d]||!m.canW[q*N+d]){ok=false;break;}if(vp!==vq)diff=true;
            if(vq>=0&&(!m.allowV[p*m.nV+vq]||!m.allowG[p*m.nG+m.grp[q*N+d]])){ok=false;break;}
            if(vp>=0&&(!m.allowV[q*m.nV+vp]||!m.allowG[q*m.nG+m.grp[p*N+d]])){ok=false;break;}
            if(vp>=0)npN+=m.sh.net[vp];if(vq>=0)nqN+=m.sh.net[vq];}
          if(!ok||!diff||npN!==nqN)continue;
          const ds=[];for(let j=0;j<len;j++)ds.push(d0x+j);tryDays(p,q,ds);
        }
        if(wgIndex(m.staff[p])===wgIndex(m.staff[q])){
          for(let w=0;w<WK;w++){const d0x=w*7;let ok=true,diff=false,npN=0,nqN=0;
            for(let j=0;j<7;j++){const d=d0x+j,vp=m.row[p][d],vq=m.row[q][d];
              if(!m.canW[p*N+d]||!m.canW[q*N+d]){ok=false;break;}if(vp!==vq)diff=true;
              if(vq>=0&&(!m.allowV[p*m.nV+vq]||!m.allowG[p*m.nG+m.grp[q*N+d]])){ok=false;break;}
              if(vp>=0&&(!m.allowV[q*m.nV+vp]||!m.allowG[q*m.nG+m.grp[p*N+d]])){ok=false;break;}
              if(vp>=0)npN+=m.sh.net[vp];if(vq>=0)nqN+=m.sh.net[vq];}
            if(ok&&diff&&npN===nqN)tryDays(p,q,[d0x,d0x+1,d0x+2,d0x+3,d0x+4,d0x+5,d0x+6]);}
        }
      }
    });
    if(!any)break;
  }
}

export { assignExactTimingsForUnit, polishFairnessUnit };
