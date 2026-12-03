/* ================= Fas 1: Exakt per-person cyklisk-skuren DP =================
   Skär varje persons 28-dagarsblock direkt efter den garanterade långledigheten,
   vilket gör det cykliska problemet till en exakt acyklisk kortaste-väg-DAG.
   Säkerställer laglig dygnsvila (11 h + inga korta vilor <14 h), 36 h kalenderveckovila,
   låsningar (inkl. framåtblick in i låsta pass), helgrytm och genomförbart antal arbetsdagar. */

function buildDfa(maxR){
  const MR=Math.max(3,Math.min(7,maxR));
  const lModes=[],lId=Array.from({length:MR+2},()=>new Int8Array(6).fill(-1));
  for(let wr=1;wr<=MR+1;wr++){
    for(let er=1;er<=Math.min(5,wr);er++){
      lId[wr][er]=8+(MR+1)+lModes.length;
      lModes.push([wr,er]);
    }
  }
  const nEarly=MR+1,earlyBase=8,lateBase=8+nEarly,nModes=lateBase+lModes.length;
  return {MR,nEarly,earlyBase,lateBase,lModes,lId,nModes};
}

function runPhase1DP(ctx){
  const {m,uPersons,uGroups,nP,nUG,gLocal,canE,canL,canM,useMid,loDays,hiDays,startDay,isShortFri,kind,grp,cntE,cntL,cntM,setCell,dayCost}=ctx;
  const {N,WK,NB,sh,lock,lockG,canW,wkWork,home,loLen,d1}=m;
  const maxSh=m.S.settings.shift.max,maxRow=m.maxRow;
  const dfa=buildDfa(maxRow);
  const {MR,earlyBase,lateBase,lModes,lId,nModes}=dfa;

  const MAX_WD=28,STRIDE_W=2*nModes,STATES=(MAX_WD+1)*STRIDE_W,INF=1e15;
  let dpCur=new Float64Array(STATES),dpNxt=new Float64Array(STATES);
  const backPrev=Array.from({length:28},()=>new Int32Array(STATES));
  const backAct=Array.from({length:28},()=>new Int8Array(STATES));

  for(let pi=0;pi<nP;pi++){
    const p=uPersons[pi],hg=gLocal[home[p]];
    if(!m.av[p].length)continue;
    const cDayE=new Float64Array(N),cDayL=new Float64Array(N),cDayM=new Float64Array(N);
    for(let d=0;d<N;d++){
      if(!canW[p*N+d])continue;
      const key=d*nUG+hg,ce=cntE[key],cl=cntL[key],cm=cntM[key],dow=d%7,wk=(d/7)|0;
      const baseC=dayCost(d,hg,ce,cl,cm);
      cDayE[d]=canE[pi]?(dayCost(d,hg,ce+1,cl,cm)-baseC+(dow===0&&!wkWork[p*WK+((wk+WK-1)%WK)]?45:0)):INF;
      cDayL[d]=canL[pi]?(dayCost(d,hg,ce,cl+1,cm)-baseC+(dow===4&&isShortFri[pi][wk]?m.w.friOff:dow===4&&!wkWork[p*WK+wk]?60:0)):INF;
      cDayM[d]=(useMid&&canM[pi])?(dayCost(d,hg,ce,cl,cm+1)-baseC+m.w.midToken):INF;
    }

    for(let b=0;b<NB;b++){
      const segLen=Math.min(28,N-b*28),cutBase=b*28+(startDay[pi]%segLen);
      const targetLo=loDays[pi][b],targetHi=Math.min(MAX_WD,Math.max(targetLo,Math.min(hiDays[pi][b],targetLo+1)));
      const hasLo=m.loD[p].some(d=>d>=b*28&&d<b*28+segLen);
      const initOff=hasLo?Math.min(4,loLen):1;
      const initMode=(initOff-1)*2;
      const initWrok=(hasLo&&cutBase%7>=2)?1:0;

      dpCur.fill(INF);
      dpCur[initWrok*nModes+initMode]=0;

      for(let t=0;t<segLen;t++){
        const d=b*28+((cutBase-b*28+t)%segLen),dn=(d+1)%N,dow=d%7,wk=(d/7)|0;
        const lk=lock[p*N+d],lkNext=lock[p*N+dn];
        const nextLockedEarly=(lkNext>=0&&!sh.eve[lkNext]&&sh.mid[lkNext]<=EDGE_TOL);
        const allowed=lk===-1?[0]:lk>=0?[tokenOfShift(m,lk)]:!canW[p*N+d]?[0]:ctx.pTokens[pi];
        const mustWorkWe=(dow>=5&&wkWork[p*WK+wk]&&lk===-2&&canW[p*N+d]);
        const isMon=dow===0,isSun=dow===6,bp=backPrev[t],ba=backAct[t];
        dpNxt.fill(INF);

        for(let wd=0;wd<=targetHi;wd++){
          const baseW=wd*STRIDE_W;
          for(let wrok=0;wrok<2;wrok++){
            const baseRW=baseW+wrok*nModes;
            for(let mode=0;mode<nModes;mode++){
              const curCost=dpCur[baseRW+mode];if(curCost>=INF*.5)continue;
              const isOff=mode<8,isEarly=mode>=earlyBase&&mode<lateBase;
              const offLen=isOff?((mode>>1)+1):0,bol=isOff?(mode&1):0;
              const wr=isEarly?(mode-earlyBase+1):(!isOff?lModes[mode-lateBase][0]:0);
              const er=(!isOff&&!isEarly)?lModes[mode-lateBase][1]:0;

              for(let ai=0;ai<allowed.length;ai++){
                const act=allowed[ai],nwd=wd+(act>0?1:0);
                if(nwd>targetHi)continue;
                // Förbjud KVÄLL -> TIDIG/DAG om inte låst (undviker både 11h lagbrott och <14h kort vila)
                if(!isOff&&!isEarly&&act===1&&lk===-2&&ctx.leBreaksLaw[pi])continue;
                if(act===2&&lk===-2&&nextLockedEarly&&ctx.leBreaksLaw[pi])continue;

                let sc=curCost,nMode=0,nWrok=isMon?0:wrok;
                if(act===0){
                  if(mustWorkWe)sc+=m.w.wkMiss*1.4;
                  const nOff=isOff?Math.min(4,offLen+1):1,nBol=isOff?bol:(isEarly?0:1);
                  nMode=(nOff-1)*2+nBol;
                  if(!isMon&&isOff)nWrok=1;
                  if(isOff&&N>=28&&offLen>=loLen)sc+=m.w.offOver;
                }else{
                  sc+=(act===1?cDayE[d]:act===2?cDayL[d]:cDayM[d]);
                  if(!isOff&&!isEarly&&act===1)sc+=800; // kort vila om inte lagbrott
                  if(isOff){
                    if(offLen===1){sc+=m.w.singleOff;if(dow>=2&&!(bol===1&&act===1))nWrok=1;}
                    if(dow===1&&offLen>=1&&act===2&&d1-maxSh>=720)nWrok=1;
                  }
                  if(dow===6&&!isOff&&((isEarly&&act===2)||(!isEarly&&act!==2)))sc+=15;
                  const nWr=Math.min(MR+1,wr+1);
                  if(wr+1===maxRow)sc+=m.w.run;
                  else if(wr+1>maxRow)sc+=m.w.run*4;
                  if(act===2){
                    const nEr=Math.min(5,er+1);
                    if(er+1===EVE_ROW+1)sc+=m.w.eveRun;
                    else if(er+1>EVE_ROW+1)sc+=m.w.eveRun*12;
                    nMode=lId[nWr][nEr];
                  }else{
                    nMode=earlyBase+(nWr-1);
                  }
                }
                if(isSun&&!nWrok)sc+=m.w.law;
                const nState=nwd*STRIDE_W+nWrok*nModes+nMode;
                if(sc<dpNxt[nState]){dpNxt[nState]=sc;bp[nState]=baseRW+mode;ba[nState]=act;}
              }
            }
          }
        }
        const tmp=dpCur;dpCur=dpNxt;dpNxt=tmp;
      }

      let bestSt=-1,bestVal=INF;
      for(let wd=targetLo;wd<=targetHi;wd++){
        const wp=(wd-targetLo)*m.w.overDays*1.5;
        for(let wrok=0;wrok<2;wrok++)for(let mode=0;mode<nModes;mode++){
          const st=wd*STRIDE_W+wrok*nModes+mode,v=dpCur[st]+wp;
          if(v<bestVal){bestVal=v;bestSt=st;}
        }
      }
      if(bestSt<0){for(let st=0;st<STATES;st++)if(dpCur[st]<bestVal){bestVal=dpCur[st];bestSt=st;}}
      if(bestSt<0)continue;
      let st=bestSt;
      for(let t=segLen-1;t>=0;t--){
        const d=b*28+((cutBase-b*28+t)%segLen),act=backAct[t][st];
        st=backPrev[t][st];
        if(lock[p*N+d]===-2)setCell(pi,d,act,act>0?hg:-1);
      }
    }
  }
}
