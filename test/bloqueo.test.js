import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
const raiz=fs.mkdtempSync('C:/Users/Teba/AppData/Local/hermes/cache/scratch/teba-inst-lock-');
test('mutex: excluye rivales y se recupera al matar al propietario', async t=> {
  const { bloquear }=await import('../lib/bloqueo.js');
  const env={...process.env, USERPROFILE:raiz,LOCALAPPDATA:raiz,TEMP:raiz,TMP:raiz,TEBA_KB_DRY_SYSTEM:'1'}; delete env.TEBA_KB_TOKEN;
  const modulo=new URL('../lib/bloqueo.js',import.meta.url).href;
  const hijo=spawn(process.execPath,['--input-type=module','-e',`import { bloquear } from ${JSON.stringify(modulo)}; await bloquear(${JSON.stringify(raiz)}); console.log('listo'); setInterval(()=>{},1000);`],{env,stdio:['pipe','pipe','pipe']});
  await new Promise((resolve,reject)=> {hijo.stdout.once('data',resolve); hijo.once('exit',c=>reject(new Error('hijo '+c)));});
  await assert.rejects(bloquear(raiz),/otra operación/); hijo.kill(); await new Promise(r=>hijo.once('exit',r));
  await new Promise(r=>setTimeout(r,800)); const soltar=await bloquear(raiz); await soltar();
  t.after(()=>fs.rmSync(raiz,{recursive:true,force:true}));
});
