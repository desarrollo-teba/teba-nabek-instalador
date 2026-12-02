#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline/promises';
import { cifrar, descifrar, sistema, activarJunction, diagnostico } from './lib/sistema.js';
import { extraerSeguro, sinJunctions, borrarSeguro, nombreSeguro } from './lib/seguridad.js';
import { bloquear } from './lib/bloqueo.js';
import { iniciar, recuperar, confirmar } from './lib/transaccion.js';
const VERSION = '1.1.0';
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
function log(texto) { try { sinJunctions(base); if (!fs.existsSync(ruta('propiedad.json')) || leer('propiedad.json',{}).producto!=='teba-nabek-instalador')return; } catch {return;} const p = ruta('actualizaciones.log'); if (fs.existsSync(p) && fs.statSync(p).size > 512 * 1024) { fs.rmSync(p + '.1', { force: true }); fs.renameSync(p, p + '.1'); } fs.appendFileSync(p, `${new Date().toISOString()} ${texto}\n`); }
function existe(p) { try { return fs.lstatSync(p); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } }
function normal(p) { return path.resolve(p.replace(/^\\\\\?\\/, '')).toLowerCase(); }
function validoEnlace(e) {
  if (!e || !nombreSeguro(path.basename(e.ruta || ''))) return false;
  const n=path.basename(e.ruta); const destinos=[path.join(home,'.agents/skills/teba-nabek',n),path.join(home,'.claude/skills',n),path.join(home,'.codex/skills',n)];
  return destinos.some(p=>normal(p)===normal(e.ruta)) && normal(e.destino)===normal(ruta('actual/skills/'+n));
}
function propio(enlace) { if(!validoEnlace(enlace))return false; sinJunctions(path.dirname(enlace.ruta)); const s = existe(enlace.ruta); return s?.isSymbolicLink() && normal(fs.readlinkSync(enlace.ruta)) === normal(enlace.destino); }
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
function skills(dir) { return fs.readdirSync(path.join(dir, 'skills'), { withFileTypes: true }).filter(d => d.isDirectory() && !d.name.startsWith('_') && fs.statSync(path.join(dir, 'skills', d.name, 'SKILL.md'), { throwIfNoEntry: false })?.isFile()).map(d => d.name); }
function enlaces(nombres) {
  const anteriores = leer('enlaces.json', []); const nuevos = [];
  const destinos = [{ nombre: 'Hermes/agentes', dir: path.join(home, '.agents/skills/teba-nabek') }];
  for (const [carpeta, nombre] of [['.claude', 'Claude Code'], ['.codex', 'Codex']]) if (fs.existsSync(path.join(home, carpeta))) destinos.push({ nombre, dir: path.join(home, carpeta, 'skills') });
  const deseados = new Set(destinos.flatMap(d => nombres.map(n => normal(path.join(d.dir, n)))));
  for (const e of anteriores) if (!deseados.has(normal(e.ruta))) quitar(e);
  for (const d of destinos) {
    sinJunctions(d.dir); fs.mkdirSync(d.dir, { recursive: true });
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
function copiarApp() {
  const origen = path.dirname(fileURLToPath(import.meta.url)); fs.mkdirSync(ruta('app/lib'), { recursive: true }); fs.mkdirSync(ruta('bin'), { recursive: true });
  if (normal(origen) !== normal(ruta('app'))) for (const f of ['cli.js', 'package.json', ...fs.readdirSync(path.join(origen,'lib')).filter(n=>n.endsWith('.js')).map(n=>'lib/'+n)]) fs.copyFileSync(path.join(origen, f), ruta(`app/${f}`));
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
  const claveCifrada = cifrar(clave);
  let pendiente;
  const { sha } = await peticion('/commits/main'); if (!/^[a-f0-9]{40}$/i.test(sha)) throw new Error('GitHub devolvió una versión no válida.');
  let estado = leer('estado.json', {}); const fecha = new Date().toISOString();
  if (estado.sha !== sha || !fs.existsSync(ruta('actual'))) {
    const paquete = ruta('descarga.tar.gz'); const version = ruta(`versiones/${sha.slice(0, 12)}`); const temporal = version + '.nuevo';
    fs.mkdirSync(ruta('versiones'), { recursive: true });
    try {
      fs.writeFileSync(paquete, await peticion('/tarball/'+sha, true));
      borrarSeguro(temporal); extraerSeguro(paquete, temporal);
      if (!fs.existsSync(path.join(temporal, 'skills')) || !skills(temporal).length) throw new Error('El paquete no contiene skills válidas.');
      if (existe(version)) { if (estado.sha?.slice(0, 12) === sha.slice(0, 12) && fs.existsSync(ruta('actual'))) throw new Error('Colisión de versión. Consulta a TI.'); borrarSeguro(version); }
      fs.renameSync(temporal, version); pendiente=version;
      estado = { sha, fecha, version: VERSION };
    } finally { fs.rmSync(paquete, { force: true }); borrarSeguro(temporal); }
  } else decir('El conocimiento ya está actualizado.');
  const nombres=skills(pendiente || ruta('actual'));
  const plan=nombres.flatMap(n=>[path.join(home,'.agents/skills/teba-nabek',n),...['.claude','.codex'].filter(d=>fs.existsSync(path.join(home,d))).map(d=>path.join(home,d,'skills',n))].map(p=>({ruta:p,destino:ruta('actual/skills/'+n)})));
  iniciar(base,sys,plan);
  try {
    if(pendiente)activarJunction(pendiente,ruta('actual'));
    if(simular && process.env.TEBA_KB_FALLO==='interrumpir-activacion')process.exit(91);
    if(simular && process.env.TEBA_KB_FALLO==='activacion')throw new Error('No se pudo activar: fallo de prueba.');
    estado.ultimaComprobacion=fecha; guardar('estado.json',estado);
    fs.writeFileSync(ruta('clave.dpapi.tmp'),claveCifrada);fs.renameSync(ruta('clave.dpapi.tmp'),ruta('clave.dpapi'));
    enlaces(nombres); copiarApp(); sys.instalar();
    if(simular && process.env.TEBA_KB_FALLO==='interrumpir-configuracion')process.exit(91);
    if(simular && process.env.TEBA_KB_FALLO==='configuracion')throw new Error('No se pudo configurar: fallo de prueba.');
    confirmar(base);
  } catch(e) { recuperar(base,sys,quitar,poner);throw e; }
  const dirs = fs.readdirSync(ruta('versiones'), { withFileTypes: true }).filter(d => d.isDirectory() && /^[a-f0-9]{12}$/.test(d.name)).map(d => ({ nombre: d.name, fecha: fs.statSync(ruta(`versiones/${d.name}`)).mtimeMs })).sort((a,b) => b.fecha - a.fecha);
  const conservar = new Set([sha.slice(0, 12), ...dirs.filter(d => d.nombre !== sha.slice(0,12)).slice(0, 1).map(d => d.nombre)]);
  for (const d of dirs) if (!conservar.has(d.nombre)) borrarSeguro(ruta(`versiones/${d.nombre}`));
  log('Actualización completada.'); decir(`Conocimiento listo (${sha.slice(0, 12)}). Abre otra consola para usar teba-kb y reinicia tus agentes.`);
}
function poner(e) { if(!validoEnlace(e))return; sinJunctions(path.dirname(e.ruta)); if(!existe(e.ruta)){fs.mkdirSync(path.dirname(e.ruta),{recursive:true});fs.symlinkSync(e.destino,e.ruta,'junction');} }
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
      bloqueo=await bloquear(base);
      sinJunctions(base);
      for(const n of ['propiedad.json','estado.json','enlaces.json','clave.dpapi','app','bin','versiones','transaccion.json','sistema-simulado.json','actualizaciones.log'])sinJunctions(ruta(n));
      const activa=existe(ruta('actual')); if(activa && (!activa.isSymbolicLink() || normal(path.dirname(fs.readlinkSync(ruta('actual'))))!==normal(ruta('versiones')) || !/^[a-f0-9]{12}$/.test(path.basename(fs.readlinkSync(ruta('actual'))))))throw new Error('La ruta actual no pertenece a esta instalación.');
      if(existe(base) && !fs.existsSync(ruta('propiedad.json'))) {
        const e=leer('estado.json',null);
        if(!e || !/^[a-f0-9]{40}$/.test(e.sha) || !/^1\./.test(e.version||''))throw new Error('La carpeta base es ajena; no se modificará.');
      }
      fs.mkdirSync(base,{recursive:true});
      if(fs.existsSync(ruta('propiedad.json')) && leer('propiedad.json',{}).producto!=='teba-nabek-instalador')throw new Error('La carpeta base no tiene un marcador propio.');
      guardar('propiedad.json',{producto:'teba-nabek-instalador',formato:1});
      recuperar(base,sys,quitar,poner);
      if (comando === 'desinstalar') {
        sys.desinstalar(); for (const e of leer('enlaces.json', [])) quitar(e);
        borrarSeguro(base); decir('Conocimiento desinstalado. Tus otras skills y carpetas se conservaron.');
      } else await actualizar(sys);
    }
  }
} catch (e) {
  const permitidos = ['No ', 'Clave ', 'GitHub ', 'Falta ', 'Operación ', 'El ', 'La ', 'Este ', 'TEBA_', 'Usa:', 'Hay ', 'Un ', 'Demasiadas ', 'Colisión '];
  const mensaje = permitidos.some(p => e.message?.startsWith(p)) && (!clave || !e.message.includes(clave)) ? e.message : 'No se pudo completar la operación. Consulta a TI; si existe un diario pendiente se recuperará al reintentar.';
  log(mensaje); if (!silencioso) console.error(mensaje);
  if (process.env.TEBA_KB_DEBUG === '1') console.error(diagnostico(e, clave));
  process.exitCode = 1;
} finally { if (bloqueo) await bloqueo(); clave = undefined; }
