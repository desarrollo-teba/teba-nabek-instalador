import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {sistema} from '../lib/sistema.js';
test('no borra ni reemplaza tarea homónima ajena',()=> {
 const b=fs.mkdtempSync('C:/Users/Teba/AppData/Local/hermes/cache/scratch/teba-inst-tarea-');
 const p=path.join(b,'sistema-simulado.json'); const ajena={variables:{},path:[],tarea:{execute:'ajeno.exe',arguments:'otro'},acciones:[]}; fs.writeFileSync(p,JSON.stringify(ajena));
 try {assert.throws(()=>sistema(b,true).instalar(),/ajena/); sistema(b,true).desinstalar();assert.deepEqual(JSON.parse(fs.readFileSync(p)).tarea,ajena.tarea);} finally {fs.rmSync(b,{recursive:true,force:true});}
});
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
test('desinstalar rechaza base ajena y no sigue junctions ni inventario manipulado',()=> {
 const r=fs.mkdtempSync('C:/Users/Teba/AppData/Local/hermes/cache/scratch/teba-inst-propiedad-'); const base=path.join(r,'local','TEBA-NABEK'); const ajeno=path.join(r,'ajeno'); fs.mkdirSync(base,{recursive:true}); fs.mkdirSync(ajeno);fs.writeFileSync(path.join(ajeno,'conservar'),'ajeno');fs.writeFileSync(path.join(base,'documento'),'ajeno');
 const env={...process.env,USERPROFILE:path.join(r,'usuario'),HOME:path.join(r,'usuario'),LOCALAPPDATA:path.join(r,'local'),TEMP:r,TMP:r,TEBA_KB_DRY_SYSTEM:'1'};delete env.TEBA_KB_TOKEN;
 const ejecutar=()=>spawnSync(process.execPath,[fileURLToPath(new URL('../cli.js',import.meta.url)),'desinstalar','--si'],{env,encoding:'utf8'});
 try {
  assert.equal(ejecutar().status,1);assert.equal(fs.readFileSync(path.join(base,'documento'),'utf8'),'ajeno');
  fs.writeFileSync(path.join(base,'propiedad.json'),JSON.stringify({producto:'teba-nabek-instalador',formato:1}));
  fs.symlinkSync(ajeno,path.join(base,'junction'),'junction');const enlace=path.join(r,'externo');fs.symlinkSync(ajeno,enlace,'junction');fs.writeFileSync(path.join(base,'enlaces.json'),JSON.stringify([{ruta:enlace,destino:ajeno}]));
  const salida=ejecutar();assert.equal(salida.status,0,salida.stderr);assert.ok(!fs.existsSync(base));assert.ok(fs.existsSync(path.join(ajeno,'conservar')));assert.ok(fs.lstatSync(enlace).isSymbolicLink());
  fs.symlinkSync(ajeno,base,'junction');assert.equal(ejecutar().status,1);assert.ok(fs.existsSync(path.join(ajeno,'conservar')));
 } finally {fs.rmSync(r,{recursive:true,force:true});}
});
