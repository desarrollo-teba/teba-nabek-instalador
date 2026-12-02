import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { spawnSync } from 'node:child_process';
export const existe = p => fs.lstatSync(p, { throwIfNoEntry: false });
export function sinJunctions(p) {
  const absoluto = path.resolve(p); let actual = path.parse(absoluto).root;
  for (const parte of absoluto.slice(actual.length).split(path.sep).filter(Boolean)) {
    actual = path.join(actual, parte); if (existe(actual)?.isSymbolicLink()) throw new Error('No se permiten junctions en esta ruta de control.');
  }
}
// Nunca rm -r sobre una junction, ni siquiera en directorios descendientes.
export function borrarSeguro(p) {
  sinJunctions(path.dirname(p)); const s = existe(p); if (!s) return;
  if (s.isSymbolicLink()) { fs.unlinkSync(p); return; }
  if (s.isDirectory()) { for (const n of fs.readdirSync(p)) borrarSeguro(path.join(p,n)); fs.rmdirSync(p); }
  else fs.unlinkSync(p);
}
export function nombreSeguro(nombre) {
  if (!nombre || nombre.length > 240 || /[\\:<>"|?*\x00-\x1f\x7f]/.test(nombre) || nombre.startsWith('/')) return false;
  const partes = nombre.replace(/\/$/,'').split('/');
  return partes.length <= 32 && partes.every(p => p && p !== '.' && p !== '..' && !/[ .]$/.test(p) && !/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(p));
}
export function extraerSeguro(archivo, destino, limites = {}) {
  const max = { bytes:256*1024*1024, entradas:20000, ...limites };
  const fallo = () => { throw new Error('El paquete contiene entradas inseguras o supera los límites permitidos.'); };
  let datos; try { datos = gunzipSync(fs.readFileSync(archivo), { maxOutputLength: 300*1024*1024 }); } catch { fallo(); }
  let total=0, contador=0, posicion=0; const nombres=new Set(); let raiz;
  const texto=(h,a,n)=>h.subarray(a,a+n).toString('utf8').split('\0')[0];
  while (posicion+512 <= datos.length) {
    const h=datos.subarray(posicion,posicion+512); if(h.every(b=>b===0)) break;
    const octal=(a,n)=> { const v=texto(h,a,n).trim(); if(!/^[0-7]+$/.test(v)) fallo(); return parseInt(v,8); };
    const checksum=octal(148,8); if(h.reduce((s,b,i)=>s+(i>=148&&i<156?32:b),0)!==checksum) fallo();
    const tam=octal(124,12); const tipo=String.fromCharCode(h[156]||48);
    posicion+=512; if(!Number.isSafeInteger(tam)||posicion+tam>datos.length) fallo();
    if(++contador>max.entradas || tam>64*1024*1024 || (total+=tam)>max.bytes) fallo();
    // GitHub añade únicamente un encabezado PAX global con el comentario SHA.
    if(tipo==='g') { if(!/^\d+ comment=[a-f0-9]{40}\n$/.test(datos.subarray(posicion,posicion+tam).toString())) fallo(); }
    else {
      if(!['0','5'].includes(tipo)) fallo();
      const prefijo=texto(h,345,155); const nombre=(prefijo?prefijo+'/':'')+texto(h,0,100);
      if(!nombreSeguro(nombre) || (tipo==='5'&&tam!==0)) fallo();
      const limpio=nombre.replace(/\/$/,''); const clave=limpio.toLowerCase(); if(nombres.has(clave)) fallo(); nombres.add(clave);
      const primera=limpio.split('/')[0]; if(raiz&&primera!==raiz) fallo(); raiz=primera;
    }
    posicion+=Math.ceil(tam/512)*512;
  }
  if(!raiz||posicion+1024>datos.length || !datos.subarray(posicion).every(b=>b===0)) fallo();
  const tar=path.join(process.env.SystemRoot,'System32','tar.exe');
  // Inspección independiente del extractor nativo ANTES de crear el destino.
  const lista=spawnSync(tar,['-tvzf',archivo],{encoding:'utf8',windowsHide:true,timeout:120000,maxBuffer:16*1024*1024});
  if(lista.status!==0 || lista.stdout.split(/\r?\n/).filter(Boolean).some(l=>!/^[-d]/.test(l))) fallo();
  sinJunctions(destino); fs.mkdirSync(destino,{recursive:true});
  const r=spawnSync(tar,['-xzf',archivo,'-C',destino,'--strip-components=1'],{encoding:'utf8',windowsHide:true,timeout:120000});
  if(r.status!==0) fallo();
  let real=0; const revisar=p=> { for(const n of fs.readdirSync(p)) { const f=path.join(p,n), s=fs.lstatSync(f); if(s.isSymbolicLink()||(!s.isDirectory()&&!s.isFile())||s.nlink>1) fallo(); if(s.isDirectory()) revisar(f); else if((real+=s.size)>max.bytes) fallo(); } }; revisar(destino);
}
