import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { cambiarAtomico } from '../lib/sistema.js';
test('reemplazo atómico de junction conserva destino ante fallo y no deja hueco', () => {
  const base = fs.mkdtempSync('C:/Users/Teba/AppData/Local/hermes/cache/scratch/teba-inst-atomico-');
  const guardado = { ...process.env };
  Object.assign(process.env, { HOME: base, USERPROFILE: base, LOCALAPPDATA: base, TMP: base, TEMP: base, TEBA_KB_DRY_SYSTEM: '1' });
  try {
    for (const n of ['v1', 'v2']) { fs.mkdirSync(path.join(base,n)); fs.writeFileSync(path.join(base,n,'dato'), n); }
    fs.symlinkSync(path.join(base,'v1'),path.join(base,'actual'),'junction');
    fs.symlinkSync(path.join(base,'v2'),path.join(base,'nuevo'),'junction');
    cambiarAtomico(path.join(base,'nuevo'),path.join(base,'actual'));
    assert.equal(fs.readFileSync(path.join(base,'actual/dato'),'utf8'),'v2');
    assert.ok(!fs.existsSync(path.join(base,'nuevo')));
    assert.throws(() => cambiarAtomico(path.join(base,'inexistente'),path.join(base,'actual')));
    assert.equal(fs.readFileSync(path.join(base,'actual/dato'),'utf8'),'v2');
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in guardado)) delete process.env[k];
    Object.assign(process.env, guardado);
    fs.rmSync(base,{recursive:true,force:true});
  }
});
