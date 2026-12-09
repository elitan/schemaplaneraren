/* ================= Modellbygge, passrum och hjälpare ================= */
import {
  W,BLOCK_WEEKS,LO_LENS,balanceLongOff,hm,parseCode,codeOf,breakFor,kindOf,
  DAILY_REST,WEEKLY_REST,LATE,lateMin,EDGE_TOL,wgIndex,loDays,curveAt,RULES
} from './constants.js';

let M=null, RNG=Math.random;
function setRNG(r){RNG=r;}

function buildModel(S){
  const st=S.settings,r=st.rules;
  const w=Object.assign({},W);
  if(r.lend==='fritt')w.away=5;
  const WK=st.weeks,N=WK*7,NB=Math.max(1,Math.round(WK/BLOCK_WEEKS));
  const loLen=LO_LENS.includes(+st.longOff)?+st.longOff:4;
  balanceLongOff(S.staff,S.locks||{},WK,loLen);
  const days=[];for(let d=0;d<N;d++)days.push({d,dow:d%7,w:Math.floor(d/7),we:d%7>=5});
  const G=[],U=st.units.map(u=>({id:u.id,name:u.name,groups:[]})),gIdx={};
  st.units.forEach((u,ui)=>u.groups.forEach(g=>{gIdx[g.id]=G.length;U[ui].groups.push(G.length);G.push({id:g.id,name:g.name,unit:ui});}));
  const nG=G.length;

  // Tidpunkter: arbetsdagens start och slut, hel- och halvtimmar, kurvans tider och låsta pass
  const d0=hm(st.day.start),d1=hm(st.day.end),ts=new Set([d0,d1]);
  for(let t=Math.ceil((d0+1)/30)*30;t<d1;t+=30)ts.add(t);
  G.forEach(g=>['weekday','weekend'].forEach(k=>(st.curves[g.id]&&st.curves[g.id][k]||[]).forEach(([t])=>{const m=hm(t);if(m>d0&&m<d1)ts.add(m);})));
  Object.values(S.locks||{}).forEach(L=>Object.values(L).forEach(c=>{const pc=parseCode(c);if(pc)[pc.st,pc.en].forEach(m=>{if(m>d0&&m<d1)ts.add(m);});}));
  const TP=[...ts].sort((a,b)=>a-b),K=TP.length-1;
  const kLen=Int16Array.from({length:K},(_,k)=>TP[k+1]-TP[k]);
  const kLate=Uint8Array.from({length:K},(_,k)=>TP[k]+TP[k+1]>=2*(d0+st.shift.max)?1:0);

  const V=[],codeIdx={};
  const addV=(a,b,extra)=>{const code=codeOf(a,b);if(codeIdx[code]!==undefined)return codeIdx[code];const gross=b-a;
    let kA=0;while(kA<K&&TP[kA]<a)kA++;let kB=kA;while(kB<K&&TP[kB+1]<=b)kB++;
    V.push({code,st:a,en:b,gross,net:gross-breakFor(gross),kA,kB,kind:kindOf(a,b),extra:!!extra});codeIdx[code]=V.length-1;return V.length-1;};
  for(let i=0;i<TP.length;i++)for(let j=i+1;j<TP.length;j++){const g=TP[j]-TP[i];if(g>=st.shift.min&&g<=st.shift.max)addV(TP[i],TP[j],false);}
  const nReg=V.length;
  const staff=S.staff,P=staff.length;
  const home=new Int16Array(P),unit=new Int16Array(P);
  staff.forEach((x,p)=>{home[p]=gIdx[x.group]??0;unit[p]=G[home[p]].unit;});
  const lock=new Int16Array(P*N).fill(-2),lockG=new Int16Array(P*N).fill(-1),fixed=new Uint8Array(P*N);
  staff.forEach((x,p)=>{const lk=S.locks[x.id]||{},sc=(S.schedule&&S.schedule[x.id])||{};
    for(let d=0;d<N;d++){const i=p*N+d,k=String(d);
      if(lk[k]!==undefined){if(lk[k]==='-')lock[i]=-1;else{const pc=parseCode(lk[k]);if(pc){lock[i]=addV(pc.st,pc.en,true);
        let g=pc.g?gIdx[pc.g]:undefined;if(g===undefined){const sp=parseCode(sc[k]);if(sp&&sp.k===pc.k&&sp.g)g=gIdx[sp.g];}lockG[i]=g===undefined?home[p]:g;}}}}});
  const nV=V.length;
  const sh={V,codeIdx,TP,K,kLen,kLate,nReg,st:Int16Array.from(V,x=>x.st),en:Int16Array.from(V,x=>x.en),net:Int16Array.from(V,x=>x.net),
    kind:Uint8Array.from(V,x=>x.kind),eve:Uint8Array.from(V,x=>x.kind===2?1:0),late:Int16Array.from(V,x=>lateMin(x.st,x.en)),
    mid:Int16Array.from(V,x=>Math.max(0,Math.min(x.st-d0,d1-x.en))),kA:Int16Array.from(V,x=>x.kA),kB:Int16Array.from(V,x=>x.kB)};
  const minEnd=nReg?Math.min(...V.slice(0,nReg).map(x=>x.en)):0,maxStart=nReg?Math.max(...V.slice(0,nReg).map(x=>x.st)):0;

  // Personliga begränsningar och uppdelning i skiftklasser (1=TIDIG/DAG, 2=KVÄLL, 3=MELLAN)
  const allowG=new Uint8Array(P*nG),allowV=new Uint8Array(P*nV),av=[],avEdge=[],inG=G.map(()=>[]);
  // pEdge[p][1..3]: kantpass per klass; pAll[p][1..3]: alla tillåtna pass per klass
  const pEdge=Array.from({length:P},()=>[[],[],[],[]]);
  const pAll=Array.from({length:P},()=>[[],[],[],[]]);
  const midCutLo=d0+EDGE_TOL,midCutHi=d1-EDGE_TOL;

  staff.forEach((x,p)=>{
    if(r.lend!=='aldrig')U[unit[p]].groups.forEach(g=>allowG[p*nG+g]=1);
    allowG[p*nG+home[p]]=1;
    const e0=x.earliest?hm(x.earliest):0,l0=x.latest?hm(x.latest):1e9,ml=x.maxLen||1e9,L=[],E=[];
    for(let v=0;v<nReg;v++){
      if(sh.st[v]<e0||sh.en[v]>l0||V[v].gross>ml)continue;
      allowV[p*nV+v]=1;L.push(v);
      const isSt=sh.st[v]<=midCutLo,isEn=sh.en[v]>=midCutHi,isEdge=isSt||isEn;
      if(isEdge)E.push(v);
      if(isSt&&!sh.eve[v]){pEdge[p][1].push(v);pAll[p][1].push(v);}
      else if(isEn&&(sh.eve[v]||!isSt)){pEdge[p][2].push(v);pAll[p][2].push(v);}
      else{pAll[p][3].push(v);pAll[p][sh.eve[v]?2:1].push(v);}
    }
    for(let kd=1;kd<=2;kd++){
      pEdge[p][kd].sort((a,b)=>sh.net[b]-sh.net[a]||sh.mid[a]-sh.mid[b]);
      pAll[p][kd].sort((a,b)=>sh.net[b]-sh.net[a]||sh.mid[a]-sh.mid[b]);
    }
    pEdge[p][3]=pAll[p][3].length?pAll[p][3].slice():L.slice();
    pEdge[p][3].sort((a,b)=>sh.net[b]-sh.net[a]||Math.abs((sh.st[a]+sh.en[a])-(d0+d1))-Math.abs((sh.st[b]+sh.en[b])-(d0+d1)));
    pAll[p][3]=pEdge[p][3];
    av.push(L);avEdge.push(E.length?E:L);
  });

  G.forEach((g,gi)=>{for(let p=0;p<P;p++)if(home[p]===gi)inG[gi].push(p);for(let p=0;p<P;p++)if(home[p]!==gi&&allowG[p*nG+gi])inG[gi].push(p);});
  const wkWork=new Uint8Array(P*WK);staff.forEach((x,p)=>{const k=wgIndex(x);for(let wk=0;wk<WK;wk++)wkWork[p*WK+wk]=wk%2===k?1:0;});
  const canW=new Uint8Array(P*N);
  for(let p=0;p<P;p++)for(let d=0;d<N;d++){const dy=days[d];canW[p*N+d]=lock[p*N+d]===-2&&av[p].length&&!(dy.we&&!wkWork[p*WK+dy.w])?1:0;}
  const loD=staff.map(x=>N>=28?loDays(wgIndex(x),x.lo,WK,loLen):[]);
  loD.forEach((L,p)=>L.forEach(d=>{if(lock[p*N+d]===-2)canW[p*N+d]=0;}));
  const need=new Int16Array(Math.max(1,N*nG*K));
  for(let d=0;d<N;d++)G.forEach((g,gi)=>{const c=(st.curves[g.id]||{})[days[d].we?'weekend':'weekday']||[],b=(d*nG+gi)*K;for(let k=0;k<K;k++)need[b+k]=curveAt(c,TP[k]);});

  const blockT=new Int32Array(P),targetMin=new Int32Array(P),wkCap=new Float64Array(P),shareE=new Float32Array(P),sixAllow=new Int16Array(P),nMin=new Int16Array(P);
  const eveU=U.map((u,ui)=>{let eve=0;u.groups.forEach(gi=>{for(let d=0;d<N;d++){const b=(d*nG+gi)*K;let k=0;while(k<K-1&&TP[k+1]<=20*60)k++;eve+=need[b+k];}});
    let mins=0;staff.forEach((x,p)=>{if(unit[p]===ui)mins+=x.pct/100*st.fullTime*60*WK;});const shifts=mins/450;return shifts?Math.min(.9,eve/shifts):0;});
  staff.forEach((x,p)=>{
    blockT[p]=Math.round(x.pct/100*st.fullTime*60*BLOCK_WEEKS/15)*15;targetMin[p]=blockT[p]*NB;
    wkCap[p]=targetMin[p]/WK*(1+w.maxWeekPct/100);
    const longNet=av[p].length?Math.max(...av[p].map(v=>sh.net[v])):480;
    sixAllow[p]=Math.max(0,Math.ceil(targetMin[p]/longNet)-r.maxWeekDays*WK);
    nMin[p]=NB*Math.ceil(blockT[p]/longNet);
    const canEve=av[p].some(v=>sh.eve[v]);
    shareE[p]=canEve?Math.max(.05,Math.min(.95,eveU[unit[p]])):0;
  });
  for(let i=0;i<P*N;i++)if(lock[i]!==-2)fixed[i]=1;

  M={S,N,WK,NB,P,days,sh,nV,loD,G,U,nG,gIdx,staff,home,unit,allowG,allowV,av,avEdge,pEdge,pAll,inG,lock,lockG,fixed,canW,wkWork,need,K,d0,d1,
    loLen,blockT,targetMin,wkCap,sixAllow,nMin,shareE,minEnd,maxStart,w,rules:r,dailyRest:DAILY_REST*60,weeklyRest:WEEKLY_REST*60,maxRow:r.maxRow,maxWD:r.maxWeekDays,
    row:Array.from({length:P},()=>new Int16Array(N).fill(-1)),grp:new Int16Array(Math.max(1,P*N)).fill(-1),cnt:new Int16Array(Math.max(1,N*nG*K)),
    tmp:new Float64Array(WK),ctx:{wk:new Float64Array(WK),wc:new Int8Array(WK),bm:new Float64Array(NB)},total:0};
  for(let p=0;p<P;p++)for(let d=0;d<N;d++){const l=lock[p*N+d];if(l>=0)setRaw(p,d,l,lockG[p*N+d]);}
  return M;
}

function setRaw(p,d,v,g){const m=M,i=p*m.N+d,ov=m.row[p][d];if(ov>=0)covAdd(d,m.grp[i],ov,-1);m.row[p][d]=v;m.grp[i]=v>=0?g:-1;if(v>=0)covAdd(d,g,v,1);}
function covAdd(d,g,v,s){const m=M,b=(d*m.nG+g)*m.K;for(let k=m.sh.kA[v];k<m.sh.kB[v];k++)m.cnt[b+k]+=s;}

function fitV(q,v){const m=M;if(v>=0&&m.allowV[q*m.nV+v])return v;const L=m.av[q];if(!L.length)return -1;if(v<0)return L[(RNG()*L.length)|0];
  let best=-1,bd=1e9;for(const u of L){const dd=Math.abs(m.sh.st[u]-m.sh.st[v])+Math.abs(m.sh.en[u]-m.sh.en[v]);if(dd<bd){bd=dd;best=u;}}return best;}

function warmStart(rows){
  if(!rows)return;const m=M;
  for(let p=0;p<m.P;p++){const r=rows[m.staff[p].id];if(!r)continue;
    for(let d=0;d<m.N;d++){const i=p*m.N+d;if(!m.canW[i]||m.row[p][d]>=0)continue;const pc=parseCode(r[d]);if(!pc)continue;
      const v0=m.sh.codeIdx[pc.k];if(v0===undefined)continue;const v=fitV(p,v0);if(v<0)continue;
      let g=pc.g&&m.gIdx[pc.g]!==undefined?m.gIdx[pc.g]:m.home[p];if(!m.allowG[p*m.nG+g])g=m.home[p];
      setRaw(p,d,v,g);}}
}
function extract(){const rows={};const m=M;
  for(let p=0;p<m.P;p++){const o={};for(let d=0;d<m.N;d++){const v=m.row[p][d];if(v<0)continue;o[d]=m.sh.V[v].code+'@'+m.G[m.grp[p*m.N+d]].id;}rows[m.staff[p].id]=o;}
  return rows;}
function scaleIters(S,base){const P=S.staff.length,N=S.settings.weeks*7;return Math.round(base*Math.max(.2,Math.min(2.5,(P*N)/(56*28))));}

/* Klassificera ett befintligt pass till skelett-token: 0=LEDIG, 1=DAG/TIDIG, 2=KVÄLL, 3=MELLAN */
function tokenOfShift(m,v){
  if(v<0)return 0;
  const isSt=m.sh.st[v]<=m.d0+EDGE_TOL,isEn=m.sh.en[v]>=m.d1-EDGE_TOL;
  if(isEn&&(m.sh.eve[v]||!isSt))return 2;
  if(isSt&&!m.sh.eve[v])return 1;
  return 3;
}

/* Avgör om en avdelnings kurvor kräver MELLAN-token (t.ex. korta pass där morgon/kväll inte når ihop,
   eller en middagstopp högre än morgon+kväll) eller om någon person bara har mellanpass. */
function unitNeedsMid(m,uPersons,uGroups){
  const maxSh=m.S.settings.shift.max,d0=m.d0,d1=m.d1;
  if(d0+maxSh+EDGE_TOL<d1-maxSh-EDGE_TOL)return true;
  for(let d=0;d<m.N;d++){
    for(const g of uGroups){
      const b=(d*m.nG+g)*m.K;
      let re=0,rl=0,rm=0;
      for(let k=0;k<m.K;k++){
        const nd=m.need[b+k];
        if(m.sh.TP[k+1]<=d1-maxSh-EDGE_TOL){if(nd>re)re=nd;}
        else if(m.sh.TP[k]>=d0+maxSh+EDGE_TOL){if(nd>rl)rl=nd;}
        else if(nd>rm)rm=nd;
      }
      if(rm>re+rl)return true;
    }
  }
  for(const p of uPersons){
    if(!m.pEdge[p][1].length&&!m.pEdge[p][2].length&&m.pEdge[p][3].length)return true;
  }
  return false;
}

export { M, RNG, setRNG, buildModel, setRaw, covAdd, fitV, warmStart, extract, scaleIters, tokenOfShift, unitNeedsMid };
