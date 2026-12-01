import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const repo = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const tar = path.join(process.env.SystemRoot, 'System32', 'tar.exe');
const secreto = 'token-falso-prueba-NUNCA-filtrar-123456';
const historialSalida = [];
function ejecutar(args, env) {
  return new Promise(resolve => {
    const p = spawn(process.execPath, [path.join(repo, 'cli.js'), ...args], { env, windowsHide: true });
    let texto = ''; p.stdout.on('data', x => texto += x); p.stderr.on('data', x => texto += x);
    p.on('close', code => { historialSalida.push(texto); resolve({ code, texto }); }); p.stdin.end();
  });
}
const leer = p => JSON.parse(fs.readFileSync(p, 'utf8'));
test('instalación limpia aislada con DPAPI real y API local', async t => {
  const raiz = fs.mkdtempSync('C:/Users/Teba/AppData/Local/hermes/cache/scratch/teba-inst-');
  const home = path.join(raiz, 'usuario'); const local = path.join(raiz, 'local');
  fs.mkdirSync(path.join(home, '.claude'), { recursive: true }); fs.mkdirSync(path.join(home, '.codex'), { recursive: true });
  const base = path.join(local, 'TEBA-NABEK'); let sha = 'a'.repeat(40); let valido = true; let descargas = 0; let moverRama = false;
  function fixture(skills) {
    const dir = path.join(raiz, 'fixture'); fs.rmSync(dir, { recursive: true, force: true });
    for (const nombre of skills) { fs.mkdirSync(path.join(dir, 'raiz', 'skills', nombre), { recursive: true }); fs.writeFileSync(path.join(dir, 'raiz', 'skills', nombre, 'SKILL.md'), '# Conocimiento de prueba'); }
    fs.mkdirSync(path.join(dir, 'raiz', 'data')); fs.writeFileSync(path.join(dir, 'raiz', 'data', 'ejemplo.txt'), 'Datos de prueba');
    const archivo = path.join(raiz, 'fixture.tar.gz'); execFileSync(tar, ['-czf', archivo, '-C', dir, 'raiz'], { env: { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: local, TMP: raiz, TEMP: raiz, TEBA_KB_TOKEN: '' }, windowsHide: true }); return fs.readFileSync(archivo);
  }
  let archivo = fixture(['uno', 'borrada', '_interna']);
  const servidor = http.createServer((req, res) => {
    if (!valido || req.headers.authorization !== `Bearer ${secreto}`) { res.writeHead(401); return res.end(secreto); }
    if (req.url.endsWith('/commits/main')) return res.end(JSON.stringify({ sha }));
    if (req.url.endsWith('/tarball/main')) { descargas++; res.writeHead(302, { Location: '/archivo' }); return res.end(); }
    if (req.url === '/archivo') { if (moverRama) sha = 'e'.repeat(40); return res.end(archivo); }
    res.end(JSON.stringify({ private: true }));
  });
  await new Promise(r => servidor.listen(0, '127.0.0.1', r));
  const env = { ...process.env, TMP: raiz, TEMP: raiz, HOME: home, USERPROFILE: home, LOCALAPPDATA: local, TEBA_KB_DRY_SYSTEM: '1', TEBA_KB_TOKEN: secreto, TEBA_KB_API: `http://127.0.0.1:${servidor.address().port}`, TEBA_KB_REPO: 'x/y' };
  t.after(() => { servidor.close(); fs.rmSync(raiz, { recursive: true, force: true }); });
  let r = await ejecutar([], env); assert.equal(r.code, 0, r.texto);
  assert.ok(fs.lstatSync(path.join(base, 'actual')).isSymbolicLink());
  for (const destino of ['.agents/skills/teba-nabek', '.claude/skills', '.codex/skills']) assert.ok(fs.lstatSync(path.join(home, destino, 'uno')).isSymbolicLink());
  assert.equal(leer(path.join(base, 'estado.json')).sha, sha);
  assert.equal(leer(path.join(base, 'sistema-simulado.json')).variables.TEBA_KB_ROOT, path.join(base, 'actual'));
  assert.ok(fs.existsSync(path.join(base, 'clave.dpapi')));
  await t.test('sin cambios no descarga y usa clave DPAPI guardada', async () => {
    const sinToken = { ...env }; delete sinToken.TEBA_KB_TOKEN;
    r = await ejecutar(['actualizar'], sinToken); assert.equal(r.code, 0, r.texto); assert.equal(descargas, 1);
  });
  await t.test('actualiza, retira skill eliminada y respeta carpeta ajena', async () => {
    fs.mkdirSync(path.join(home, '.claude/skills/nueva'), { recursive: true }); fs.writeFileSync(path.join(home, '.claude/skills/nueva/ajeno.txt'), 'no tocar');
    sha = 'b'.repeat(40); archivo = fixture(['uno', 'nueva']);
    r = await ejecutar(['actualizar'], env); assert.equal(r.code, 0, r.texto); assert.match(r.texto, /omite|omitió/i);
    assert.equal(leer(path.join(base, 'estado.json')).sha, sha);
    assert.ok(!fs.existsSync(path.join(home, '.codex/skills/borrada')));
    assert.ok(fs.existsSync(path.join(home, '.codex/skills/nueva/SKILL.md')));
    assert.equal(fs.readFileSync(path.join(home, '.claude/skills/nueva/ajeno.txt'), 'utf8'), 'no tocar');
  });
  await t.test('rechaza paquete roto sin cambiar la junction instalada', async () => {
    const anterior = sha; const paqueteAnterior = archivo; sha = 'c'.repeat(40); archivo = Buffer.from('no es un tarball');
    r = await ejecutar(['actualizar'], env); assert.equal(r.code, 1); assert.equal(leer(path.join(base, 'estado.json')).sha, anterior);
    assert.equal(path.basename(fs.readlinkSync(path.join(base, 'actual'))), anterior.slice(0,12));
    sha = anterior; archivo = paqueteAnterior;
  });
  await t.test('conserva solo dos versiones y excluye skills internas', async () => {
    sha = 'c'.repeat(40); archivo = fixture(['uno', 'nueva', '_interna']);
    r = await ejecutar(['actualizar'], env); assert.equal(r.code, 0, r.texto);
    assert.deepEqual(fs.readdirSync(path.join(base,'versiones')).sort(), ['bbbbbbbbbbbb','cccccccccccc']);
    assert.ok(!fs.existsSync(path.join(home,'.codex/skills/_interna')));
    assert.ok(!fs.existsSync(path.join(base,'descarga.tar.gz')));
  });
  await t.test('el comando instalado funciona sin npx', () => {
    const salida = execFileSync(process.env.ComSpec, ['/d','/s','/c',`""${path.join(base,'bin/teba-kb.cmd')}" estado"`], { env, encoding: 'utf8', windowsHide: true, windowsVerbatimArguments: true });
    assert.match(salida, /cccccccccccc/); historialSalida.push(salida);
  });
  await t.test('si main cambia durante la descarga no activa un SHA incorrecto', async () => {
    const anterior = sha; sha = 'd'.repeat(40); moverRama = true;
    try { r = await ejecutar(['actualizar'],env); assert.equal(r.code,1,r.texto); assert.equal(leer(path.join(base,'estado.json')).sha,anterior); }
    finally { moverRama = false; sha = anterior; }
  });
  await t.test('un bloqueo vivo impide dos actualizaciones simultáneas', async () => {
    fs.writeFileSync(path.join(base,'operacion.lock'),String(process.pid));
    try { r = await ejecutar(['actualizar'],env); assert.equal(r.code,1); assert.match(r.texto,/otra operación/); assert.equal(leer(path.join(base,'estado.json')).sha,sha); }
    finally { fs.rmSync(path.join(base,'operacion.lock'),{force:true}); }
  });
  await t.test('clave inválida no modifica versión ni filtra respuesta', async () => {
    valido = false; r = await ejecutar(['actualizar', '--clave-nueva'], env); assert.equal(r.code, 1); assert.match(r.texto, /pide una nueva clave a TI/); assert.ok(!r.texto.includes(secreto));
    assert.equal(leer(path.join(base, 'estado.json')).sha, sha); valido = true;
  });
  await t.test('estado informa tarea y destinos', async () => { r = await ejecutar(['estado'], env); assert.equal(r.code, 0); assert.match(r.texto, /Hermes|agentes/); assert.match(r.texto, /08:30/); });
  await t.test('red caída conserva versión instalada', async () => {
    r = await ejecutar(['actualizar', '--silencioso'], { ...env, TEBA_KB_API: 'http://127.0.0.1:1' }); assert.equal(r.code, 1); assert.equal(leer(path.join(base, 'estado.json')).sha, sha); assert.ok(fs.existsSync(path.join(base, 'actual/skills/uno/SKILL.md')));
  });
  await t.test('ningún archivo o salida contiene la clave en claro', () => {
    function revisar(dir) { for (const d of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, d.name); if (d.isSymbolicLink()) continue; if (d.isDirectory()) revisar(p); else if (d.name !== 'clave.dpapi') assert.ok(!fs.readFileSync(p).includes(Buffer.from(secreto)), p); } }
    revisar(raiz); for (const salida of historialSalida) assert.ok(!salida.includes(secreto));
  });
  await t.test('desinstala exclusivamente lo propio', async () => {
    r = await ejecutar(['desinstalar', '--si'], env); assert.equal(r.code, 0, r.texto); assert.ok(!fs.existsSync(base));
    assert.ok(fs.existsSync(path.join(home, '.claude/skills/nueva/ajeno.txt'))); assert.ok(!fs.existsSync(path.join(home, '.codex/skills/uno')));
  });
});
