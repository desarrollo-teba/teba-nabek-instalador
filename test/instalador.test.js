import { createHash } from 'node:crypto';
import { bloquear } from '../lib/bloqueo.js';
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
function ejecutar(args, env, paquete = repo) {
  return new Promise(resolve => {
    const p = spawn(process.execPath, [path.join(paquete, 'cli.js'), ...args], { env, windowsHide: true });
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
    if (/\/tarball\/[a-f0-9]{40}$/.test(req.url)) { descargas++; res.writeHead(302, { Location: '/archivo' }); return res.end(); }
    if (req.url === '/archivo') { if (moverRama) sha = 'e'.repeat(40); return res.end(archivo); }
    res.end(JSON.stringify({ private: true }));
  });
  await new Promise(r => servidor.listen(0, '127.0.0.1', r));
  const env = { ...process.env, TMP: raiz, TEMP: raiz, HOME: home, USERPROFILE: home, LOCALAPPDATA: local, TEBA_KB_DRY_SYSTEM: '1', TEBA_KB_TOKEN: secreto, TEBA_KB_API: `http://127.0.0.1:${servidor.address().port}`, TEBA_KB_REPO: 'x/y' };
  t.after(() => { servidor.close(); fs.rmSync(raiz, { recursive: true, force: true }); });
  const paquete = path.join(raiz, 'cache de npx con espacios', 'paquete instalador');
  fs.mkdirSync(path.join(paquete, 'lib'), { recursive: true });
  for (const archivo of ['cli.js', 'package.json', ...fs.readdirSync(path.join(repo,'lib')).map(n=>'lib/'+n)]) fs.copyFileSync(path.join(repo, archivo), path.join(paquete, archivo));
  // Se ejecuta fuera del repositorio, como desde una caché descargada por npx.
  let r = await ejecutar([], env, paquete); assert.equal(r.code, 0, r.texto);
  for (const archivo of ['cli.js', 'package.json', ...fs.readdirSync(path.join(repo,'lib')).map(n=>'lib/'+n)]) assert.equal(fs.readFileSync(path.join(base, 'app', archivo), 'utf8'), fs.readFileSync(path.join(paquete, archivo), 'utf8'));
  assert.ok(fs.lstatSync(path.join(base, 'actual')).isSymbolicLink());
  for (const destino of ['.agents/skills/teba-nabek', '.claude/skills', '.codex/skills']) assert.ok(fs.lstatSync(path.join(home, destino, 'uno')).isSymbolicLink());
  assert.equal(leer(path.join(base, 'estado.json')).sha, sha);
  assert.equal(leer(path.join(base, 'sistema-simulado.json')).variables.TEBA_KB_ROOT, path.join(base, 'actual'));
  assert.ok(fs.existsSync(path.join(base, 'clave.dpapi')));
  await t.test('arranque PowerShell descarga sin npm y limpia su carpeta temporal', async () => {
    const archivoPaquete = path.join(raiz, 'instalador.tar.gz');
    execFileSync(tar, ['-czf', archivoPaquete, '-C', path.dirname(paquete), path.basename(paquete)], { env: { ...env, TEBA_KB_TOKEN: '' }, windowsHide: true });
    const hash=createHash('sha256').update(fs.readFileSync(archivoPaquete)).digest('hex');
    const script = fs.readFileSync(path.join(repo, 'instalar.ps1'), 'utf8').replace(/\$sha256Fijado = '[^']*'/, `$$sha256Fijado = '${hash}'`);
    const codigo = `function Invoke-WebRequest { param($Uri,$OutFile,[switch]$UseBasicParsing) if($Uri -ne 'https://github.com/desarrollo-teba/teba-nabek-instalador/releases/download/v1.1.0/instalador.tar.gz'){throw 'URL inesperada'}; Copy-Item -LiteralPath '${archivoPaquete.replaceAll("'", "''")}' -Destination $OutFile }; ${script}`;
    const resultado = await new Promise(resolve => {
      const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', codigo], { env, windowsHide: true });
      let texto = ''; p.stdout.on('data', x => texto += x); p.stderr.on('data', x => texto += x); p.on('close', code => resolve({ code, texto })); p.stdin.end();
    });
    assert.equal(resultado.code, 0, resultado.texto); assert.match(resultado.texto, /ya est.*actualizado/);
    assert.ok(!fs.readdirSync(raiz).some(n => n.startsWith('teba-nabek-instalador-')));
    assert.ok(!resultado.texto.includes(secreto));
  });
  await t.test('depuración muestra la pila solo al solicitarla y no filtra la clave', async () => {
    r = await ejecutar(['comando-inválido'], { ...env, TEBA_KB_DEBUG: '1' });
    assert.equal(r.code, 1); assert.match(r.texto, /Error: Usa:/); assert.match(r.texto, /cli\.js:/); assert.ok(!r.texto.includes(secreto));
    r = await ejecutar(['comando-inválido'], env); assert.ok(!r.texto.includes('Error: Usa:'));
  });
  await t.test('sin cambios no descarga y usa clave DPAPI guardada', async () => {
    const sinToken = { ...env }; delete sinToken.TEBA_KB_TOKEN;
    r = await ejecutar(['actualizar'], sinToken); assert.equal(r.code, 0, r.texto); assert.equal(descargas, 1);
  });
  await t.test('repara una instalación fallida con estado guardado pero sin actual', async () => {
    fs.unlinkSync(path.join(base, 'actual'));
    r = await ejecutar([], env, paquete); assert.equal(r.code, 0, r.texto);
    assert.ok(fs.lstatSync(path.join(base, 'actual')).isSymbolicLink());
    assert.equal(leer(path.join(base, 'estado.json')).sha, sha);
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
  await t.test('descarga por SHA aunque main cambie durante la transferencia', async () => {
    const anterior = sha; sha = 'd'.repeat(40); moverRama = true;
    try { r = await ejecutar(['actualizar'],env); assert.equal(r.code,0,r.texto); assert.equal(leer(path.join(base,'estado.json')).sha,'d'.repeat(40)); }
    finally { moverRama = false; sha = 'd'.repeat(40); }
  });
  await t.test('un lock legado vacío o huérfano no impide la recuperación',async()=> {
    fs.writeFileSync(path.join(base,'operacion.lock'),'');r=await ejecutar(['actualizar'],env);assert.equal(r.code,0,r.texto);
    fs.writeFileSync(path.join(base,'operacion.lock'),'99999999');r=await ejecutar(['actualizar'],env);assert.equal(r.code,0,r.texto);
  });
  await t.test('un bloqueo vivo impide dos actualizaciones simultáneas', async () => {
    const soltar=await bloquear(base);
    try { r = await ejecutar(['actualizar'],env); assert.equal(r.code,1); assert.match(r.texto,/otra operación/); assert.equal(leer(path.join(base,'estado.json')).sha,sha); }
    finally { await soltar(); }
  });
  for(const punto of ['activacion','configuracion']) await t.test('rollback tras fallo de '+punto,async()=> {
    const anterior=sha;const estado=fs.readFileSync(path.join(base,'estado.json'),'utf8');sha='f'.repeat(40);
    r=await ejecutar(['actualizar'],{...env,TEBA_KB_FALLO:punto});assert.equal(r.code,1,r.texto);assert.equal(fs.readFileSync(path.join(base,'estado.json'),'utf8'),estado);assert.equal(path.basename(fs.readlinkSync(path.join(base,'actual'))),anterior.slice(0,12));assert.ok(!fs.existsSync(path.join(base,'transaccion.json')));sha=anterior;
  });
  for(const punto of ['activacion','configuracion']) await t.test('recupera diario tras terminación abrupta en '+punto,async()=> {
    const anterior=sha;const estado=fs.readFileSync(path.join(base,'estado.json'),'utf8');sha='f'.repeat(40);
    r=await ejecutar(['actualizar'],{...env,TEBA_KB_FALLO:'interrumpir-'+punto});assert.equal(r.code,91,r.texto);assert.ok(fs.existsSync(path.join(base,'transaccion.json')));
    await new Promise(resolve=>setTimeout(resolve,600));
    r=await ejecutar(['actualizar'],{...env,TEBA_KB_API:'http://127.0.0.1:1'});assert.equal(r.code,1);assert.equal(fs.readFileSync(path.join(base,'estado.json'),'utf8'),estado);assert.equal(path.basename(fs.readlinkSync(path.join(base,'actual'))),anterior.slice(0,12));assert.ok(!fs.existsSync(path.join(base,'transaccion.json')));sha=anterior;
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
