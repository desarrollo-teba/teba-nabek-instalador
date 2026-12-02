import {test} from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
test('diario restaura archivos, junction y sistema tras interrupción',async()=> {
 const {iniciar,recuperar,confirmar}=await import('../lib/transaccion.js');
 const b=fs.mkdtempSync('C:/Users/Teba/AppData/Local/hermes/cache/scratch/teba-inst-tx-');
 const v=path.join(b,'versiones','aaaaaaaaaaaa'); fs.mkdirSync(v,{recursive:true}); fs.writeFileSync(path.join(b,'estado.json'),'anterior'); fs.symlinkSync(v,path.join(b,'actual'),'junction');
 let sistema='antes';const sys={capturar:()=>sistema,restaurar:v=>{sistema=v;}};
 try {iniciar(b,sys,[]); fs.writeFileSync(path.join(b,'estado.json'),'nuevo'); sistema='después'; fs.unlinkSync(path.join(b,'actual')); recuperar(b,sys,()=>{},()=>{}); assert.equal(sistema,'antes');assert.equal(fs.readFileSync(path.join(b,'estado.json'),'utf8'),'anterior');assert.equal(fs.readlinkSync(path.join(b,'actual')),v); iniciar(b,sys,[]);confirmar(b); assert.ok(!fs.existsSync(path.join(b,'transaccion.json')));}finally {fs.rmSync(b,{recursive:true,force:true});}
});
