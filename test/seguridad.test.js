import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
const raiz = fs.mkdtempSync('C:/Users/Teba/AppData/Local/hermes/cache/scratch/teba-inst-seguridad-');
process.env.TEBA_KB_DRY_SYSTEM = '1';
process.env.USERPROFILE = path.join(raiz, 'usuario');
process.env.LOCALAPPDATA = path.join(raiz, 'local');
process.env.TEMP = process.env.TMP = raiz;
function paquete(nombre, tipo = '0', contenido = Buffer.from('hola')) {
  const h = Buffer.alloc(512); h.write(nombre); h.write('0000644\0',100); h.write('0000000\0',108); h.write('0000000\0',116); h.write(contenido.length.toString(8).padStart(11,'0')+'\0',124); h.fill(32,148,156); h.write(tipo,156); h.write('ustar\0',257); h.write('00',263);
  const suma = h.reduce((a,b)=>a+b,0); h.write(suma.toString(8).padStart(6,'0')+'\0 ',148);
  return gzipSync(Buffer.concat([h,contenido,Buffer.alloc((512-contenido.length%512)%512),Buffer.alloc(1024)]));
}
test('tar nativo: rechaza rutas maliciosas y enlaces antes de extraer', async t => {
  const { extraerSeguro } = await import('../lib/seguridad.js');
  for (const [i,n] of ['../escape','/absoluta','raiz/../escape','C:/escape','raiz/CON','raiz/archivo.','raiz/a\\b'].entries()) {
    const p = path.join(raiz,`m${i}.tgz`); fs.writeFileSync(p,paquete(n)); assert.throws(()=>extraerSeguro(p,path.join(raiz,`salida${i}`)),/paquete/i);
  }
  for (const tipo of ['1','2','x','L']) { const p=path.join(raiz,`${tipo}.tgz`); fs.writeFileSync(p,paquete('raiz/enlace',tipo)); assert.throws(()=>extraerSeguro(p,path.join(raiz,`salida-${tipo}`)),/paquete/i); }
  const p=path.join(raiz,'bueno.tgz'); fs.writeFileSync(p,paquete('raiz/archivo')); const destino=path.join(raiz,'bueno'); extraerSeguro(p,destino); assert.equal(fs.readFileSync(path.join(destino,'archivo'),'utf8'),'hola');
  assert.throws(()=>extraerSeguro(p,path.join(raiz,'limite'),{bytes:1}),/paquete/i);
  assert.throws(()=>extraerSeguro(p,path.join(raiz,'entradas'),{entradas:0}),/paquete/i);
  t.after(()=>fs.rmSync(raiz,{recursive:true,force:true}));
});
