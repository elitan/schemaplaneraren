/* ================= Fas 2: Avdelningsvis kantbaserad optimering =================
   Förfinar skelettet {0:LEDIG, 1:DAG/TIDIG, 2:KVÄLL, 3:MELLAN} + grupp inom en enskild
   avdelning (eller grupp vid lend==='aldrig'). Använder 15 rena vikter, temperaturstyrd
   rättviseramp och en avslutande täckningsbevarande 2-persons-bytespolering. */
import { QUICK_REST, EDGE_TOL, BLOCK_WEEKS, EVE_ROW, wgIndex, mulberry32 } from './constants.js';
import { unitNeedsMid, tokenOfShift } from './model.js';

function createUnitContext(m,uPersons,uGroups,warmSkel,stabW){
  const {N,WK,NB,K,nG,sh,nV,need,lock,lockG,canW,wkWork,allowG,allowV,home,blockT,loLen,loD,days,maxRow,maxWD,d0,d1}=m;
  const maxSh=m.S.settings.shift.max,lend=m.rules.lend;
  const awayW=lend==='fritt'?5:m.w.away;
  const nP=uPersons.length,nUG=uGroups.length;
  const gLocal=new Int16Array(nG).fill(-1);
  uGroups.forEach((g,i)=>gLocal[g]=i);
  const useMid=unitNeedsMid(m,uPersons,uGroups);

  const canE=new Uint8Array(nP),canL=new Uint8Array(nP),canM=new Uint8Array(nP),leBreaksLaw=new Uint8Array(nP);
  const loDays=Array.from({length:nP},()=>new Int16Array(NB));
  const hiDays=Array.from({length:nP},()=>new Int16Array(NB));
  const pAllowG=uPersons.map(p=>uGroups.filter(g=>allowG[p*nG+g]).map(g=>gLocal[g]));
  const startDay=new Int16Array(nP);
  const pTokens=new Array(nP);
  const isShortFri=Array.from({length:nP},(_,pi)=>{
    const p=uPersons[pi],loSet=new Set(loD[p]),a=new Uint8Array(WK);
    for(let w=0;w<WK;w++)if(!wkWork[p*WK+w]&&!loSet.has(w*7+4)&&!loSet.has((w*7+7)%N))a[w]=1;
    return a;
  });

  uPersons.forEach((p,pi)=>{
    canE[pi]=m.pEdge[p][1].length?1:0;
    canL[pi]=m.pEdge[p][2].length?1:0;
    canM[pi]=(useMid&&m.pEdge[p][3].length)?1:0;
    const toks=[0];if(canE[pi])toks.push(1);if(canL[pi])toks.push(2);if(canM[pi])toks.push(3);
    pTokens[pi]=toks;
    let minN=1e9,maxN=0,minLEn=1e9,maxESt=0;
    for(const v of m.av[p]){
      if(sh.net[v]<minN)minN=sh.net[v];
      if(sh.net[v]>maxN)maxN=sh.net[v];
    }
    for(const v of m.pEdge[p][2])if(sh.en[v]<minLEn)minLEn=sh.en[v];
    for(const v of m.pEdge[p][1])if(sh.st[v]>maxESt)maxESt=sh.st[v];
    if(!maxN){minN=360;maxN=510;}
    if(minLEn===1e9)minLEn=d1;if(maxESt===0)maxESt=d0;
    leBreaksLaw[pi]=(1440+maxESt-minLEn<m.dailyRest)?1:0;
    for(let b=0;b<NB;b++){
      let lkM=0,lkC=0,unlk=0;
      for(let d=b*28;d<Math.min(N,(b+1)*28);d++){
        const lk=lock[p*N+d];
        if(lk>=0){lkM+=sh.net[lk];lkC++;}
        else if(canW[p*N+d])unlk++;
      }
      const rem=Math.max(0,blockT[p]-lkM);
      const loU=rem>0?Math.ceil(rem/maxN):0;
      const hiU=rem>0?Math.floor(rem/minN):0;
      // Om minN==maxN och rem inte är jämnt delbart blir loU=hiU+1: välj det antal dagar som ligger närmast rem
      if(loU>hiU){
        const bestU=(Math.abs(hiU*maxN-rem)<=Math.abs(loU*minN-rem))?hiU:loU;
        loDays[pi][b]=Math.min(lkC+unlk,lkC+bestU);
        hiDays[pi][b]=loDays[pi][b];
      }else{
        loDays[pi][b]=Math.min(lkC+unlk,lkC+loU);
        hiDays[pi][b]=Math.max(loDays[pi][b],Math.min(lkC+unlk,lkC+hiU));
      }
    }
    let cut=0;
    const lo0=loD[p].filter(d=>d<28);
    if(lo0.length&&N>=28){const lastLo=lo0[lo0.length-1],dow=lastLo%7;cut=(dow===4)?((lastLo+3)%N):((lastLo+1)%N);}
    startDay[pi]=cut;
  });

  // Dra av låst bemanning som kommer från en ANNAN avdelning (manuellt lån mellan avdelningar)
  const extE=new Int16Array(N*nUG),extL=new Int16Array(N*nUG),extT=new Int16Array(N*nUG);
  const inUnit=new Uint8Array(m.P);uPersons.forEach(p=>inUnit[p]=1);
  for(let p=0;p<m.P;p++){
    if(inUnit[p])continue;
    for(let d=0;d<N;d++){
      const lk=lock[p*N+d];if(lk<0)continue;
      const gi=gLocal[lockG[p*N+d]];if(gi<0)continue;
      const key=d*nUG+gi;extT[key]++;
      if(sh.eve[lk])extL[key]++;else if(sh.mid[lk]<=EDGE_TOL)extE[key]++;
    }
  }

  const reqE=new Int16Array(N*nUG),reqL=new Int16Array(N*nUG),reqT=new Int16Array(N*nUG);
  for(let d=0;d<N;d++){
    for(let gi=0;gi<nUG;gi++){
      const g=uGroups[gi],b=(d*nG+g)*K,key=d*nUG+gi;
      let re=0,rl=0,rt=0;
      for(let k=0;k<K;k++){
        const nd=need[b+k];if(nd>rt)rt=nd;
        if(sh.TP[k+1]<=d1-maxSh-EDGE_TOL&&nd>re)re=nd;
        if(sh.TP[k]>=d0+maxSh+EDGE_TOL&&nd>rl)rl=nd;
      }
      reqE[key]=Math.max(0,re-extE[key]);
      reqL[key]=Math.max(0,rl-extL[key]);
      reqT[key]=Math.max(0,rt-extT[key]);
    }
  }

  const kind=Array.from({length:nP},()=>new Int8Array(N));
  const grp=Array.from({length:nP},()=>new Int8Array(N).fill(-1));
  const cntE=new Int16Array(N*nUG),cntL=new Int16Array(N*nUG),cntM=new Int16Array(N*nUG);
  const baseK=warmSkel?Array.from({length:nP},(_,pi)=>warmSkel.kind[pi].slice()):null;
  const baseG=warmSkel?Array.from({length:nP},(_,pi)=>warmSkel.grp[pi].slice()):null;

  const setCell=(pi,d,nk,ng)=>{
    const ok=kind[pi][d],og=grp[pi][d];
    if(ok===nk&&og===ng)return;
    if(ok===1&&og>=0)cntE[d*nUG+og]--;else if(ok===2&&og>=0)cntL[d*nUG+og]--;else if(ok===3&&og>=0)cntM[d*nUG+og]--;
    kind[pi][d]=nk;grp[pi][d]=nk>0?ng:-1;
    if(nk===1&&ng>=0)cntE[d*nUG+ng]++;else if(nk===2&&ng>=0)cntL[d*nUG+ng]++;else if(nk===3&&ng>=0)cntM[d*nUG+ng]++;
  };

  function dayCost(d,gi,ce,cl,cm){
    const key=d*nUG+gi,we=days[d].we;
    const re=reqE[key],rl=reqL[key],rt=reqT[key];
    const ws=we?m.w.shortWe:m.w.shortWd;
    let pen=0;
    if(ce<re)pen+=(re-ce)*ws;
    if(cl<rl)pen+=(rl-cl)*ws;
    if(ce+cl+cm<rt)pen+=(rt-ce-cl-cm)*(ws*.65);
    if(!we){
      const se=Math.max(0,ce-re),sl=Math.max(0,cl-rl),sm=Math.max(0,ce+cl+cm-rt);
      pen+=se*se*m.w.surplus+sl*sl*m.w.surplusLate+cm*m.w.midToken*.2+sm*sm*6;
    }
    return pen;
  }

  // Lägg in låsningar (och eventuellt befintligt schema vid adjust)
  for(let pi=0;pi<nP;pi++){
    const p=uPersons[pi];
    for(let d=0;d<N;d++){
      const lk=lock[p*N+d];
      if(lk>=0){const lg=gLocal[lockG[p*N+d]];setCell(pi,d,tokenOfShift(m,lk),lg>=0?lg:-2);}
      else if(warmSkel&&lk===-2&&canW[p*N+d]&&warmSkel.kind[pi][d]>0){
        const wg=warmSkel.grp[pi][d];
        if(wg>=0&&wg<nUG)setCell(pi,d,warmSkel.kind[pi][d],wg);
      }
    }
  }

  return {m,uPersons,uGroups,nP,nUG,gLocal,useMid,canE,canL,canM,leBreaksLaw,loDays,hiDays,pAllowG,startDay,pTokens,isShortFri,
    reqE,reqL,reqT,kind,grp,cntE,cntL,cntM,baseK,baseG,stabW:stabW||0,awayW,setCell,dayCost,
    pPen:new Float64Array(nP),dPen:new Float64Array(N*nUG),
    evT:new Float32Array(nP),weEvT:new Float32Array(nP),friT:new Float32Array(nP),monT:new Float32Array(nP),
    singT:new Float32Array(nP),awayT:new Float32Array(nP),runT:new Float32Array(nP),
    fairRamp:warmSkel?1:0,lawW:warmSkel?m.w.law:m.w.law*.32,total:0};
}

function runPhase2Search(ctx,iters,seed,opts){
  opts=opts||{};
  const rng=mulberry32(seed);
  const {m,uPersons,uGroups,nP,nUG,gLocal,useMid,canE,canL,canM,leBreaksLaw,loDays,hiDays,pAllowG,isShortFri,
    kind,grp,cntE,cntL,cntM,baseK,baseG,stabW,awayW,setCell,dayCost,pPen,dPen,evT,weEvT,friT,monT,singT,awayT,runT}=ctx;
  const {N,WK,NB,nG,lock,canW,wkWork,allowG,home,loLen,maxRow,maxWD,d1}=m;
  const maxSh=m.S.settings.shift.max,lend=m.rules.lend,w=m.w;
  if(!nP||!iters)return;

  function personScore(pi){
    const p=uPersons[pi],row=kind[pi],gr=grp[pi],hg=gLocal[home[p]];
    let pen=0,totW=0,ev=0,weEv=0,friEv=0,monD=0,away=0,singles=0,qk=0,midN=0,maxRun=0,eveRunMax=0;
    for(let b=0;b<NB;b++){
      let bw=0;
      for(let d=b*28;d<Math.min(N,(b+1)*28);d++)if(row[d]>0)bw++;
      if(bw<loDays[pi][b]){const df=loDays[pi][b]-bw;pen+=df*w.workDays+df*df*2500;}
      else if(bw>hiDays[pi][b]){const df=bw-hiDays[pi][b];pen+=df*w.workDays+df*df*2500;}
      else if(bw>loDays[pi][b])pen+=(bw-loDays[pi][b])*(bw-loDays[pi][b])*w.overDays;
    }
    for(let wk=0;wk<WK;wk++){
      const ws=wk*7;let wc=0,wrok=0;
      for(let j=0;j<7;j++){
        const d=ws+j;
        if(row[d]>0)wc++;
        else{
          if(j<6&&row[d+1]===0)wrok=1;
          else if(j>0&&j<6&&!(row[d-1]===2&&row[d+1]===1))wrok=1;
          else if(j===0&&d1-maxSh>=720&&row[d+1]===2)wrok=1;
        }
      }
      if(!wrok)pen+=ctx.lawW;
      if(wc>5)pen+=(wc-5)*65;
      if(wc>maxWD)pen+=(wc-maxWD)*450;
      const sa=ws+5,su=ws+6;
      if(wkWork[p*WK+wk]){
        if(row[sa]===0&&lock[p*N+sa]!==-1)pen+=w.wkMiss;
        if(row[su]===0&&lock[p*N+su]!==-1)pen+=w.wkMiss;
        if(row[sa]>0&&row[su]>0&&row[sa]!==row[su])pen+=12;
      }
      if(row[sa]===2)weEv++;if(row[su]===2)weEv++;
      if(row[ws+4]===2){friEv++;if(isShortFri[pi][wk])pen+=w.friOff;else if(!wkWork[p*WK+wk])pen+=50;}
      if(row[ws]===1){monD++;if(!wkWork[p*WK+((wk+WK-1)%WK)])pen+=40;}
    }
    for(let d=0;d<N;d++){
      const k=row[d];
      if(baseK&&(k!==baseK[pi][d]||gr[d]!==baseG[pi][d]))pen+=stabW;
      if(k===0)continue;
      totW++;if(k===2)ev++;else if(k===3)midN++;
      if(gr[d]>=0&&gr[d]!==hg)away++;
      if(row[(d+N-1)%N]===2&&k===1&&!(lock[p*N+d]>=0&&lock[p*N+(d+N-1)%N]>=0)){
        pen+=leBreaksLaw[pi]?ctx.lawW:650;qk++;
      }
    }
    let f=-1;for(let d=0;d<N;d++)if(row[d]===0&&row[(d+N-1)%N]>0){f=d;break;}
    if(f>=0){
      let run=0,free=0,er=0;
      const endRun=r=>{if(r>maxRun)maxRun=r;if(r>=maxRow)pen+=w.run;if(r>maxRow)pen+=(r-maxRow)*w.run*3.5;};
      const endFree=fr=>{if(fr===1){singles++;pen+=w.singleOff;}if(N>=28&&fr>loLen)pen+=Math.min(fr-loLen,2)*w.offOver;};
      for(let s=0;s<N;s++){
        const k=row[(f+s)%N];
        if(k===0){if(run>0){endRun(run);run=0;}free++;er=0;}
        else{if(free>0){endFree(free);free=0;}run++;if(k===2){if(++er>eveRunMax)eveRunMax=er;if(er>EVE_ROW)pen+=er>EVE_ROW+1?w.eveRun*11:w.eveRun;}else er=0;}
      }
      if(run>0)endRun(run);if(free>0)endFree(free);
    }
    pen+=singles*singles*115/NB+away*awayW+away*away*65/NB+midN*w.midToken;
    if(totW>0){
      const sq=x=>x*x*(Math.abs(x)>1?2.2:1);
      const flexEv=canL[pi]&&(canE[pi]||canM[pi]);
      const dE=flexEv?ev-evT[pi]:0,dW=flexEv?weEv-weEvT[pi]:0;
      const dF=flexEv?friEv-friT[pi]:0,dM=canE[pi]?monD-monT[pi]:0;
      const dS=singles-singT[pi],dA=away-awayT[pi],dR=maxRun-runT[pi];
      pen+=w.fair*(.52*sq(dE)+1.05*sq(dW)+1.30*sq(dF)+1.05*sq(dM));
      // Samma kärnvikter i B som evalBurden() i fairness.js!
      const B=.50*dE+.80*dW+.95*dF+.70*dM+.65*dS+.50*dA+.65*dR+.85*qk;
      const ft=45+ctx.fairRamp*125,tail=Math.max(0,Math.abs(B)-.55);
      pen+=(ft*B*B+ctx.fairRamp*75*tail*tail*tail*tail)/NB;
    }
    return pen;
  }

  function retarget(){
    const byPct=new Map();
    for(let pi=0;pi<nP;pi++){const pct=m.staff[uPersons[pi]].pct;(byPct.get(pct)||byPct.set(pct,[]).get(pct)).push(pi);}
    byPct.forEach(list=>{
      let sE=0,sW=0,sF=0,sM=0,sS=0,sA=0,sR=0,nEv=0,nMo=0;
      for(const pi of list){
        const row=kind[pi],hg=gLocal[home[uPersons[pi]]],flexEv=canL[pi]&&(canE[pi]||canM[pi]);
        if(flexEv)nEv++;
        if(canE[pi])nMo++;
        let mxR=0,run=0;
        for(let d=0;d<N;d++){
          const k=row[d];
          if(k===0){if(row[(d+N-1)%N]>0&&row[(d+1)%N]>0)sS++;run=0;continue;}
          run++;if(run>mxR)mxR=run;
          if(grp[pi][d]>=0&&grp[pi][d]!==hg)sA++;
          if(k===2&&flexEv){sE++;if(d%7>=5)sW++;if(d%7===4)sF++;}
          else if(d%7===0&&k===1&&canE[pi])sM++;
        }
        sR+=mxR;
      }
      const n=list.length;
      for(const pi of list){
        evT[pi]=nEv?sE/nEv:0;weEvT[pi]=nEv?sW/nEv:0;friT[pi]=nEv?sF/nEv:0;
        monT[pi]=nMo?sM/nMo:0;singT[pi]=sS/n;awayT[pi]=sA/n;runT[pi]=sR/n;
      }
    });
  }
  function recomputeAll(){
    ctx.total=0;
    for(let pi=0;pi<nP;pi++){pPen[pi]=personScore(pi);ctx.total+=pPen[pi];}
    for(let d=0;d<N;d++)for(let gi=0;gi<nUG;gi++){const k=d*nUG+gi;dPen[k]=dayCost(d,gi,cntE[k],cntL[k],cntM[k]);ctx.total+=dPen[k];}
  }
  retarget();recomputeAll();

  const ops=[],ps=[],ks=[],pMark=new Int32Array(nP),kMark=new Int32Array(N*nUG);
  let stamp=1;
  const txBegin=()=>{ops.length=0;ps.length=0;ks.length=0;stamp++;};
  const txKey=k=>{if(kMark[k]!==stamp){kMark[k]=stamp;ks.push(k);}};
  const txSet=(pi,d,nk,ng)=>{
    const ok=kind[pi][d],og=grp[pi][d];
    if(nk===0)ng=-1;if(ok===nk&&og===ng)return;
    ops.push(pi,d,ok,og,nk,ng);
    if(ok>0)txKey(d*nUG+og);
    setCell(pi,d,nk,ng);
    if(nk>0)txKey(d*nUG+ng);
    if(pMark[pi]!==stamp){pMark[pi]=stamp;ps.push(pi);}
  };
  const txTry=T=>{
    if(!ops.length)return;
    let dl=0;const np=[],nk=[];
    for(let i=0;i<ps.length;i++){const s=personScore(ps[i]);np.push(s);dl+=s-pPen[ps[i]];}
    for(let i=0;i<ks.length;i++){const k=ks[i],s=dayCost((k/nUG)|0,k%nUG,cntE[k],cntL[k],cntM[k]);nk.push(s);dl+=s-dPen[k];}
    if(dl<=0||rng()<Math.exp(-dl/T)){
      for(let i=0;i<ps.length;i++)pPen[ps[i]]=np[i];
      for(let i=0;i<ks.length;i++)dPen[ks[i]]=nk[i];
      ctx.total+=dl;
    }else{
      for(let j=ops.length-6;j>=0;j-=6)setCell(ops[j],ops[j+1],ops[j+2],ops[j+3]);
    }
  };
  const okTok=(pi,k)=>k===0||(k===1&&canE[pi])||(k===2&&canL[pi])||(k===3&&canM[pi]);
  const pickWorkTok=pi=>{const t=ctx.pTokens[pi];return t.length>1?t[1+((rng()*(t.length-1))|0)]:0;};

  const T0=opts.T0||(baseK?45:w.t0),T1=opts.T1||(baseK?.4:w.t1);
  let bestTot=Infinity,bestK=null,bestG=null;
  const shouldStop=opts.shouldStop||(()=>false),onProgress=opts.onProgress||null;
  const progStep=Math.max(25000,(iters/25)|0);

  for(let it=0;it<iters;it++){
    if((it&4095)===0&&shouldStop())break;
    const frac=it/iters,T=T0*Math.pow(T1/T0,frac);
    if(onProgress&&it%progStep===0)onProgress(frac);
    if(it>0&&it%35000===0){
      ctx.fairRamp=baseK?1:(T<60?Math.min(1,(60-T)/48):0);
      if(frac>=.72&&ctx.lawW<w.law)ctx.lawW=w.law;
      retarget();recomputeAll();
      if(frac>=.82)bestTot=Infinity;
    }
    const pi=(rng()*nP)|0,p=uPersons[pi],d=(rng()*N)|0;
    if(!canW[p*N+d])continue;
    const curK=kind[pi][d],curG=grp[pi][d],r=rng();
    txBegin();
    if(curK===0){
      if(r<.20){
        const gs=pAllowG[pi],ng=(lend!=='aldrig'&&gs.length>1&&rng()<.12)?gs[(rng()*gs.length)|0]:gLocal[home[p]];
        const nk=pickWorkTok(pi);if(nk>0)txSet(pi,d,nk,ng);
      }else if(r<.50){
        const d2=(rng()*N)|0;
        if(d2!==d&&canW[p*N+d2]&&kind[pi][d2]>0){txSet(pi,d,kind[pi][d2],grp[pi][d2]);txSet(pi,d2,0,-1);}
      }else{
        const qi=(rng()*nP)|0,q=uPersons[qi];if(qi===pi)continue;
        const len=(d%7===4&&wkWork[p*WK+((d/7)|0)]&&wkWork[q*WK+((d/7)|0)]&&rng()<.5)?3:(rng()<.4?2:1);
        let ok=true;
        for(let j=0;j<len;j++){
          const dj=(d+j)%N;if(!canW[p*N+dj]||!canW[q*N+dj]){ok=false;break;}
          const kp=kind[pi][dj],kq=kind[qi][dj],gp=grp[pi][dj],gq=grp[qi][dj];
          if(!okTok(pi,kq)||!okTok(qi,kp)){ok=false;break;}
          if((kq>0&&!allowG[p*nG+uGroups[gq]])||(kp>0&&!allowG[q*nG+uGroups[gp]])){ok=false;break;}
        }
        if(ok)for(let j=0;j<len;j++){
          const dj=(d+j)%N,kp=kind[pi][dj],kq=kind[qi][dj],gp=grp[pi][dj],gq=grp[qi][dj];
          txSet(pi,dj,kq,gq);txSet(qi,dj,kp,gp);
        }
      }
    }else if(r<.22){
      const nk=pickWorkTok(pi);if(nk>0&&nk!==curK)txSet(pi,d,nk,curG);
    }else if(r<.34){
      txSet(pi,d,0,-1);
    }else if(r<.58){
      const d2=rng()<.5?(d+(rng()<.5?1:N-1))%N:(rng()*N)|0;
      if(d2!==d&&canW[p*N+d2]){
        const k2=kind[pi][d2],g2=grp[pi][d2];
        if(k2!==curK||g2!==curG){txSet(pi,d,k2,g2);txSet(pi,d2,curK,curG);}
      }
    }else if(r<.92){
      const qi=(rng()*nP)|0,q=uPersons[qi];
      if(qi!==pi&&canW[q*N+d]){
        const kq=kind[qi][d],gq=grp[qi][d];
        const okP=okTok(pi,kq)&&(kq===0||allowG[p*nG+uGroups[gq]]);
        const okQ=okTok(qi,curK)&&allowG[q*nG+uGroups[curG]];
        if(okP&&okQ&&(curK!==kq||curG!==gq)){
          txSet(pi,d,kq,gq);txSet(qi,d,curK,curG);
          if(kq===0&&rng()<.85){
            const off=(rng()*N)|0;
            for(let s=0;s<N;s++){
              const d2=(off+s)%N;if(d2===d||!canW[p*N+d2]||!canW[q*N+d2])continue;
              if(kind[pi][d2]===0&&kind[qi][d2]>0){
                const k2=kind[qi][d2],g2=grp[qi][d2];
                if(okTok(pi,k2)&&allowG[p*nG+uGroups[g2]]){txSet(pi,d2,k2,g2);txSet(qi,d2,0,-1);break;}
              }
            }
          }
        }
      }
    }else if(lend!=='aldrig'&&pAllowG[pi].length>1){
      const gs=pAllowG[pi],ng=gs[(rng()*gs.length)|0];if(ng!==curG)txSet(pi,d,curK,ng);
    }
    txTry(T);
    if(frac>=.82&&(it&511)===0&&ctx.total<bestTot){
      bestTot=ctx.total;bestK=kind.map(r2=>r2.slice());bestG=grp.map(r2=>r2.slice());
    }
  }
  if(bestK)for(let pi=0;pi<nP;pi++){kind[pi].set(bestK[pi]);grp[pi].set(bestG[pi]);}
  ctx.lawW=w.law;ctx.fairRamp=1;retarget();recomputeAll();

  // Snabb deterministisk täckningsbevarande 2-personsbytespolering på skelettet (fast budget utan Date.now)
  if(!baseK&&nP>=2){
    let evals=0,maxEvals=60000;
    for(let round=0;round<3&&evals<maxEvals;round++){
      let any=false;retarget();recomputeAll();
      const ord=Array.from({length:nP},(_,i)=>i).sort((a,b)=>pPen[b]-pPen[a]);
      for(let ai=0;ai<nP&&evals<maxEvals;ai++){
        for(let bi=ai+1;bi<nP&&evals<maxEvals;bi++){
          const a=ord[ai],b=ord[bi],pa=uPersons[a],pb=uPersons[b];
          if(m.staff[pa].pct!==m.staff[pb].pct)continue;
          const tryDs=ds=>{
            if(++evals>maxEvals)return false;
            let diff=false,wa=0,wb=0;
            for(const d of ds){
              if(!canW[pa*N+d]||!canW[pb*N+d])return false;
              const ka=kind[a][d],kb=kind[b][d],ga=grp[a][d],gb=grp[b][d];
              if(ka!==kb||ga!==gb)diff=true;
              if(!okTok(a,kb)||!okTok(b,ka))return false;
              if((kb>0&&!allowG[pa*nG+uGroups[gb]])||(ka>0&&!allowG[pb*nG+uGroups[ga]]))return false;
              if(ka>0)wa++;if(kb>0)wb++;
            }
            if(!diff||wa!==wb)return false;
            const before=pPen[a]+pPen[b];
            const sv=ds.map(d=>[d,kind[a][d],grp[a][d],kind[b][d],grp[b][d]]);
            for(const [d,ka,ga,kb,gb] of sv){setCell(a,d,kb,gb);setCell(b,d,ka,ga);}
            const na=personScore(a),nb=personScore(b);
            if(na+nb<before-10){pPen[a]=na;pPen[b]=nb;ctx.total+=(na+nb-before);any=true;return true;}
            for(const [d,ka,ga,kb,gb] of sv){setCell(a,d,ka,ga);setCell(b,d,kb,gb);}
            return false;
          };
          for(let d=0;d<N;d++)if(kind[a][d]>0&&kind[b][d]>0&&kind[a][d]!==kind[b][d])tryDs([d]);
          for(let len=2;len<=3;len++)for(let d0x=0;d0x+len<=N;d0x++){
            if(NB>1&&((d0x/28)|0)!==(((d0x+len-1)/28)|0))continue;
            const ds=[];for(let j=0;j<len;j++)ds.push(d0x+j);tryDs(ds);
          }
          if(wgIndex(m.staff[pa])===wgIndex(m.staff[pb])){
            for(let wk=0;wk<WK;wk++)tryDs([wk*7,wk*7+1,wk*7+2,wk*7+3,wk*7+4,wk*7+5,wk*7+6]);
          }
        }
      }
      if(!any)break;
    }
  }
}

export { createUnitContext, runPhase2Search };
