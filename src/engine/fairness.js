/* ================= Enad regel- och rättviseutvärdering (Single Source of Truth) =================
   Samma stats- och belastningsformel används av motorn, balanspoleringen, analysen och UI. */
import {
  BLOCK_WEEKS,EDGE_TOL,DAILY_REST,WEEKLY_REST,QUICK_REST,EVE_ROW,WEEK_MAX,
  LATE,h1,fmtHM,fmtDur,fmtH,loPat,wgIndex,DOW,W
} from './constants.js';
import { M } from './model.js';

function I(sev,d,text,extra){return Object.assign({sev,d,text},extra||{})}

/* En genomgång av personens faktiska rad (med exakta pass i M.row[p]). */
function evalPerson(p,out){
  const m=M,N=m.N,WK=m.WK,NB=m.NB,row=m.row[p],sh=m.sh,b=p*N,hg=m.home[p];
  const c=m.ctx;
  c.wk.fill(0);c.wc.fill(0);c.bm.fill(0);
  let n=0,ev=0,we=0,weEve=0,day=0,mins=0,away=0,late=0,mid=0,friEve=0,friOff=0,monDay=0,edgeN=0;
  for(let d=0;d<N;d++){
    const v=row[d];if(v<0)continue;const w=(d/7)|0;
    n++;mins+=sh.net[v];c.wk[w]+=sh.net[v];c.wc[w]++;c.bm[(w/BLOCK_WEEKS)|0]+=sh.net[v];
    if(sh.mid[v]<=EDGE_TOL)edgeN++;
    if(sh.eve[v])ev++;else day++;
    if(m.days[d].we){we++;if(sh.eve[v])weEve++;}
    else if(d%7===4){if(sh.eve[v]){friEve++;if(!m.wkWork[p*WK+w]){let f=0;while(f<m.loLen&&row[(d+1+f)%N]<0)f++;if(f<m.loLen)friOff++;}}}
    else if(d%7===0&&!sh.eve[v])monDay++;
    late+=sh.late[v];mid+=sh.mid[v];
    if(m.grp[b+d]!==hg)away++;
  }
  // 1. Dygnsvila (11 h lag, 14 h snabb återhämtning)
  let minGap=1e9,quick=0;
  for(let d=0;d<N;d++){const v=row[d];if(v<0)continue;const pv=row[(d+N-1)%N];if(pv<0)continue;
    const gap=1440+sh.st[v]-sh.en[pv];if(gap<minGap)minGap=gap;
    if(gap<m.dailyRest){out&&out.push(I('hard',d,`För kort dygnsvila, ${h1(gap)} h (minst ${DAILY_REST} h)`));}
    else if(gap<QUICK_REST*60)quick++;}
  // 2. Veckovila (36 h inom varje kalendervecka)
  const best=m.tmp;best.fill(0);let first=-1,prevEnd=0;
  const gapRec=(a,bb)=>{const w0=Math.floor(a/10080),w1=Math.floor((bb-1)/10080);
    for(let k=w0;k<=w1;k++){const ws=k*10080,len=Math.min(bb,ws+10080)-Math.max(a,ws),ww=((k%WK)+WK)%WK;if(len>best[ww])best[ww]=len;}};
  for(let d=0;d<N;d++){const v=row[d];if(v<0)continue;const s=d*1440+sh.st[v];if(first<0)first=s;else gapRec(prevEnd,s);prevEnd=d*1440+sh.en[v];}
  if(first>=0)gapRec(prevEnd,first+N*1440);else best.fill(10080);
  let minWeek=1e9;
  for(let k=0;k<WK;k++){if(best[k]<minWeek)minWeek=best[k];
    if(best[k]<m.weeklyRest)out&&out.push(I('hard',k*7,`För kort veckovila vecka ${k+1}, ${h1(best[k])} h (minst ${WEEKLY_REST} h)`,{w:k}));}
  // 3. Timmar per fyraveckorsperiod
  const tg=m.blockT[p];
  for(let bk=0;bk<NB;bk++){const dev=c.bm[bk]-tg;
    if(out&&Math.abs(dev)>=15)out.push(I('soft',-1,`${NB>1?`Vecka ${bk*4+1}–${bk*4+4}: h`:'H'}ar ${fmtDur(c.bm[bk])} h, ska ha ${fmtDur(tg)} h`));}
  // 4. Helger och helgvila
  let wkMissing=0,wkRestMin=1e9,wkRestSum=0,wkRestN=0;
  for(let k=0;k<WK;k++){const sa=k*7+5,su=sa+1;
    if(m.wkWork[p*WK+k]){let miss=0;
      if(row[sa]<0&&m.lock[b+sa]!==-1)miss++;
      if(row[su]<0&&m.lock[b+su]!==-1)miss++;
      if(miss){wkMissing+=miss;out&&out.push(I('soft',sa,`Arbetshelg vecka ${k+1} saknar pass ${miss} dag${miss>1?'ar':''}`));}}
    else{
      if(row[sa]>=0||row[su]>=0)out&&out.push(I('hard',row[sa]>=0?sa:su,`Har pass under sin lediga helg vecka ${k+1}`));
      if(row[sa]<0&&row[su]<0){let bd=sa-1,ad=su+1,j=0;while(row[(bd+N)%N]<0&&j++<N)bd--;j=0;while(row[ad%N]<0&&j++<N)ad++;
        const bv=row[(bd+N)%N],av2=row[ad%N];if(bv>=0&&av2>=0){const r=(ad*1440+sh.st[av2])-(bd*1440+sh.en[bv]);if(r<wkRestMin)wkRestMin=r;wkRestSum+=r;wkRestN++;}}}}
  // 5. Arbetsdagar, block och långledighet (cykliskt)
  let sixWeeks=0,maxWeek=0;
  const cap=m.wkCap[p];
  for(let k=0;k<WK;k++){
    if(c.wc[k]>m.maxWD){sixWeeks++;out&&out.push(I('soft',k*7,`Arbetar ${c.wc[k]} dagar vecka ${k+1}`,{w:k}));}
    if(c.wk[k]>maxWeek)maxWeek=c.wk[k];
    if(c.wk[k]>cap+1)out&&out.push(I('soft',-1,`Vecka ${k+1} har ${fmtDur(c.wk[k])} h, högst ${fmtDur(Math.floor(cap/15)*15)} h`,{w:k}));
  }
  let f=-1;for(let d=0;d<N;d++){if(row[d]<0&&row[(d+N-1)%N]>=0){f=d;break;}}
  let singles=0,blocks=0,restBlocks=0,freeInBlocks=0,maxRun=0,longOff=0,maxOff=0,eveRun=0;
  const runEnd=(run,d)=>{blocks++;if(run>maxRun)maxRun=run;if(run>m.maxRow)out&&out.push(I('soft',d,`Arbetar ${run} dagar i rad (högst ${m.maxRow})`));};
  const freeEnd=free=>{if(free>maxOff)maxOff=free;if(free>=m.loLen)longOff++;if(free===1)singles++;else{restBlocks++;freeInBlocks+=free;}};
  if(f<0){if(n===N&&N>0)runEnd(N,N-1);}
  else{let run=0,free=0,er=0;
    for(let k=0;k<N;k++){const d=(f+k)%N,v=row[d];
      if(v<0){if(run>0){runEnd(run,(d+N-1)%N);run=0;}free++;er=0;}
      else{if(free>0){freeEnd(free);free=0;}run++;
        if(sh.eve[v]){if(++er>eveRun)eveRun=er;}else er=0;}}
    if(run>0)runEnd(run,(f+N-1)%N);
    if(free>0)freeEnd(free);}
  if(N>=28&&longOff<NB&&out)out.push(I('soft',-1,`Saknar ledighet om minst ${m.loLen} dagar i rad${NB>1?` i ${NB-longOff} av ${NB} perioder`:''}`));
  // 6. Vila runt ledigheten
  let edges=0,edgeRest=0;
  for(let d=0;d<N;d++){const v=row[d];if(v<0)continue;
    if(row[(d+1)%N]<0){edges++;edgeRest+=1440-sh.en[v];}
    if(row[(d+N-1)%N]<0){edges++;edgeRest+=sh.st[v];}}
  const blocks4=Array.from(c.bm);
  return {n,ev,we,day,mins,away,minGap,minWeek,maxWeek,maxRun,singles,quick,eveRun,weEve,friEve,friOff,monDay,late,mid,longOff,maxOff,
    blocks,restBlocks,freeInBlocks,free:N-n,wkMissing,sixWeeks,edges,edgeRest,wkRestMin,wkRestSum,wkRestN,edgeN,
    weeks:Array.from(c.wk),blocks4,hoursOk:blocks4.every(x=>Math.abs(x-tg)<15),blockPct:(N-n)?freeInBlocks/(N-n):1};
}

/* ENDA källan till sanning för sammanlagd rättvisebelastning (B) per person mot kollegor. */
function computeCohortTargets(pool){
  const avgOf=(ls,fn)=>ls.length?ls.reduce((u,x)=>u+fn(x),0)/ls.length:0;
  const wkH=x=>x.wkRestN?x.wkRestSum/x.wkRestN/60:0;
  const pe=pool.filter(y=>y.canEve),ep=pe.length?pe:pool;
  return {
    aN:avgOf(pool,y=>y.n),aRun:avgOf(pool,y=>y.maxRun),aPk:avgOf(pool,y=>y.maxWeek/60),aEr:avgOf(ep,y=>y.eveRun),
    aSg:avgOf(pool,y=>y.singles),aQk:avgOf(pool,y=>y.quick),aWk:avgOf(pool,wkH),aBp:avgOf(pool,y=>y.blockPct*100),
    aEv:avgOf(ep,y=>y.ev),aWe:avgOf(ep,y=>y.weEve),aFr:avgOf(ep,y=>y.friEve),aMo:avgOf(pool,y=>y.monDay),
    aLt:avgOf(ep,y=>y.late/60),aAw:avgOf(pool,y=>y.away)};
}
function evalBurden(s,t,canEve){
  const wh=s.wkRestN?s.wkRestSum/s.wkRestN/60:t.aWk;
  const bp=s.free?s.freeInBlocks/s.free*100:100;
  const restDev=.65*(s.singles-t.aSg)+.85*(s.quick-t.aQk)-.12*(wh-t.aWk)-.04*(bp-t.aBp);
  const loadDev=.55*(s.n-t.aN)+.65*(s.maxRun-t.aRun)+.2*(s.maxWeek/60-t.aPk)+(canEve?.3*(s.eveRun-t.aEr):0);
  const unsocDev=(canEve?.5*(s.ev-t.aEv)+.8*(s.weEve-t.aWe)+.95*(s.friEve-t.aFr)+.15*(s.late/60-t.aLt):0)+.7*(s.monDay-t.aMo)+.5*(s.away-t.aAw);
  return {restDev,loadDev,unsocDev,burden:restDev+loadDev+unsocDev};
}

function analyze(){
  const m=M,N=m.N,P=m.P,r=m.rules,st=m.S.settings,sh=m.sh,K=m.K;
  const persons=[],flags=new Uint8Array(Math.max(1,P*N));let hard=0,soft=0,dailyV=0,weeklyV=0;
  for(let p=0;p<P;p++){
    const out=[],s=evalPerson(p,out);
    let h=0;out.forEach(i=>{if(i.sev==='hard'){h++;if(i.text.startsWith('För kort dygnsvila'))dailyV++;if(i.text.includes('veckovila'))weeklyV++;
      if(i.d>=0&&i.w===undefined)flags[p*N+i.d]=2;}});
    hard+=h;soft+=out.length-h;
    persons.push(Object.assign({p,target:m.targetMin[p],blockTarget:m.blockT[p],pct:m.staff[p].pct,unit:m.unit[p],canEve:m.shareE[p]>0,
      issues:out,hard:h,soft:out.length-h,overDays:Math.max(0,s.n-m.nMin[p]),weekRatio:m.targetMin[p]?s.maxWeek/(m.targetMin[p]/m.WK):1},s));
  }
  const missG=m.G.map(()=>new Int16Array(N)),gapH=m.G.map(()=>new Float64Array(N)),gaps=[];
  let shortWd=0,shortWe=0,needWd=0,needWe=0;
  for(let d=0;d<N;d++)for(let g=0;g<m.nG;g++){const b=(d*m.nG+g)*K,we=m.days[d].we;let mx=0,mins=0,k0=-1,kmax=0;
    for(let k=0;k<=K;k++){const x=k<K?m.need[b+k]-m.cnt[b+k]:0;
      if(k<K){const nm=m.need[b+k]*sh.kLen[k];if(we)needWe+=nm;else needWd+=nm;}
      if(x>0){if(k0<0){k0=k;kmax=0;}kmax=Math.max(kmax,x);mins+=x*sh.kLen[k];if(x>mx)mx=x;}
      else if(k0>=0){gaps.push({d,g,from:sh.TP[k0],to:sh.TP[k],n:kmax});k0=-1;}}
    missG[g][d]=mx;gapH[g][d]=mins/60;if(we)shortWe+=mins;else shortWd+=mins;}
  let daySpread=0;
  for(let g=0;g<m.nG;g++)for(let k=0;k<K;k++){let mn=1e9,mx=-1;for(let d=0;d<N;d++){if(m.days[d].we)continue;const c=m.cnt[(d*m.nG+g)*K+k];if(c<mn)mn=c;if(c>mx)mx=c;}if(mx>=0&&mx-mn>daySpread)daySpread=mx-mn;}
  const gName=g=>`${m.U[m.G[g].unit].name} ${m.G[g].name}`;
  const todo=[];
  persons.forEach((x,p)=>{
    x.issues.filter(i=>i.sev==='hard').forEach(i=>todo.push({sev:'hard',p,d:i.w!==undefined?-1:i.d,text:i.text}));
    if(!x.hoursOk){const i=x.issues.find(i=>/ska ha /.test(i.text));if(i)todo.push({sev:'soft',p,d:-1,text:i.text});}});
  const gapItems=m.U.map(()=>[]);
  gaps.forEach(x=>{if(m.days[x.d].we)return;gapItems[m.G[x.g].unit].push({sev:'hard',p:-1,d:x.d,n:x.n,text:`${gName(x.g)}: ${x.n} ${x.n===1?'person':'personer'} saknas ${fmtHM(x.from)}–${fmtHM(x.to)}`});});
  m.U.forEach((u,ui)=>{const it=gapItems[ui];if(!it.length)return;
    if(it.length<=4)it.forEach(x=>todo.push(x));
    else todo.push({sev:'hard',p:-1,d:it[0].d,text:`${u.name}: bemanningen täcks inte på ${it.length} ställen på vardagar. Personalens timmar räcker inte till kurvan, eller så går passen inte ihop med vilan. Lägg till personal eller sänk kurvan under Inställningar.`});});
  const capacity={};
  m.U.forEach((u,ui)=>{let need=0;u.groups.forEach(g=>{for(let d=0;d<N;d++){const b=(d*m.nG+g)*K;for(let k=0;k<K;k++)need+=m.need[b+k]*sh.kLen[k];}});
    const staffMin=persons.reduce((a,x,p)=>a+(m.unit[p]===ui?x.target:0),0),present=staffMin*1.06,wkH=v=>Math.round(v/60/m.WK);
    capacity[u.id]={staff:wkH(staffMin),need:wkH(need)};
    if(staffMin&&present<need*.98)todo.push({sev:'hard',p:-1,d:-1,text:`${u.name}: personalen har cirka ${wkH(staffMin)} timmar per vecka men kurvan kräver cirka ${wkH(need)}. Lägg till personal eller sänk bemanningskurvan.`});});
  persons.forEach((x,p)=>{if(!m.av[p].length)todo.push({sev:'hard',p,d:-1,text:'Inga pass passar personens begränsningar. Ändra tiderna på personens sida.'});});
  if(shortWe)todo.push({sev:'vik',p:-1,d:-1,text:`${Math.round(shortWe/60)} timmar på helger går till vikarie.`});
  const ord={hard:0,vik:1,soft:2};todo.sort((a,b)=>ord[a.sev]-ord[b.sev]||((a.d<0?999:a.d)-(b.d<0?999:b.d)));
  const cnt=f=>persons.filter(f).length;
  const sumFree=persons.reduce((a,x)=>a+x.free,0),sumBlock=persons.reduce((a,x)=>a+x.freeInBlocks,0);
  const blockPct=sumFree?sumBlock/sumFree:1;
  const hoursOk=cnt(x=>x.hoursOk),sixW=persons.reduce((a,x)=>a+x.sixWeeks,0);
  const wkN=persons.reduce((a,x)=>a+x.wkRestN,0),wkSum=persons.reduce((a,x)=>a+x.wkRestSum,0),wkMinAll=P?Math.min(...persons.map(x=>x.wkRestMin)):0;
  const maxRun=P?Math.max(...persons.map(x=>x.maxRun)):0,singleMax=P?Math.max(...persons.map(x=>x.singles)):0,overMax=P?Math.max(...persons.map(x=>x.overDays)):0;
  const quickSum=persons.reduce((a,x)=>a+x.quick,0),maxWeekAll=P?Math.max(...persons.map(x=>x.maxWeek)):0;
  const maxRatio=P?Math.max(...persons.map(x=>x.weekRatio)):1;
  const minGapAll=P?Math.min(...persons.map(x=>x.minGap)):1e9,minWeekAll=P?Math.min(...persons.map(x=>x.minWeek)):1e9;
  const evShares=persons.filter((x,p)=>x.n&&m.shareE[p]>0).map(x=>x.ev/x.n),weN=persons.filter(x=>x.n).map(x=>x.we);
  const totN=persons.reduce((a,x)=>a+x.n,0),totAway=persons.reduce((a,x)=>a+x.away,0);
  const pill=(ok,tot)=>ok>=tot?'ok':'warn';
  const law=[
    {n:'§ 13',paper:`Dygnsvila minst ${DAILY_REST} timmar i följd`,how:'Arbetstidslagen 13 §. Kontrolleras mellan alla pass, även när grundschemat börjar om.',
     val:dailyV?`${dailyV} brister`:minGapAll<1e9?`Följs. Kortaste vila mellan två pass är ${h1(minGapAll)} h`:'Följs',st:dailyV?'bad':'ok'},
    {n:'§ 13',paper:'Vilan ska omfatta tiden 00–05',how:'Arbetstidslagen 13 §. Arbetsdagen ligger mellan 05 och 24, så inget pass ligger på natten.',val:'Följs',st:'ok'},
    {n:'§ 14',paper:`Veckovila minst ${WEEKLY_REST} timmar i följd varje vecka`,how:'Arbetstidslagen 14 §. Räknas inom varje kalendervecka, måndag till söndag.',
     val:weeklyV?`${weeklyV} brister`:minWeekAll<1e9?`Följs. Kortaste veckovila är ${Math.floor(minWeekAll/60)} h`:'Följs',st:weeklyV?'bad':'ok'},
    {n:'§ 15',paper:'Rast efter högst fem timmar',how:'Pass över fem timmar har 30 minuters rast och pass över tio timmar en timme. Rasten räknas inte som arbetstid.',val:'Följs',st:'ok'}];
  const rules=[];
  const addRule=(paper,how,val,st2)=>rules.push({n:rules.length+1,paper,how,val,st:st2});
  addRule('Bemanningskurvan täcks','Från varje tid i kurvan ska minst så många arbeta, fram till nästa tid. Personal utöver kurvan läggs helst på dagen.',
    (shortWd?`${fmtDur(shortWd)} h saknas på vardagar`:'Vardagar täcks helt')+' · '+(shortWe?`${fmtDur(shortWe)} h på helger går till vikarie`:'helger täcks helt')
      +(shortWd||shortWe?` (på ${m.WK} veckor)`:''),shortWd?'bad':shortWe?'warn':'ok');
  addRule('Jämn bemanning över veckan','Personal utöver kurvan sprids jämnt över vardagarna, så att det inte är många en dag och bara det nödvändiga en annan.',
    N&&P?`Vid samma tid skiljer det högst ${daySpread} ${daySpread===1?'person':'personer'} mellan två vardagar i en grupp`:'–',daySpread<=3?'ok':'warn');
  addRule('Personalen jobbar i sin egen grupp',{aldrig:'Ingen lånas till en annan grupp. Bara du flyttar personal mellan grupper.',behov:'Motorn lånar personal till en annan grupp i avdelningen bara när bemanningen kräver det. Mellan avdelningar flyttar bara du.',
    fritt:'Motorn får lägga personal i alla grupper i avdelningen. Mellan avdelningar flyttar bara du.'}[r.lend],
    totN?`${Math.round((1-totAway/totN)*100)} % av passen i hemgruppen`:'–','ok');
  addRule('Alla arbetar varannan helg','Systemet delar varje grupp i två lika stora helglag, udda och jämna veckor, så att alla arbetar lika många helger. Arbetshelg betyder både lördag och söndag.',
    weN.length?`${Math.min(...weN)===Math.max(...weN)?`Alla har ${weN[0]}`:`${Math.min(...weN)}–${Math.max(...weN)}`} helgpass · ${cnt(x=>!x.wkMissing)} av ${P} arbetar hela sina helger`:'–',pill(cnt(x=>!x.wkMissing),P));
  const lateSum=persons.reduce((a,x)=>a+x.late,0),edgeSum=persons.reduce((a,x)=>a+x.edgeN,0);
  addRule('Passen ligger först eller sist på dagen',`Ett pass börjar när arbetsdagen börjar eller slutar när den slutar, så att resten av dagen är fri. Pass mitt på dagen undviks. Hit räknas pass inom ${EDGE_TOL} minuter från dagens början eller slut.`,
    totN?`${edgeSum} av ${totN} pass · ${Math.round(lateSum/60/m.WK)} h per vecka efter 19`:'–',edgeSum>=totN*.95?'ok':'warn');
  const eveMax=P?Math.max(...persons.map(x=>x.eveRun)):0;
  addRule('Kvällarna fördelas rättvist',`Varje person tar sin andel av kvällspassen, de som slutar efter 19, på vardagar och på helger. Fler än ${EVE_ROW} kvällar i rad undviks, och fler än ${EVE_ROW+1} undviks starkt.`,
    evShares.length?`Kvällsandel ${Math.round(Math.min(...evShares)*100)}–${Math.round(Math.max(...evShares)*100)} % av passen · längst ${eveMax} kvällar i rad`:'–','ok');
  const rec=[
    {n:'A',paper:'Alla får exakt sina timmar varje fyraveckorsperiod',how:`Heltid ${String(st.fullTime).replace('.',',')} h per vecka, alltså ${fmtDur(st.fullTime*60*4)} h på fyra veckor. Motorn väljer passens längd så att timmarna går jämnt ut.`,
     val:`${hoursOk} av ${P} personer`,st:pill(hoursOk,P)},
    {n:'B',paper:'Ledighet i block om minst två dagar',how:'En ensam ledig dag mellan arbetsdagar ger sällan riktig återhämtning.',
     val:`${Math.round(blockPct*100)} % av ledigheten · högst ${singleMax} ${singleMax===1?'ensam ledig dag':'ensamma lediga dagar'} per person`,st:blockPct>=.85?'ok':'warn'},
    {n:'C',paper:`Högst ${r.maxRow} arbetsdagar i rad och högst ${r.maxWeekDays} av 7 dagar`,how:`Fler än fem dagar i en vecka undviks men är tillåtet upp till gränsen. Arbetsperioder om ${r.maxRow} dagar undviks också, så att alla får lika långa arbetsperioder. Sju dagar i rad undviks starkt.`,
     val:`Längsta arbetsperiod ${maxRun} dagar · ${sixW} ${sixW===1?'vecka':'veckor'} med fler än ${r.maxWeekDays} arbetsdagar`,st:maxRun<=r.maxRow&&!sixW?'ok':'warn'},
    {n:'D',paper:'Jämna veckor',how:`Timmarna sprids över perioden, så att ingen vecka blir mycket tyngre än snittet. Veckor över ${WEEK_MAX} timmar undviks starkt.`,
     val:`Tyngsta vecka ${fmtDur(maxWeekAll)} h, ${Math.round(maxRatio*100)} % av snittet`,st:maxRatio<=1+W.maxWeekPct/100+.01?'ok':'warn'},
    {n:'E',paper:`Minst ${QUICK_REST} timmars vila mellan två pass`,how:`Lagen kräver ${DAILY_REST} timmar. Ett morgonpass dagen efter ett kvällspass ger för kort nattsömn, så en arbetsperiod går från morgon mot kväll och inte tillbaka.`,
     val:quickSum?`${quickSum} ${quickSum===1?'gång':'gånger'} med kortare vila, hos ${cnt(x=>x.quick>0)} av ${P} personer`:'Följs för alla',st:quickSum?'warn':'ok'},
    {n:'F',paper:'Så få arbetsdagar som timmarna tillåter',how:'Långa pass ger fler lediga dagar. Ingen ska behöva komma in fler dagar än sina timmar kräver, och inte fler än någon annan med samma tjänstgöring.',
     val:P?(overMax?`Högst ${overMax} ${overMax===1?'dag':'dagar'} fler än det minsta möjliga på ${m.WK} veckor`:'Alla arbetar det minsta antalet dagar'):'–',st:overMax<=m.NB?'ok':'warn'},
    {n:'G',paper:'Lång vila runt ledigheten',how:'Sista passet före en ledighet slutar så tidigt som möjligt och första passet efter börjar så sent som möjligt. Lediga helger prioriteras, så den som är ledig i helgen slipper helst fredagskvällen.',
     val:wkN?`Lediga helger ger i snitt ${Math.round(wkSum/wkN/60)} h vila, kortast ${Math.floor(wkMinAll/60)} h`:'Inga lediga helger',st:'ok'},
    {n:'H',paper:`Alla får en långledighet om ${m.loLen===3?'tre':'fyra'} dagar`,how:`Varje fyraveckorsperiod förlängs en av de lediga helgerna till ${m.loLen===3?'tre dagar, fredag–söndag eller lördag–måndag':'fyra dagar, torsdag–söndag eller lördag–tisdag'}. Systemet fördelar platserna jämnt i varje grupp och helglag, så att alla får lika lång ledighet och frånvaron sprids över veckodagarna. Längre block än ${m.loLen===3?'tre':'fyra'} dagar undviks.`,
     val:`${cnt(x=>x.longOff>=m.NB)} av ${P} personer`,st:pill(cnt(x=>x.longOff>=m.NB),P)}];

  const actIdx=[];for(let p=0;p<P;p++)if(persons[p].n)actIdx.push(p);
  const act=actIdx.map(p=>persons[p]),actEve=act.filter(x=>x.canEve),mixedPct=new Set(act.map(x=>x.pct)).size>1;
  const fairRow=(n2,paper,how,f,opts)=>{opts=opts||{};
    const pool=opts.eve&&actEve.length?actEve:act,v=pool.map(f),h={};v.forEach(x=>h[x]=(h[x]||0)+1);
    const lo=v.length?Math.min(...v):0,hi=v.length?Math.max(...v):0,top=Object.keys(h).sort((a,b)=>h[b]-h[a]||a-b)[0],same=v.length?h[top]:0;
    const sum=v.reduce((a,b)=>a+b,0);
    let spread=hi-lo;
    if(mixedPct&&opts.fte&&pool.length){const byP=new Map();pool.forEach(x=>{const L=byP.get(x.pct)||[];L.push(f(x));byP.set(x.pct,L);});
      let ms=0,any=false;byP.forEach(L=>{if(L.length>1){any=true;ms=Math.max(ms,Math.max(...L)-Math.min(...L));}});if(any)spread=ms;}
    const notes=[];
    if(opts.eve&&actEve.length&&actEve.length<act.length)notes.push(`bland de ${actEve.length} som kan ta kväll`);
    if(mixedPct&&opts.fte)notes.push(`högst ±${spread} vid samma %`);
    const baseVal=lo===hi?`Lika för alla: ${lo}`:`${lo}–${hi} · ${same} av ${v.length} har ${top}`;
    return {n:n2,paper,how,lo,hi,same,sum,avg:v.length?sum/v.length:0,f,tot:v.length,eve:!!opts.eve,fte:!!opts.fte,
      cat:opts.cat||'unsoc',int:opts.int!==false,unit:opts.unit||'',goodHigh:!!opts.goodHigh,key:opts.key!==false,spread,
      val:notes.length?`${baseVal} (${notes.join(', ')})`:baseVal,st:spread<=(opts.tol??1)?'ok':'warn'};};
  const fair=[
    fairRow('1','Arbetsdagar','Antal pass per person i hela grundschemat.',x=>x.n,{fte:true,cat:'load'}),
    fairRow('2','Kvällspass','Pass som slutar på kvällen.',x=>x.ev,{eve:true,fte:true,cat:'unsoc'}),
    fairRow('3','Helgpass','Pass på lördag eller söndag.',x=>x.we,{fte:true,cat:'unsoc'}),
    fairRow('4','Kvällspass på helgen','Kvällspass på lördag eller söndag.',x=>x.weEve,{eve:true,fte:true,cat:'unsoc'}),
    fairRow('5','Fredagskvällar','Kvällspass på fredag.',x=>x.friEve,{eve:true,fte:true,cat:'unsoc'}),
    fairRow('6','Fredagskvällar före kort ledig helg','Kvällspass på fredag före en ledig helg som är kortare än långledigheten. Helst inga: fredagskvällen går till dem som arbetar helgen eller börjar sin långledighet på lördagen.',x=>x.friOff,{eve:true,cat:'unsoc',tol:0}),
    fairRow('7','Måndagsmorgnar','Morgonpass på måndag.',x=>x.monDay,{fte:true,cat:'unsoc'}),
    fairRow('8','Längsta arbetsperiod, dagar','Flest arbetsdagar i rad.',x=>x.maxRun,{cat:'load',unit:'d'}),
    fairRow('9','Längsta ledighet, dagar','Flest lediga dagar i rad.',x=>x.maxOff,{cat:'rest',unit:'d',goodHigh:true}),
    fairRow('10','Ensamma lediga dagar','Lediga dagar med arbete både dagen före och dagen efter.',x=>x.singles,{cat:'rest'}),
    fairRow('11','Kvällar i rad','Flest kvällspass i rad.',x=>x.eveRun,{eve:true,cat:'load'}),
    fairRow('12','Tyngsta vecka, timmar',`Enskild vecka med flest arbetstimmar (periodsnittet är alltid ${String(st.fullTime).replace('.',',')} h/v vid heltid).`,x=>Math.round(x.maxWeek/60),{fte:true,cat:'load',int:false,unit:'h',tol:4,key:false}),
    fairRow('13','Timmar efter kl. 19','Arbetstid efter kl. 19 i hela grundschemat.',x=>Math.round(x.late/60),{eve:true,fte:true,cat:'unsoc',int:false,unit:'h',tol:4,key:false}),
    fairRow('14',`Vila under ${QUICK_REST} timmar`,'Antal gånger vilan mellan två pass är kortare än så.',x=>x.quick,{cat:'rest'}),
    fairRow('15','Sammanhängande ledighet, %','Andel av lediga dagar som ligger i block om minst två dagar i följd.',x=>Math.round(x.blockPct*100),{cat:'rest',int:false,unit:'%',goodHigh:true,tol:10,key:false}),
    fairRow('16','Ledighetsblock (2+ dagar)','Antal sammanhängande ledigheter om minst två dagar i rad.',x=>x.restBlocks,{cat:'rest',goodHigh:true}),
    fairRow('17','Ledig helg, snitt timmar','Genomsnittlig sammanhängande vila under lediga helger.',x=>x.wkRestN?Math.round(x.wkRestSum/x.wkRestN/60):0,{cat:'rest',int:false,unit:'h',goodHigh:true,tol:6,key:false}),
    fairRow('18','Pass i annan grupp','Antal pass som lagts utanför den egna hemgruppen.',x=>x.away,{cat:'unsoc'})];

  const cohortMap=new Map();
  actIdx.forEach(p=>{const x=persons[p],k=`${x.unit}/${x.pct}`;(cohortMap.get(k)||cohortMap.set(k,[]).get(k)).push(p);});
  const cohorts=[...cohortMap.entries()].map(([key,idxs])=>{const f=persons[idxs[0]];
    return {key,unit:f.unit,pct:f.pct,idxs,label:`${m.U[f.unit].name} · ${f.pct} %`};});
  const wkH=x=>x.wkRestN?x.wkRestSum/x.wkRestN/60:0;
  let sumSqB=0,maxAbsB=0;
  actIdx.forEach(p=>{
    const s=persons[p],sameUP=actIdx.filter(q=>persons[q].unit===s.unit&&persons[q].pct===s.pct);
    const sameP=actIdx.filter(q=>persons[q].pct===s.pct);
    const diffU=m.U.length>1,diffP=mixedPct;
    let pIdxs=actIdx,peerTitle='Jämfört med andra';
    if((diffU||diffP)&&sameUP.length>=2){pIdxs=sameUP;peerTitle=`Jämfört med andra · ${s.pct} % i ${m.U[s.unit].name} (${pIdxs.length} pers.)`;}
    else if(diffP&&sameP.length>=2){pIdxs=sameP;peerTitle=`Jämfört med andra · ${s.pct} % (${pIdxs.length} pers.)`;}
    const ps=pIdxs.map(q=>persons[q]),t=computeCohortTargets(ps);
    const {restDev,loadDev,unsocDev,burden}=evalBurden(s,t,s.canEve);
    sumSqB+=burden*burden;if(Math.abs(burden)>maxAbsB)maxAbsB=Math.abs(burden);
    const comps=[];
    const addC=(d,txt)=>{if(Math.abs(d)>=.35)comps.push({d,txt});};
    if(s.canEve){addC(.95*(s.friEve-t.aFr),s.friEve===0?'inga fredagskvällar':`${s.friEve} fredagskväll${s.friEve===1?'':'ar'}`);
      addC(.8*(s.weEve-t.aWe),s.weEve===0?'inga helgkvällar':`${s.weEve} helgkväll${s.weEve===1?'':'ar'}`);
      addC(.5*(s.ev-t.aEv),`${s.ev} kvällspass`);
      addC(.15*(s.late/60-t.aLt),`${Math.round(s.late/60)} h efter kl. 19`);}
    addC(.7*(s.monDay-t.aMo),s.monDay===0?'inga måndagsmorgnar':`${s.monDay} måndagsmorg${s.monDay===1?'on':'nar'}`);
    addC(.65*(s.singles-t.aSg),s.singles===0?'inga strödagar':`${s.singles} strödag${s.singles===1?'':'ar'}`);
    addC(.85*(s.quick-t.aQk),s.quick===0?'inga korta vilor':`${s.quick} kort${s.quick===1?' vila':'a vilor'}`);
    addC(.2*(s.maxWeek/60-t.aPk),s.maxWeek/60>t.aPk?`tyngre toppvecka (${Math.round(s.maxWeek/60)} h)`:`lättare toppvecka (${Math.round(s.maxWeek/60)} h)`);
    addC(-.12*(wkH(s)-t.aWk),wkH(s)<t.aWk?`kortare helgvila (${Math.round(wkH(s))} h)`:`längre helgvila (${Math.round(wkH(s))} h)`);
    addC(.5*(s.away-t.aAw),s.away===0?'bara i egen grupp':`${s.away} pass i annan grupp`);
    const heavy=comps.filter(c=>c.d>0).sort((a,b)=>b.d-a.d).slice(0,2).map(c=>c.txt);
    const light=comps.filter(c=>c.d<0).sort((a,b)=>a.d-b.d).slice(0,2).map(c=>c.txt);
    let note='Ligger mitt bland kollegorna';
    if(heavy.length&&light.length)note=`${heavy.join(' och ')} vägs upp av ${light.join(' och ')}`;
    else if(heavy.length)note=`Har ${heavy.join(' och ')}`;
    else if(light.length)note=`Har ${light.join(' och ')}`;
    note=note[0].toUpperCase()+note.slice(1);
    const ab=Math.abs(burden);
    const label=ab<=.65?'I balans':burden>1.35?'Tyngre':burden>.65?'Lite tyngre':burden<-1.35?'Lättare':'Lite lättare';
    const cls=ab<=.65?'eq':burden>0?'hi':'lo';
    s.fair={burden,restDev,loadDev,unsocDev,label,cls,note,peerTitle,peerIdxs:pIdxs};
  });
  const rmsBurden=actIdx.length?Math.sqrt(sumSqB/actIdx.length):0;
  const keyRows=fair.filter(r=>r.key);
  let optN=0;
  keyRows.forEach(r=>{const st2=fairStatsFor(act,r,mixedPct);if(st2.opt==='equal'||st2.opt==='min')optN++;});
  const optRatio=keyRows.length?optN/keyRows.length:1;
  const fairScore=actIdx.length?Math.round(Math.max(40,Math.min(100,100-rmsBurden*7-Math.max(0,maxAbsB-1.1)*3-(1-optRatio)*14))):100;
  const fairLabel=fairScore>=92?'Mycket jämnt':fairScore>=82?'Jämnt':fairScore>=70?'Ganska jämnt':'Ojämnt';
  const fairSummary={score:fairScore,label:fairLabel,optN,keyN:keyRows.length,rmsBurden,maxAbsBurden:maxAbsB,cohorts,mixedPct};
  return {fair,fairSummary,persons,flags,missG,gapH,gaps,daySpread,capacity,todo,hard,soft,shortWd,shortWe,needWd,needWe,dailyV,weeklyV,rules,rec,law,hoursOk,blockPct,maxRun,minGapAll,totAway,totN};
}

function fairStatsFor(pool,row,mixedPct){
  const sub0=row.eve?pool.filter(x=>x.canEve):pool,sub=sub0.length?sub0:pool;
  const n=sub.length,vs=sub.map(row.f);
  if(!n)return {n:0,lo:0,hi:0,sum:0,avg:0,opt:'equal',optLabel:'–',optNote:'',buckets:[]};
  const lo=Math.min(...vs),hi=Math.max(...vs),sum=vs.reduce((a,b)=>a+b,0),avg=sum/n;
  const samePct=mixedPct!==undefined?!mixedPct:new Set(sub.map(x=>x.pct)).size<=1;
  let opt='spread',optLabel=`${lo}–${hi}${row.unit?' '+row.unit:''}`,optNote='';
  if(lo===hi){opt='equal';optLabel='Lika för alla';optNote=`Alla ${n} har exakt ${lo}${row.unit?' '+row.unit:''}`;}
  else if(row.int&&(!row.fte||samePct)&&hi-lo===1&&lo===Math.floor(avg)&&hi===Math.ceil(avg)){
    const nHi=sum%n,nLo=n-nHi;
    opt='min';optLabel='Så jämnt det går';
    optNote=`${sum} på ${n} pers. kan inte delas jämnare: ${nLo} får ${lo} och ${nHi} får ${hi}`;}
  else if(hi-lo<=1){opt='tight';optLabel='Högst 1 i skillnad';optNote=`Skillnaden är högst 1 (${lo}–${hi})`;}
  const bMap=new Map();
  sub.forEach(x=>{const v=row.f(x);(bMap.get(v)||bMap.set(v,[]).get(v)).push(x);});
  const buckets=[...bMap.entries()].sort((a,b)=>a[0]-b[0]).map(([v,list])=>({v,list}));
  return {n,lo,hi,sum,avg,opt,optLabel,optNote,buckets,sub};
}

export { I, evalPerson, computeCohortTargets, evalBurden, analyze, fairStatsFor };
