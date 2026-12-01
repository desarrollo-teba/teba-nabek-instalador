import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sistema } from '../lib/sistema.js';
import { spawnSync } from 'node:child_process';
test('el adaptador de tareas y registro tiene sintaxis válida en PowerShell 5', () => {
  const base = fs.mkdtempSync('C:/Users/Teba/AppData/Local/hermes/cache/scratch/teba-inst-parser-');
  try {
    const fuente = fs.readFileSync(new URL('../lib/sistema.js', import.meta.url),'utf8');
    const script = fuente.match(/return powershell\(`([\s\S]*?)`, JSON.stringify/)[1];
    const r = spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',"$e=$null; $t=$null; [System.Management.Automation.Language.Parser]::ParseInput([Console]::In.ReadToEnd(),[ref]$t,[ref]$e)|Out-Null; if($e.Count){exit 1}"], { input: script, encoding: 'utf8', windowsHide: true, env: { ...process.env, HOME: base, USERPROFILE: base, LOCALAPPDATA: base, TEMP: base, TMP: base, TEBA_KB_TOKEN: '' } });
    assert.equal(r.status,0,'El analizador de PowerShell rechazó el adaptador');
  } finally { fs.rmSync(base,{recursive:true,force:true}); }
});
test('capa simulada registra altas y bajas sin duplicar PATH ni borrar valores ajenos', () => {
  const base = fs.mkdtempSync('C:/Users/Teba/AppData/Local/hermes/cache/scratch/teba-inst-sistema-');
  try {
    const archivo = path.join(base,'sistema-simulado.json');
    fs.writeFileSync(archivo, JSON.stringify({ variables: { AJENA: 'conservar' }, path: ['C:\\Aplicacion-ajena'], tarea: false, acciones: [] }));
    const sys = sistema(base,true); sys.instalar(); sys.instalar();
    let s = JSON.parse(fs.readFileSync(archivo,'utf8'));
    assert.deepEqual(s.path,['C:\\Aplicacion-ajena',path.join(base,'bin')]); assert.equal(sys.tarea(),true);
    sys.desinstalar(); s = JSON.parse(fs.readFileSync(archivo,'utf8'));
    assert.deepEqual(s.variables,{ AJENA: 'conservar' }); assert.deepEqual(s.path,['C:\\Aplicacion-ajena']); assert.equal(sys.tarea(),false);
    assert.deepEqual(s.acciones,['instalar','instalar','desinstalar']);
  } finally { fs.rmSync(base,{recursive:true,force:true}); }
});
