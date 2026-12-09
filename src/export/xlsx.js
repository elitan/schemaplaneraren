/* ================= Native OOXML (.xlsx) export utan externa bibliotek =================
   Bygger en standardkompatibel Excel-fil (OOXML + ZIP) direkt i webbläsaren med inbyggd
   CompressionStream('deflate-raw') — eller okomprimerad ZIP (store) som reserv.
   Ersätter 882 KB SheetJS med ~4 KB egen kod utan externa beroenden. */
const XLSX_CRC=(()=>{const t=new Uint32Array(256);for(let i=0;i<256;i++){let c=i;for(let k=0;k<8;k++)c=(c&1)?(0xedb88320^(c>>>1)):(c>>>1);t[i]=c>>>0;}return t;})();
function xlsxCrc32(u8){let c=0xffffffff;for(let i=0;i<u8.length;i++)c=XLSX_CRC[(c^u8[i])&0xff]^(c>>>8);return(c^0xffffffff)>>>0;}
function xlsxXmlEsc(s){
  return String(s??'')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g,'')
    .replace(/[<>&"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c]));
}
function xlsxColName(c){let s='';for(c++;c>0;c=Math.floor((c-1)/26))s=String.fromCharCode(65+(c-1)%26)+s;return s;}

async function xlsxDeflateRaw(u8){
  if(typeof CompressionStream==='undefined')return {data:u8,method:0};
  try{
    const cs=new CompressionStream('deflate-raw');
    const w=cs.writable.getWriter();
    const resP=new Response(cs.readable).arrayBuffer();
    await w.write(u8);await w.close();
    const out=new Uint8Array(await resP);
    return {data:out,method:8};
  }catch(e){return {data:u8,method:0};}
}

async function xlsxBuildZip(files){
  const enc=new TextEncoder(),parts=[],central=[];let offset=0,tot=0;
  for(const [name,content] of files){
    const nameB=enc.encode(name),raw=enc.encode(content),crc=xlsxCrc32(raw);
    const {data:comp,method}=await xlsxDeflateRaw(raw);
    const lh=new Uint8Array(30),lv=new DataView(lh.buffer);
    lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(8,method,true);lv.setUint16(12,0x0021,true);
    lv.setUint32(14,crc,true);lv.setUint32(18,comp.length,true);lv.setUint32(22,raw.length,true);lv.setUint16(26,nameB.length,true);
    parts.push(lh,nameB,comp);tot+=lh.length+nameB.length+comp.length;
    const ch=new Uint8Array(46),cv=new DataView(ch.buffer);
    cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(10,method,true);cv.setUint16(14,0x0021,true);
    cv.setUint32(16,crc,true);cv.setUint32(20,comp.length,true);cv.setUint32(24,raw.length,true);
    cv.setUint16(28,nameB.length,true);cv.setUint32(42,offset,true);
    central.push(ch,nameB);
    offset+=lh.length+nameB.length+comp.length;
  }
  const cdLen=central.reduce((a,b)=>a+b.length,0);
  const eocd=new Uint8Array(22),ev=new DataView(eocd.buffer);
  ev.setUint32(0,0x06054b50,true);ev.setUint16(8,files.length,true);ev.setUint16(10,files.length,true);
  ev.setUint32(12,cdLen,true);ev.setUint32(16,offset,true);
  const out=new Uint8Array(tot+cdLen+22);let pos=0;
  for(const p of parts){out.set(p,pos);pos+=p.length;}
  for(const p of central){out.set(p,pos);pos+=p.length;}
  out.set(eocd,pos);
  return out;
}

function xlsxSheetXml(aoa,cols,pctCols){
  const colsXml=cols?`<cols>${cols.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols>`:'';
  const rowsXml=aoa.map((row,r)=>{
    if(!row.length)return '';
    const cells=row.map((v,c)=>{
      if(v===''||v==null)return '';
      const ref=xlsxColName(c)+(r+1);
      if(typeof v==='number'&&isFinite(v)){
        const st=r>=3&&pctCols&&pctCols.has(c)?' s="1"':'';
        return `<c r="${ref}"${st}><v>${v}</v></c>`;
      }
      return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xlsxXmlEsc(v)}</t></is></c>`;
    }).join('');
    return `<row r="${r+1}">${cells}</row>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${colsXml}<sheetData>${rowsXml}</sheetData></worksheet>`;
}

async function buildXlsxBytes(sheets){
  const files=[
    ['[Content_Types].xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s,i)=>`<sheet name="${xlsxXmlEsc(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="1"><fill><patternFill patternType="none"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf xfId="0"/><xf xfId="0" numFmtId="9" applyNumberFormat="1"/></cellXfs></styleSheet>`]
  ];
  sheets.forEach((s,i)=>files.push([`xl/worksheets/sheet${i+1}.xml`,xlsxSheetXml(s.aoa,s.cols,s.pctCols)]));
  return xlsxBuildZip(files);
}

export { buildXlsxBytes };
