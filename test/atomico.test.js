import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as adaptador from '../lib/sistema.js';
const { cambiarAtomico } = adaptador;
test('al fallar el renombrado limpia el provisional, conserva actual y permite alta inicial', () => {
  const base = fs.mkdtempSync('C:/Users/Teba/AppData/Local/hermes/cache/scratch/teba-inst-respaldo-');
  try {
    const actual = path.join(base, 'actual');
    const v1 = path.join(base, 'v1'); const v2 = path.join(base, 'v2');
    fs.mkdirSync(v1); fs.mkdirSync(v2);
    const fallo = () => { throw new Error('Fallo nativo forzado'); };
    adaptador.activarJunction(v1, actual, fallo);
    assert.equal(fs.readlinkSync(actual), v1);
    assert.throws(() => adaptador.activarJunction(v2, actual, fallo), /Fallo nativo forzado/);
    assert.equal(fs.readlinkSync(actual), v1);
    assert.ok(!fs.existsSync(actual + '.nuevo'));
    assert.deepEqual(fs.readdirSync(base), ['actual', 'v1', 'v2']);
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});
test('reemplazo atómico de junction conserva destino ante fallo y no deja hueco', () => {
  const base = fs.mkdtempSync('C:/Users/Teba/AppData/Local/hermes/cache/scratch/teba-inst-atomico-');
  const guardado = { ...process.env };
  Object.assign(process.env, { HOME: base, USERPROFILE: base, LOCALAPPDATA: base, TMP: base, TEMP: base, TEBA_KB_DRY_SYSTEM: '1' });
  try {
    for (const n of ['v1', 'v2']) { fs.mkdirSync(path.join(base,n)); fs.writeFileSync(path.join(base,n,'dato'), n); }
    fs.symlinkSync(path.join(base,'v1'),path.join(base,'actual'),'junction');
    fs.symlinkSync(path.join(base,'v2'),path.join(base,'nuevo'),'junction');
    // Repetir también con destino inexistente: un búfer nativo sin terminador
    // leía memoria ajena y generaba «actualdll» o fallaba de forma intermitente.
    for (let i = 0; i < 24; i++) {
      const destino = path.join(base, `destino con espacios ${i}`);
      cambiarAtomico(path.join(base, 'nuevo'), destino);
      assert.equal(fs.readFileSync(path.join(destino, 'dato'), 'utf8'), 'v2');
      fs.renameSync(destino, path.join(base, 'nuevo'));
    }
    cambiarAtomico(path.join(base,'nuevo'),path.join(base,'actual'));
    assert.equal(fs.readFileSync(path.join(base,'actual/dato'),'utf8'),'v2');
    assert.ok(!fs.existsSync(path.join(base,'nuevo')));
    assert.deepEqual(fs.readdirSync(base).filter(n => fs.lstatSync(path.join(base, n)).isSymbolicLink()), ['actual']);
    assert.throws(() => cambiarAtomico(path.join(base,'inexistente'),path.join(base,'actual')));
    assert.equal(fs.readFileSync(path.join(base,'actual/dato'),'utf8'),'v2');
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in guardado)) delete process.env[k];
    Object.assign(process.env, guardado);
    fs.rmSync(base,{recursive:true,force:true});
  }
});
