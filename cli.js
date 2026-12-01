#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { cifrar, descifrar, sistema, cambiarAtomico } from './lib/sistema.js';
const VERSION = '1.0.0';
const args = process.argv.slice(2); const comando = args.find(x => !x.startsWith('--')) || 'instalar';
const silencioso = args.includes('--silencioso');
const base = path.join(process.env.LOCALAPPDATA || '', 'TEBA-NABEK');
const home = process.env.USERPROFILE;
const simular = process.env.TEBA_KB_DRY_SYSTEM === '1' || args.includes('--simular-sistema');
const api = process.env.TEBA_KB_API || 'https://api.github.com';
const repo = process.env.TEBA_KB_REPO || 'desarrollo-teba/teba-nabek-conocimiento';
let clave = process.env.TEBA_KB_TOKEN; delete process.env.TEBA_KB_TOKEN;
const ruta = nombre => path.join(base, nombre);
const leer = (nombre, defecto) => { try { return JSON.parse(fs.readFileSync(ruta(nombre), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return defecto; throw new Error('Un archivo de control está dañado. Consulta a TI.'); } };
function guardar(nombre, valor) { const p = ruta(nombre); fs.writeFileSync(p + '.tmp', JSON.stringify(valor, null, 2)); fs.renameSync(p + '.tmp', p); }
function decir(texto) { if (!silencioso) console.log(texto); }
function log(texto) { if (!fs.existsSync(base)) return; const p = ruta('actualizaciones.log'); if (fs.existsSync(p) && fs.statSync(p).size > 512 * 1024) { fs.rmSync(p + '.1', { force: true }); fs.renameSync(p, p + '.1'); } fs.appendFileSync(p, `${new Date().toISOString()} ${texto}\n`); }
function existe(p) { try { return fs.lstatSync(p); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } }
function normal(p) { return path.resolve(p.replace(/^\\\\\?\\/, '')).toLowerCase(); }
function propio(enlace) { const s = existe(enlace.ruta); return s?.isSymbolicLink() && normal(fs.readlinkSync(enlace.ruta)) === normal(enlace.destino); }
function quitar(enlace) { if (propio(enlace)) fs.unlinkSync(enlace.ruta); }
async function oculta() {
  if (!process.stdin.isTTY || silencioso) throw new Error('Falta la clave. Ejecuta teba-kb actualizar --clave-nueva en una consola y pide una nueva clave a TI.');
  process.stdout.write('Introduce la clave de acceso (no se mostrará): ');
  process.stdin.setRawMode(true); process.stdin.resume(); process.stdin.setEncoding('utf8');
  return new Promise((resolve, reject) => {
    let texto = '';
    const terminar = () => { process.stdin.setRawMode(false); process.stdin.pause(); process.stdin.off('data', recibir); process.stdout.write('\n'); };
    function recibir(d) { for (const c of d) { if (c === '\r' || c === '\n') { terminar(); resolve(texto.trim()); return; } if (c === '\u0003') { terminar(); reject(new Error('Operación cancelada.')); return; } if (c === '\u007f' || c === '\b') texto = texto.slice(0, -1); else if (c >= ' ') texto += c; } }
    process.stdin.on('data', recibir);
  });
}
async function peticion(sufijo, binario = false) {
  let url = new URL(`${api.replace(/\/$/, '')}/repos/${repo}${sufijo}`);
  const origen = url.origin;
  for (let n = 0; n < 8; n++) {
    let r;
    try { r = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(60000), headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'teba-nabek-instalador', ...(url.origin === origen ? { Authorization: `Bearer ${clave}` } : {}) } }); }
    catch { throw new Error('No se pudo conectar. Revisa Internet e inténtalo de nuevo; tu versión instalada se conserva.'); }
    if ([301, 302, 303, 307, 308].includes(r.status)) { const destino = new URL(r.headers.get('location'), url); await r.body?.cancel(); if (destino.protocol !== 'https:' && !(simular && destino.hostname === '127.0.0.1' && destino.origin === origen)) throw new Error('Redirección de descarga no segura.'); url = destino; continue; }
    if (r.status === 401 || r.status === 403 || r.status === 404) { await r.body?.cancel(); throw new Error('Clave inválida, expirada o sin permiso: pide una nueva clave a TI.'); }
    if (!r.ok) { await r.body?.cancel(); throw new Error('GitHub no está disponible. Inténtalo más tarde; tu versión instalada se conserva.'); }
    if (!binario) return r.json();
    let total = 0; const trozos = []; for await (const trozo of r.body) { total += trozo.length; if (total > 256 * 1024 * 1024) throw new Error('La descarga supera el tamaño permitido. Consulta a TI.'); trozos.push(trozo); } return Buffer.concat(trozos);
  }
  throw new Error('Demasiadas redirecciones de descarga.');
}
function tar(args) {
  const r = spawnSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), args, { encoding: 'utf8', windowsHide: true, timeout: 120000 });
  if (r.status !== 0) throw new Error('No se pudo abrir el paquete de conocimiento. Consulta a TI.'); return r.stdout;
}
function skills(dir) { return fs.readdirSync(path.join(dir, 'skills'), { withFileTypes: true }).filter(d => d.isDirectory() && !d.name.startsWith('_') && fs.statSync(path.join(dir, 'skills', d.name, 'SKILL.md'), { throwIfNoEntry: false })?.isFile()).map(d => d.name); }
function enlaces(nombres) {
  const anteriores = leer('enlaces.json', []); const nuevos = [];
  const destinos = [{ nombre: 'Hermes/agentes', dir: path.join(home, '.agents/skills/teba-nabek') }];
  for (const [carpeta, nombre] of [['.claude', 'Claude Code'], ['.codex', 'Codex']]) if (fs.existsSync(path.join(home, carpeta))) destinos.push({ nombre, dir: path.join(home, carpeta, 'skills') });
  const deseados = new Set(destinos.flatMap(d => nombres.map(n => normal(path.join(d.dir, n)))));
  for (const e of anteriores) if (!deseados.has(normal(e.ruta))) quitar(e);
  for (const d of destinos) {
    fs.mkdirSync(d.dir, { recursive: true });
    for (const nombre of nombres) {
      const e = { ruta: path.join(d.dir, nombre), destino: ruta(`actual/skills/${nombre}`), grupo: d.nombre };
      const s = existe(e.ruta); const conocido = anteriores.some(a => normal(a.ruta) === normal(e.ruta) && propio(a));
      if (s && !conocido) { decir(`Se omite ${d.nombre}: ${nombre}; ya existe contenido ajeno.`); continue; }
      if (!s) fs.symlinkSync(e.destino, e.ruta, 'junction'); nuevos.push(e);
      // Persistir cada alta permite recuperar una instalación interrumpida.
      guardar('enlaces.json', [...anteriores.filter(a => !nuevos.some(n => normal(n.ruta) === normal(a.ruta))), ...nuevos]);
    }
  }
  guardar('enlaces.json', nuevos);
}
function cambiar(version) {
  const actual = ruta('actual'), nuevo = ruta('actual.nuevo');
  if (existe(nuevo)) fs.unlinkSync(nuevo);
  fs.symlinkSync(version, nuevo, 'junction');
  try { cambiarAtomico(nuevo, actual); }
  finally { if (existe(nuevo)) fs.unlinkSync(nuevo); }
}
function copiarApp() {
  const origen = path.dirname(fileURLToPath(import.meta.url)); fs.mkdirSync(ruta('app/lib'), { recursive: true }); fs.mkdirSync(ruta('bin'), { recursive: true });
  if (normal(origen) !== normal(ruta('app'))) for (const f of ['cli.js', 'package.json', 'lib/sistema.js']) fs.copyFileSync(path.join(origen, f), ruta(`app/${f}`));
  const node = process.execPath;
  fs.writeFileSync(ruta('bin/teba-kb.cmd'), `@echo off\r\n"${node}" "%~dp0..\\app\\cli.js" %*\r\n`);
  const vbs = s => s.replaceAll('"', '""');
  const linea = `"${node}" "${ruta('app/cli.js')}" actualizar --silencioso`;
  fs.writeFileSync(ruta('app/oculto.vbs'), `Set shell = CreateObject("WScript.Shell")\r\nshell.Run "${vbs(linea)}", 0, True\r\n`);
}
async function actualizar(sys) {
  if (args.includes('--clave-nueva')) clave ||= await oculta();
  else if (!clave && fs.existsSync(ruta('clave.dpapi'))) { try { clave = descifrar(fs.readFileSync(ruta('clave.dpapi'), 'utf8')); } catch { throw new Error('No se pudo leer la clave; ejecuta teba-kb actualizar --clave-nueva y pide una nueva clave a TI.'); } }
  clave ||= await oculta();
  await peticion('');
  fs.writeFileSync(ruta('clave.dpapi.tmp'), cifrar(clave)); fs.renameSync(ruta('clave.dpapi.tmp'), ruta('clave.dpapi'));
  const { sha } = await peticion('/commits/main'); if (!/^[a-f0-9]{40}$/i.test(sha)) throw new Error('GitHub devolvió una versión no válida.');
  let estado = leer('estado.json', {}); const fecha = new Date().toISOString();
  if (estado.sha !== sha || !fs.existsSync(ruta('actual'))) {
    const paquete = ruta('descarga.tar.gz'); const version = ruta(`versiones/${sha.slice(0, 12)}`); const temporal = version + '.nuevo';
    fs.mkdirSync(ruta('versiones'), { recursive: true });
    try {
      fs.writeFileSync(paquete, await peticion('/tarball/main', true));
      const lista = tar(['-tzf', paquete]).split(/\r?\n/).filter(Boolean);
      if (lista.some(p => p.startsWith('/') || /(^|[\\/])\.\.([\\/]|$)|[:\\]/.test(p))) throw new Error('El paquete contiene rutas inseguras.');
      if (tar(['-tvzf', paquete]).split(/\r?\n/).filter(Boolean).some(l => !/^[d-]/.test(l))) throw new Error('El paquete contiene enlaces no permitidos.');
      fs.rmSync(temporal, { recursive: true, force: true }); fs.mkdirSync(temporal);
      tar(['-xzf', paquete, '-C', temporal, '--strip-components=1']);
      if (!fs.existsSync(path.join(temporal, 'skills')) || !skills(temporal).length) throw new Error('El paquete no contiene skills válidas.');
      if ((await peticion('/commits/main')).sha !== sha) throw new Error('El conocimiento cambió durante la descarga. Inténtalo de nuevo; tu versión instalada se conserva.');
      if (existe(version)) { if (estado.sha?.slice(0, 12) === sha.slice(0, 12)) throw new Error('Colisión de versión. Consulta a TI.'); fs.rmSync(version, { recursive: true, force: true }); }
      fs.renameSync(temporal, version); cambiar(version);
      estado = { sha, fecha, version: VERSION };
    } finally { fs.rmSync(paquete, { force: true }); fs.rmSync(temporal, { recursive: true, force: true }); }
  } else decir('El conocimiento ya está actualizado.');
  estado.ultimaComprobacion = fecha; guardar('estado.json', estado);
  enlaces(skills(ruta('actual'))); copiarApp(); sys.instalar();
  const dirs = fs.readdirSync(ruta('versiones'), { withFileTypes: true }).filter(d => d.isDirectory() && /^[a-f0-9]{12}$/.test(d.name)).map(d => ({ nombre: d.name, fecha: fs.statSync(ruta(`versiones/${d.name}`)).mtimeMs })).sort((a,b) => b.fecha - a.fecha);
  const conservar = new Set([sha.slice(0, 12), ...dirs.filter(d => d.nombre !== sha.slice(0,12)).slice(0, 1).map(d => d.nombre)]);
  for (const d of dirs) if (!conservar.has(d.nombre)) fs.rmSync(ruta(`versiones/${d.nombre}`), { recursive: true, force: true });
  log('Actualización completada.'); decir(`Conocimiento listo (${sha.slice(0, 12)}). Abre otra consola para usar teba-kb y reinicia tus agentes.`);
}
let bloqueo;
try {
  if (process.platform !== 'win32' || !process.env.LOCALAPPDATA || !home) throw new Error('Este instalador requiere Windows y Node.js 18 o posterior.');
  if (process.env.TEBA_KB_API && !(simular && new URL(api).hostname === '127.0.0.1')) throw new Error('TEBA_KB_API solo se permite con sistema simulado y servidor local 127.0.0.1.');
  if (!['instalar', 'actualizar', 'estado', 'desinstalar'].includes(comando)) throw new Error('Usa: teba-kb instalar|actualizar|estado|desinstalar [--clave-nueva] [--si].');
  const sys = sistema(base, simular);
  if (comando === 'estado') {
    const e = leer('estado.json', null);
    decir(e ? `Instalador: ${e.version}\nSHA: ${e.sha}\nFecha: ${e.fecha}\nÚltima comprobación correcta: ${e.ultimaComprobacion}` : 'Todavía no hay conocimiento instalado.');
    const registros = leer('enlaces.json', []).filter(propio);
    for (const grupo of ['Hermes/agentes', 'Claude Code', 'Codex']) decir(`${grupo}: ${registros.filter(e => e.grupo === grupo).length} skills enlazadas`);
    decir(`Tarea: ${sys.tarea() ? 'registrada (inicio de sesión, 08:30 y 13:30)' : 'no registrada'}`);
  } else {
    if (comando === 'desinstalar' && !fs.existsSync(base)) { decir('No hay instalación que desinstalar.'); }
    else {
      if (comando === 'desinstalar' && !args.includes('--si')) {
        const rl = createInterface({ input: process.stdin, output: process.stdout }); const respuesta = await rl.question('¿Desinstalar el conocimiento TEBA/NABEK? Escribe SI: '); rl.close(); if (respuesta.trim().toUpperCase() !== 'SI') throw new Error('Operación cancelada.');
      }
      fs.mkdirSync(base, { recursive: true });
      // Un proceso vivo mantiene el bloqueo; un cierre inesperado permite recuperarlo.
      try { bloqueo = fs.openSync(ruta('operacion.lock'), 'wx'); }
      catch (e) { if (e.code !== 'EEXIST') throw e; const pid = Number(fs.readFileSync(ruta('operacion.lock'), 'utf8')); let vivo = true; try { process.kill(pid, 0); } catch (err) { if (err.code === 'ESRCH') vivo = false; } if (vivo) throw new Error('Hay otra operación en curso. Inténtalo en unos minutos.'); fs.unlinkSync(ruta('operacion.lock')); bloqueo = fs.openSync(ruta('operacion.lock'), 'wx'); }
      fs.writeFileSync(bloqueo, String(process.pid));
      if (comando === 'desinstalar') {
        sys.desinstalar(); for (const e of leer('enlaces.json', [])) quitar(e);
        fs.closeSync(bloqueo); bloqueo = undefined; fs.rmSync(base, { recursive: true, force: true }); decir('Conocimiento desinstalado. Tus otras skills y carpetas se conservaron.');
      } else await actualizar(sys);
    }
  }
} catch (e) {
  const permitidos = ['No ', 'Clave ', 'GitHub ', 'Falta ', 'Operación ', 'El ', 'La ', 'Este ', 'TEBA_', 'Usa:', 'Hay ', 'Un ', 'Demasiadas ', 'Colisión '];
  const mensaje = permitidos.some(p => e.message?.startsWith(p)) && (!clave || !e.message.includes(clave)) ? e.message : 'No se pudo completar la operación. La versión anterior se conserva; consulta a TI.';
  log(mensaje); if (!silencioso) console.error(mensaje); process.exitCode = 1;
} finally { if (bloqueo !== undefined) { fs.closeSync(bloqueo); fs.rmSync(ruta('operacion.lock'), { force: true }); } clave = undefined; }
