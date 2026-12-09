/* ---------- inbyggd PDF-skrivare (utan externa bibliotek) ----------
   Genererar en giltig PDF 1.4 i A4 liggande (841.89 x 595.28 pt) med en vecka per sida
   för en vald avdelning. Använder standardtypsnitten Helvetica / Helvetica-Bold med
   WinAnsiEncoding så att svenska tecken (åäöÅÄÖ), tankstreck och mittpunkt fungerar överallt. */

const PDF_WINANSI={
  0x2013:0x96,0x2014:0x97,0x2022:0x95,0x2018:0x91,0x2019:0x92,
  0x201C:0x93,0x201D:0x94,0x2026:0x85,0x20AC:0x80,0x0160:0x8A,
  0x0161:0x9A,0x017D:0x8E,0x017E:0x9E,0x0152:0x8C,0x0153:0x9C,0x0178:0x9F,
};

function pdfEncodeStr(s){
  let out='(';
  const str=String(s??'');
  for(let i=0;i<str.length;i++){
    let code=str.charCodeAt(i);
    let b=null;
    if(code>=32&&code<=126)b=code;
    else if(code>=160&&code<=255)b=code;
    else if(PDF_WINANSI[code]!=null)b=PDF_WINANSI[code];
    else{
      const base=str[i].normalize('NFD').replace(/[\u0300-\u036f]/g,'');
      const c2=base.charCodeAt(0);
      b=(c2>=32&&c2<=126)?c2:63;
    }
    if(b===40||b===41||b===92)out+='\\'+String.fromCharCode(b);
    else if(b<32||b>=127)out+='\\'+b.toString(8).padStart(3,'0');
    else out+=String.fromCharCode(b);
  }
  return out+')';
}

function pdfTextWidth(s,fs,bold){
  let w=0;
  const str=String(s??'');
  for(let i=0;i<str.length;i++){
    const c=str[i];
    if('iljtIfr.,:;!| '.includes(c))w+=0.28;
    else if('mwMW'.includes(c))w+=0.82;
    else if(c>='A'&&c<='Z'||'ÅÄÖÉÜ'.includes(c))w+=0.68;
    else w+=0.54;
  }
  return w*fs*(bold?1.05:1);
}

function pdfTrunc(s,maxPt,fs,bold){
  const str=String(s??'');
  if(pdfTextWidth(str,fs,bold)<=maxPt)return str;
  let lo=0,hi=str.length;
  while(lo<hi){
    const mid=(lo+hi+1)>>1;
    if(pdfTextWidth(str.slice(0,mid)+'…',fs,bold)<=maxPt)lo=mid;else hi=mid-1;
  }
  return lo>0?str.slice(0,lo)+'…':'';
}

function pdfHexRgb(hex){
  const h=String(hex||'#2f5d8a').replace('#','');
  const n=parseInt(h.length===3?h.replace(/./g,c=>c+c):h,16)||0x2f5d8a;
  return [((n>>16)&255)/255,((n>>8)&255)/255,(n&255)/255];
}

function pdfNum(n){return Number(n).toFixed(2).replace(/\.00$/,'').replace(/(\.\d)0$/,'$1');}

/* Bygger en komplett PDF-fil som Uint8Array från en lista sidor med ritkommandon (PDF content streams). */
function assemblePdf(pageStreams,pageW,pageH){
  const chunks=[];
  let offset=0;
  const enc=new TextEncoder();
  const pushStr=s=>{const b=enc.encode(s);chunks.push(b);offset+=b.length;};
  const pushBytes=b=>{chunks.push(b);offset+=b.length;};

  // Header med binär kommentar enligt PDF-spec
  pushBytes(new Uint8Array([0x25,0x50,0x44,0x46,0x2D,0x31,0x2E,0x34,0x0A,0x25,0xE2,0xE3,0xCF,0xD3,0x0A]));

  const offsets=[0]; // index 1..N
  const nPages=pageStreams.length;
  const firstPageObj=5;
  const kids=[];
  for(let i=0;i<nPages;i++)kids.push(`${firstPageObj+i*2} 0 R`);

  const addObj=body=>{offsets.push(offset);pushStr(`${offsets.length-1} 0 obj\n${body}\nendobj\n`);};

  addObj('<< /Type /Catalog /Pages 2 0 R >>');
  addObj(`<< /Type /Pages /Kids [ ${kids.join(' ')} ] /Count ${nPages} >>`);
  addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

  const mb=`0 0 ${pdfNum(pageW)} ${pdfNum(pageH)}`;
  for(let i=0;i<nPages;i++){
    const pageId=firstPageObj+i*2;
    const contentId=pageId+1;
    addObj(`<< /Type /Page /Parent 2 0 R /MediaBox [ ${mb} ] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`);
    const streamBytes=enc.encode(pageStreams[i]);
    offsets.push(offset);
    pushStr(`${contentId} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`);
    pushBytes(streamBytes);
    pushStr('\nendstream\nendobj\n');
  }

  const xrefPos=offset;
  pushStr(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for(let i=1;i<offsets.length;i++)pushStr(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
  pushStr(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`);

  const out=new Uint8Array(offset);
  let p=0;for(const c of chunks){out.set(c,p);p+=c.length;}
  return out;
}

/* Ritar ett grundschema för en avdelning i A4 liggande, en vecka per sida. */
function buildSchedulePdfBytes(spec){
  const W=841.89,H=595.28,M=28,UW=W-2*M;
  const accent=pdfHexRgb(spec.accent);
  const INK=[0.027,0.063,0.075],INK2=[0.27,0.27,0.27],MUTED=[0.365,0.416,0.392],FAINT=[0.65,0.69,0.67];
  const LINE=[0.878,0.902,0.882],LINE2=[0.804,0.835,0.812],SURF2=[0.957,0.965,0.957],WE_BG=[0.965,0.973,0.965];
  const KINDS_C=[
    {bg:[0.992,0.941,0.851],bar:[0.769,0.435,0.071]}, // Tidig/Dag
    {bg:[0.890,0.945,0.925],bar:[0.184,0.490,0.435]}, // Mellan
    {bg:[0.902,0.922,0.969],bar:[0.243,0.353,0.573]}, // Kväll
  ];
  const rgb=(c,op)=>`${pdfNum(c[0])} ${pdfNum(c[1])} ${pdfNum(c[2])} ${op}`;

  // Kolumnbredder: Personal + 7 dagar + Timmar = UW (785.89 pt)
  const nmW=152,hrW=52.89,dayW=(UW-nmW-hrW)/7;
  const colX=[M,M+nmW];
  for(let d=0;d<7;d++)colX.push(M+nmW+(d+1)*dayW);

  const pages=spec.pages||[];
  const streams=pages.map((pg,pi)=>{
    const ops=[];
    const fillRect=(x,yTop,w,h,c)=>ops.push(`${rgb(c,'rg')} ${pdfNum(x)} ${pdfNum(H-yTop-h)} ${pdfNum(w)} ${pdfNum(h)} re f`);
    const hLine=(x1,x2,yTop,lw,c)=>ops.push(`${rgb(c,'RG')} ${pdfNum(lw)} w ${pdfNum(x1)} ${pdfNum(H-yTop)} m ${pdfNum(x2)} ${pdfNum(H-yTop)} l S`);
    const text=(str,x,yBase,fs,bold,c,align)=>{
      let tx=x;
      if(align==='center')tx=x-pdfTextWidth(str,fs,bold)/2;
      else if(align==='right')tx=x-pdfTextWidth(str,fs,bold);
      ops.push(`BT ${rgb(c,'rg')} /${bold?'F2':'F1'} ${pdfNum(fs)} Tf ${pdfNum(tx)} ${pdfNum(H-yBase)} Td ${pdfEncodeStr(str)} Tj ET`);
    };

    // Sidhuvud
    let y=M;
    text(pdfTrunc(spec.unitName,UW-150,15,true),M,y+13,15,true,INK,'left');
    text(pdfTrunc(`${spec.orgTitle} · Grundschema · Arbetsdag ${spec.dayStart}–${spec.dayEnd}`,UW-150,9,false),M,y+25,9,false,MUTED,'left');
    text(`Vecka ${pg.weekNum} av ${spec.totalWeeks}`,W-M,y+15,13,true,accent,'right');
    y+=32;
    hLine(M,W-M,y,1.2,INK);
    y+=5;

    // Räkna rader för dynamisk radhöjd så varje vecka garanterat ryms på en A4-sida
    const footerH=22,theadH=18;
    const availH=(H-M-footerH)-(y+theadH);
    const numGroups=pg.groups.length;
    const staffCount=pg.groups.reduce((n,g)=>n+Math.max(1,g.rows.length),0);
    const ghH=Math.min(15.5,Math.max(11,availH/(staffCount+numGroups)*0.82));
    const rowH=Math.min(22,Math.max(10.5,(availH-numGroups*ghH)/Math.max(1,staffCount)));
    const fs=rowH>=18?9.4:rowH>=15?8.6:rowH>=12.5?7.9:7.1;
    const subFs=Math.max(6.0,fs-1.6);

    // Tabellhuvud
    for(let d=5;d<7;d++)fillRect(colX[1+d],y,dayW,theadH,WE_BG);
    text('Personal',M+4,y+12.5,9,true,INK2,'left');
    for(let d=0;d<7;d++)text(spec.dayNames[d],colX[1+d]+dayW/2,y+12.5,9,true,INK2,'center');
    text('Timmar',W-M-4,y+12.5,9,true,INK2,'right');
    y+=theadH;
    hLine(M,W-M,y,0.8,LINE2);

    // Grupper och personalrader
    pg.groups.forEach(gr=>{
      fillRect(M,y,UW,ghH,SURF2);
      hLine(M,W-M,y,0.5,LINE2);
      const gTitle=`${gr.name}`;
      const gCnt=` · ${gr.rows.length} ${gr.rows.length===1?'person':'personer'}`;
      const gfs=Math.min(9,fs+0.2);
      const gy=y+ghH*0.7;
      text(gTitle,M+5,gy,gfs,true,INK2,'left');
      text(gCnt,M+5+pdfTextWidth(gTitle,gfs,true),gy,gfs,false,MUTED,'left');
      y+=ghH;
      hLine(M,W-M,y,0.5,LINE2);

      if(!gr.rows.length){
        text(`Ingen personal i ${gr.name}.`,M+5,y+rowH*0.68,fs,false,MUTED,'left');
        y+=rowH;
        hLine(M,W-M,y,0.4,LINE);
        return;
      }

      gr.rows.forEach(r=>{
        for(let d=5;d<7;d++)fillRect(colX[1+d],y,dayW,rowH,WE_BG);
        const pctStr=`${r.pct} %`;
        const pctW=pdfTextWidth(pctStr,subFs,false)+6;
        const nmStr=pdfTrunc(r.name,nmW-pctW-8,fs,true);
        const baseY=y+rowH/2+fs*0.34;
        text(nmStr,M+4,baseY,fs,true,INK,'left');
        text(pctStr,M+nmW-6,baseY,subFs,false,MUTED,'right');

        for(let d=0;d<7;d++){
          const c=r.cells[d];
          const cx=colX[1+d];
          if(c){
            const kc=KINDS_C[c.kind]||KINDS_C[0];
            const padX=2,padY=Math.min(1.8,rowH*0.1);
            const bx=cx+padX,by=y+padY,bw=dayW-padX*2,bh=rowH-padY*2;
            fillRect(bx,by,bw,bh,kc.bg);
            fillRect(bx,by,2.2,bh,kc.bar);
            if(c.away&&rowH>=15.5){
              text(c.range,cx+dayW/2+1,y+rowH*0.46,fs-0.4,true,INK,'center');
              text(pdfTrunc('i '+c.away,bw-5,subFs-0.3,false),cx+dayW/2+1,y+rowH*0.82,subFs-0.3,false,INK2,'center');
            }else{
              const lbl=c.away?`${c.range} (${c.away})`:c.range;
              text(pdfTrunc(lbl,bw-5,fs-0.2,true),cx+dayW/2+1,baseY,fs-0.2,true,INK,'center');
            }
          }else{
            text('–',cx+dayW/2,baseY,fs,false,FAINT,'center');
          }
        }
        text(r.hours,W-M-4,baseY,fs-0.2,false,INK2,'right');
        y+=rowH;
        hLine(M,W-M,y,0.4,LINE);
      });
    });

    // Sidfot
    const fy=H-M-12;
    hLine(M,W-M,fy-6,0.5,LINE);
    let lx=M;
    spec.kindNames.forEach((kn,k)=>{
      const kc=KINDS_C[k]||KINDS_C[0];
      fillRect(lx,fy-1,9,7.5,kc.bg);
      fillRect(lx,fy-1,2.2,7.5,kc.bar);
      text(kn,lx+12,fy+5.5,8,false,MUTED,'left');
      lx+=12+pdfTextWidth(kn,8,false)+14;
    });
    text('– Ledig',lx,fy+5.5,8,false,MUTED,'left');
    text(`Sida ${pi+1} av ${pages.length}`,W-M,fy+5.5,8,false,MUTED,'right');

    return ops.join('\n');
  });

  return assemblePdf(streams,W,H);
}

export { buildSchedulePdfBytes };
