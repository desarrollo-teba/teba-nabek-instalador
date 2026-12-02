import fs from 'node:fs';
import path from 'node:path';
import { existe, sinJunctions, borrarSeguro } from './seguridad.js';
import { activarJunction } from './sistema.js';
const controles=['estado.json','enlaces.json','clave.dpapi','app','bin','sistema-simulado.json'];
function recoger(p) {
 const s=existe(p); if(!s)return null; if(s.isSymbolicLink())throw new Error('No se permiten enlaces en los archivos de configuración.');
 if(s.isFile())return {contenido:fs.readFileSync(p).toString('base64')};
 return {archivos:Object.fromEntries(fs.readdirSync(p).map(n=>[n,recoger(path.join(p,n))]))};
}
function restaurar(p,v) {
 borrarSeguro(p); if(!v)return;
 if(v.contenido!==undefined){fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,Buffer.from(v.contenido,'base64'));}
 else {fs.mkdirSync(p,{recursive:true});for(const [n,h]of Object.entries(v.archivos)){if(path.basename(n)!==n||n==='..')throw new Error('El diario no es válido.');restaurar(path.join(p,n),h);}}
}
export function iniciar(base,sys,enlaces) {
 sinJunctions(base); const actual=existe(path.join(base,'actual'));
 if(actual&&!actual.isSymbolicLink())throw new Error('La ruta actual es ajena.');
 const diario={archivos:Object.fromEntries(controles.map(n=>[n,recoger(path.join(base,n))])),actual:actual?fs.readlinkSync(path.join(base,'actual')):null,sistema:sys.capturar(),enlaces};
 const p=path.join(base,'transaccion.json');fs.writeFileSync(p+'.tmp',JSON.stringify(diario));fs.renameSync(p+'.tmp',p);
}
export function confirmar(base){fs.rmSync(path.join(base,'transaccion.json'),{force:true});}
export function recuperar(base,sys,quitar,poner) {
 const p=path.join(base,'transaccion.json');if(!existe(p))return false;sinJunctions(p);
 const d=JSON.parse(fs.readFileSync(p,'utf8'));
 // Validar el único destino de activación permitido, incluso con diario manipulado.
 if(d.actual && (path.dirname(path.resolve(d.actual)).toLowerCase()!==path.join(base,'versiones').toLowerCase()||!/^[a-f0-9]{12}$/.test(path.basename(d.actual))))throw new Error('El diario contiene un destino ajeno.');
 for(const e of d.enlaces)quitar(e);
 if(d.actual){sinJunctions(d.actual);activarJunction(d.actual,path.join(base,'actual'));}else if(existe(path.join(base,'actual')))borrarSeguro(path.join(base,'actual'));
 for(const n of controles)restaurar(path.join(base,n),d.archivos[n]);
 const anteriores=d.archivos['enlaces.json']; if(anteriores)for(const e of JSON.parse(Buffer.from(anteriores.contenido,'base64').toString()))poner(e);
 sys.restaurar(d.sistema); confirmar(base);return true;
}
