// Regras estáticas do projeto, usando o TypeScript já instalado (sem dependências novas).
import ts from "typescript";
import {readdir,readFile} from "node:fs/promises";
import {join} from "node:path";
async function files(dir){
  const entries=await readdir(dir,{withFileTypes:true});
  return (await Promise.all(entries.map(e=>e.isDirectory()?files(join(dir,e.name)):[join(dir,e.name)]))).flat();
}
let issues=0;
for(const path of (await files("src")).filter(p=>/\.tsx?$/.test(p))){
  const content=await readFile(path,"utf8");
  const source=ts.createSourceFile(path,content,ts.ScriptTarget.Latest,true);
  function fail(pos,message){const {line}=source.getLineAndCharacterOfPosition(Math.max(0,pos));console.error(path+":"+(line+1)+": "+message);issues++;}
  for(const d of source.parseDiagnostics)fail(d.start??0,ts.flattenDiagnosticMessageText(d.messageText," "));
  if(/^<{7} |^={7}$|^>{7} /m.test(content))fail(0,"Marcador de conflito.");
  if(/\/\/\s*@ts-ignore\b/.test(content))fail(0,"Não suprima erros de TypeScript com @ts-ignore.");
  function visit(node){
    if(ts.isDebuggerStatement(node))fail(node.getStart(),"Remova debugger.");
    if(ts.isCallExpression(node)&&ts.isIdentifier(node.expression)&&node.expression.text==="eval")fail(node.getStart(),"Não use eval.");
    if(ts.isNewExpression(node)&&ts.isIdentifier(node.expression)&&node.expression.text==="Function")fail(node.getStart(),"Não construa código dinâmico.");
    ts.forEachChild(node,visit);
  }
  visit(source);
}
if(issues)process.exitCode=1;
else console.log("Lint de sintaxe e regras de segurança do frontend: aprovado.");
