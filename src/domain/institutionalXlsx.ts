import JSZip from "jszip";
import {isInstitutionalHeader, normalize, storeCode, type Change, type TargetRow} from "./institutionalTriage";

const SHEET="Consolidação_Chamados";
const ROW=/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g;
const CELL=/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
const attr=(s:string,name:string)=>s.match(new RegExp("(?:^|\\s)"+name+'="([^"]*)"'))?.[1]??"";
function xmlDoc(xml:string){
  if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw new Error("XML não permitido.");
  const doc=new DOMParser().parseFromString(xml,"application/xml");
  if(doc.getElementsByTagName("parsererror").length)throw new Error("XML institucional inválido.");
  return doc;
}
function textNodes(node:Element){return Array.from(node.getElementsByTagNameNS("*","t")).map(n=>n.textContent??"").join("");}
function checkZip(bytes:ArrayBuffer){
  // Bound decompression before JSZip opens the archive, including unused worksheets.
  if(bytes.byteLength>25_000_000||bytes.byteLength<22)throw new Error("Envie um XLSX de até 25 MB.");
  const v=new DataView(bytes);let end=-1;
  for(let i=bytes.byteLength-22;i>=Math.max(0,bytes.byteLength-65557);i--)if(v.getUint32(i,true)===0x06054b50&&i+22+v.getUint16(i+20,true)===bytes.byteLength){end=i;break;}
  if(end<0||v.getUint16(end+4,true)||v.getUint16(end+6,true))throw new Error("Arquivo XLSX incompatível.");
  const count=v.getUint16(end+10,true);let p=v.getUint32(end+16,true),size=0;
  if(count>2000||count===0xffff||p> end||p+v.getUint32(end+12,true)!==end)throw new Error("Estrutura ZIP não suportada.");
  for(let i=0;i<count;i++){
    if(p+46>end||v.getUint32(p,true)!==0x02014b50||v.getUint16(p+8,true)&1)throw new Error("Arquivo compactado inválido ou criptografado.");
    const n=v.getUint32(p+24,true);size+=n;
    if(n>85_000_000||size>300_000_000)throw new Error("Planilha excede o limite de leitura segura.");
    p+=46+v.getUint16(p+28,true)+v.getUint16(p+30,true)+v.getUint16(p+32,true);
  }
  if(p!==end)throw new Error("Diretório ZIP incompatível.");
}
type Cell={attributes:string;body:string;raw:string;ref:string};
function cells(body:string){
  const result=new Map<string,Cell>();
  for(const m of body.matchAll(CELL)){const ref=attr(m[1],"r");if(result.has(ref))throw new Error("Célula duplicada: "+ref);result.set(ref,{attributes:m[1],body:m[2]??"",raw:m[0],ref});}
  return result;
}
function plain(cell:Cell|undefined,strings:string[]){
  if(!cell)return "";
  const type=attr(cell.attributes,"t"),v=cell.body.match(/<v>([\s\S]*?)<\/v>/)?.[1]??"";
  if(type==="s"){
    if(!/^\d+$/.test(v)||strings[Number(v)]===undefined)throw new Error("Índice de texto inválido em "+cell.ref);
    return strings[Number(v)];
  }
  if(type==="inlineStr")return textNodes(xmlDoc("<root>"+cell.body+"</root>").documentElement);
  return v.includes("&")?xmlDoc("<v>"+v+"</v>").documentElement.textContent??"":v;
}
const formula=(c:Cell|undefined)=>Boolean(c&&/<f(?:\s|>|\/)/.test(c.body));
function colIndex(s:string){return [...s].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0);}
function mergedAtL(xml:string){
  const result:[number,number][]=[];
  for(const m of xml.matchAll(/<mergeCell\b[^>]*\bref="([A-Z]+)(\d+):([A-Z]+)(\d+)"[^>]*\/?>/g)){
    if(colIndex(m[1])<=12&&colIndex(m[3])>=12)result.push([Number(m[2]),Number(m[4])]);
  }return result;
}
const editable=(c:Cell|undefined)=>!!c&&!formula(c)&&["s","inlineStr","str"].includes(attr(c.attributes,"t"))&&(
  /^<v>[^<]*<\/v>$/.test(c.body)||/^<is><t(?: xml:space="preserve")?>[^<]*<\/t><\/is>$/.test(c.body)
);
export type LocalWorkbook={rows:TargetRow[];export:(changes:Change[])=>Promise<Blob>};
export async function openInstitutional(bytes:ArrayBuffer):Promise<LocalWorkbook>{
  checkZip(bytes);
  const zip=await JSZip.loadAsync(bytes);
  if(Object.keys(zip.files).some(p=>p.startsWith("_xmlsignatures/")||/vbaProject\.bin$/i.test(p)))throw new Error("Modelo assinado ou com macros. Use o XLSX institucional não assinado.");
  const read=async(path:string)=>{const part=zip.file(path);if(!part)throw new Error("Parte XLSX ausente: "+path);return part.async("string");};
  const workbook=xmlDoc(await read("xl/workbook.xml"));
  const sheet=Array.from(workbook.getElementsByTagNameNS("*","sheet")).find(n=>n.getAttribute("name")===SHEET);
  if(!sheet)throw new Error("Aba Consolidação_Chamados não encontrada.");
  const id=sheet.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships","id");
  const relations=xmlDoc(await read("xl/_rels/workbook.xml.rels"));
  const relation=Array.from(relations.getElementsByTagNameNS("*","Relationship")).find(n=>n.getAttribute("Id")===id);
  const target=relation?.getAttribute("Target")??"";
  const path=target.startsWith("/")?target.slice(1):"xl/"+target;
  if(relation?.getAttribute("TargetMode")==="External"||!/^xl\/worksheets\/sheet\d+\.xml$/.test(path))throw new Error("Referência de aba incompatível.");
  const xml=await read(path);
  if(/<!DOCTYPE|<!ENTITY/i.test(xml)||/<sheetProtection\b/.test(xml))throw new Error("Aba protegida ou XML não permitido.");
  const sstPart=zip.file("xl/sharedStrings.xml");
  const originalSst=sstPart?await sstPart.async("string"):"";
  const strings=originalSst?Array.from(xmlDoc(originalSst).getElementsByTagNameNS("*","si")).map(textNodes):[];
  const merges=mergedAtL(xml);
  const rows:TargetRow[]=[];let header=false;const seen=new Set<number>();
  for(const match of xml.matchAll(ROW)){
    const n=Number(attr(match[1],"r"));
    if(!Number.isInteger(n)||n<7||n>100000||!match[2])continue;
    if(seen.has(n))throw new Error("Linha duplicada no XLSX.");seen.add(n);
    const data=cells(match[2]);
    const get=(c:string)=>plain(data.get(c+n),strings);
    if(n===7){
      header=isInstitutionalHeader(Array.from({length:16},(_,i)=>get(String.fromCharCode(65+i))));
      continue;
    }
    if(!header)continue;
    if(!get("D")&&!get("K"))continue;
    if(!storeCode(get("B"))||!/^\d+$/.test(get("D"))||!/^\d+$/.test(get("K")))continue;
    const identityFormula=["B","D","K"].some(c=>formula(data.get(c+n)));
    rows.push({row:n,store:get("B"),code:get("K"),plu:get("D"),description:get("E"),status:get("L"),editable:!identityFormula&&editable(data.get("L"+n))&&!merges.some(([a,b])=>a<=n&&n<=b)});
  }
  if(!header)throw new Error("Cabeçalho institucional incompatível na linha 7.");
  if(!rows.length)throw new Error("Nenhuma linha válida na aba institucional.");
  const byRow=new Map(rows.map(r=>[r.row,r]));
  return {rows,async export(changes){
    const wanted=new Map<number,Change>();
    for(const change of changes){
      const row=byRow.get(change.row);
      if(!row?.editable||normalize(row.status)!==normalize(change.before)||wanted.has(change.row)||!["APROVADO","REPROVADO"].includes(change.after))throw new Error("Destino inválido: L"+change.row);
      wanted.set(change.row,change);
    }
    if(!wanted.size)throw new Error("Não há alterações para exportar.");
    const shared=[...strings];let changed=0;
    const output=xml.replace(ROW,(raw,attributes:string,body:string|undefined)=>{
      const n=Number(attr(attributes,"r"));const change=wanted.get(n);if(!change||!body)return raw;
      const data=cells(body),cell=data.get("L"+n);
      if(!cell||!editable(cell)||normalize(plain(cell,strings))!==normalize(change.before))throw new Error("Destino mudou: L"+n);
      const type=attr(cell.attributes,"t");let nextBody:string;
      if(type==="s"){
        let index=shared.findIndex(s=>s===change.after);
        if(index<0){index=shared.length;shared.push(change.after);}
        nextBody="<v>"+index+"</v>";
      }else if(type==="inlineStr"){nextBody="<is><t>"+change.after+"</t></is>";}
      else nextBody="<v>"+change.after+"</v>";
      const replacement="<c"+cell.attributes+">"+nextBody+"</c>";
      changed++;
      return raw.replace(cell.raw,()=>replacement);
    });
    if(changed!==wanted.size)throw new Error("Nem todos os destinos foram encontrados. Nenhum arquivo gerado.");
    // Reload the original archive for every export; never mutate the original snapshot.
    const copy=await JSZip.loadAsync(bytes);
    const replacePart=(name:string,content:string)=>{
      const part=copy.file(name)!;
      copy.file(name,content,{createFolders:false,date:part.date,comment:part.comment??undefined,unixPermissions:part.unixPermissions??undefined,dosPermissions:part.dosPermissions??undefined});
    };
    replacePart(path,output);
    if(shared.length!==strings.length){
      if(!originalSst.includes("</sst>")||/<extLst\b/.test(originalSst))throw new Error("Tabela de textos incompatível.");
      let sst=originalSst.replace("</sst>",shared.slice(strings.length).map(s=>"<si><t>"+s+"</t></si>").join("")+"</sst>");
      sst=sst.replace(/(<sst\b[^>]*\buniqueCount=")\d+(")/,(_,a,b)=>a+shared.length+b);
      replacePart("xl/sharedStrings.xml",sst);
    }
    return copy.generateAsync({type:"blob",compression:"DEFLATE",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
  }};
}
