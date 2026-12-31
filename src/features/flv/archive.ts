import JSZip from "jszip";

const LIMIT=5_000_000, PART=8_000_000, TOTAL=24_000_000;
const invalid=()=>new Error("Use uma planilha FLV XLSX válida, com uma aba, até 11 colunas e 10.000 linhas, sem conteúdo ativo ou compactação excessiva.");

// Validate central directory before any decompression. No ZIP64/multi-volume
// support is needed for files limited to 5 MB.
function directory(bytes:Uint8Array){
  if(bytes.length<22||bytes.length>LIMIT)throw invalid();
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const u16=(p:number)=>view.getUint16(p,true),u32=(p:number)=>view.getUint32(p,true);
  let e=bytes.length-22;
  for(;e>=Math.max(0,bytes.length-65557);e--)if(u32(e)===0x06054b50&&e+22+u16(e+20)===bytes.length)break;
  if(e<Math.max(0,bytes.length-65557)||u16(e+4)||u16(e+6))throw invalid();
  const count=u16(e+10),size=u32(e+12),start=u32(e+16);
  if(!count||count>250||u16(e+8)!==count||start+size!==e)throw invalid();
  let p=start,total=0;
  const entries=new Map<string,number>(), seen=new Set<string>(), decoder=new TextDecoder("utf-8",{fatal:true});
  for(let i=0;i<count;i++){
    if(p+46>e||u32(p)!==0x02014b50)throw invalid();
    const flags=u16(p+8),method=u16(p+10),compressed=u32(p+20),length=u32(p+24);
    const n=u16(p+28),extra=u16(p+30),comment=u16(p+32),local=u32(p+42);
    if(p+46+n+extra+comment>e||flags&1||![0,8].includes(method)||u16(p+34)||length>PART||(total+=length)>TOTAL||
       (length>1_000_000&&length>1000*Math.max(compressed,1)))throw invalid();
    const name=decoder.decode(bytes.subarray(p+46,p+46+n)),lower=name.toLowerCase();
    if(!name||name.startsWith("/")||name.includes("\\")||name.includes(":")||
       name.replace(/\/$/,"").split("/").some(x=>!x||x==="."||x==="..")||/[\x00-\x1f\x7f]/.test(name)||
       seen.has(lower)||/vbaproject|^_xmlsignatures\/|^xl\/(externallinks|activex|embeddings)\/|\.bin$/i.test(name))throw invalid();
    if(local+30>start||u32(local)!==0x04034b50||u16(local+6)!==flags||u16(local+8)!==method)throw invalid();
    const ln=u16(local+26),le=u16(local+28),data=local+30+ln+le;
    if(ln!==n||data+compressed>start||decoder.decode(bytes.subarray(local+30,local+30+ln))!==name)throw invalid();
    seen.add(lower);entries.set(name,length);
    p+=46+n+extra+comment;
  }
  if(p!==e||!entries.has("[Content_Types].xml")||!entries.has("xl/workbook.xml"))throw invalid();
  return entries;
}

function checkSheet(text:string){
  if(/<!DOCTYPE|<!ENTITY/i.test(text))throw invalid();
  const xml=new DOMParser().parseFromString(text,"application/xml");
  if(xml.getElementsByTagName("parsererror").length)throw invalid();
  function checkRef(ref:string){
    if(!/^[A-K](?:[1-9][0-9]{0,3}|10000)$/.test(ref))throw invalid();
  }
  for(const tag of ["c","mergeCell","dimension"]){
    for(const element of Array.from(xml.getElementsByTagNameNS("*",tag))){
      const ref=element.getAttribute(tag==="c"?"r":"ref");
      if(!ref)throw invalid();
      ref.split(":").forEach(checkRef);
    }
  }
  for(const row of Array.from(xml.getElementsByTagNameNS("*","row"))){
    const n=Number(row.getAttribute("r"));if(!Number.isInteger(n)||n<1||n>10000)throw invalid();
  }
  for(const col of Array.from(xml.getElementsByTagNameNS("*","col"))){
    const a=Number(col.getAttribute("min")),b=Number(col.getAttribute("max"));
    if(!Number.isInteger(a)||!Number.isInteger(b)||a<1||b<a||b>11)throw invalid();
  }
}

export async function validateWorkbookArchive(data:ArrayBuffer){
  const bytes=new Uint8Array(data);
  const entries=directory(bytes);
  const zip=await JSZip.loadAsync(bytes);
  const sheets=Object.keys(zip.files).filter(n=>/^xl\/worksheets\/[^/]+\.xml$/i.test(n));
  if(sheets.length!==1)throw invalid();
  for(const [name,length] of entries){
    if(name.endsWith("/"))continue;
    const part=zip.file(name);if(!part)throw invalid();
    // Stream actual bytes and stop at the declared size; do not trust metadata
    // alone. Only retain the worksheet and relationships for structural checks.
    const inspect=name===sheets[0]||name.endsWith(".rels")||name==="xl/workbook.xml";
    const chunks:Uint8Array[]=[];let actual=0;
    await new Promise<void>((resolve,reject)=>{
      // JSZip documents internalStream but its bundled JSZipObject declaration omits it.
      type ChunkStream={
        on(event:"data",callback:(chunk:Uint8Array)=>void):ChunkStream;
        on(event:"error",callback:(error:Error)=>void):ChunkStream;
        on(event:"end",callback:()=>void):ChunkStream;
        pause():void;resume():void;
      };
      const stream=(part as unknown as {internalStream(type:"uint8array"):ChunkStream}).internalStream("uint8array");
      stream.on("data",(chunk:Uint8Array)=>{
        actual+=chunk.length;
        if(actual>length||actual>PART){stream.pause();reject(invalid());return;}
        if(inspect)chunks.push(chunk);
      }).on("error",reject).on("end",()=>actual===length?resolve():reject(invalid())).resume();
    });
    if(inspect){
      const raw=new Uint8Array(actual);let offset=0;
      for(const chunk of chunks){raw.set(chunk,offset);offset+=chunk.length;}
      const xml=new TextDecoder().decode(raw);
      if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw invalid();
      if(name===sheets[0])checkSheet(xml);
      else if(name.endsWith(".rels")&&/TargetMode\s*=\s*["']External["']/i.test(xml))throw invalid();
    }
  }
}
