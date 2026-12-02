import {test} from 'node:test'; import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
const repo=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
test('bootstrap rechaza hash alterado antes de extraer o ejecutar y limpia temporal',()=> {
 const r=fs.mkdtempSync('C:/Users/Teba/AppData/Local/hermes/cache/scratch/teba-inst-hash-');
 const env={...process.env,USERPROFILE:r,LOCALAPPDATA:r,HOME:r,TEMP:r,TMP:r,TEBA_KB_DRY_SYSTEM:'1'};delete env.TEBA_KB_TOKEN;
 const script=fs.readFileSync(path.join(repo,'instalar.ps1'),'utf8').replace(/\$sha256Fijado = '[^']*'/,`$$sha256Fijado = '${'0'.repeat(64)}'`);
 try {const p=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',`function Invoke-WebRequest {param($Uri,$OutFile,[switch]$UseBasicParsing) [IO.File]::WriteAllText($OutFile,'contenido alterado')}; ${script}`],{env,encoding:'utf8'});assert.notEqual(p.status,0);assert.match(p.stderr,/SHA-256/);assert.ok(!fs.readdirSync(r).some(n=>n.startsWith('teba-nabek-instalador-')));}finally{fs.rmSync(r,{recursive:true,force:true});}
});
test('emisor tiene sintaxis válida en PowerShell 5.1',()=> {
 const p=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',`$errores=$null;$tokens=$null;[Management.Automation.Language.Parser]::ParseFile('${path.join(repo,'scripts/emitir-version.ps1').replaceAll("'","''")}',[ref]$tokens,[ref]$errores)|Out-Null;if($errores.Count){$errores|ForEach-Object{$_.Message};exit 1}`],{encoding:'utf8'});assert.equal(p.status,0,p.stdout+p.stderr);
});
