import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
// El SO posee el mutex, no un PID ni un archivo. Está fuera de la carpeta borrable.
// El canal stdin se cierra al morir Node: el guardián libera el mutex entonces.
export async function bloquear(base) {
  const id=createHash('sha256').update(path.resolve(base).toLowerCase()).digest('hex');
  const env={...process.env}; delete env.TEBA_KB_TOKEN;
  const codigo=`$ErrorActionPreference='Stop'; $m=New-Object Threading.Mutex($false,'Global\\TEBA-NABEK-${id}'); $tomado=$false; try { try { $tomado=$m.WaitOne(0) } catch [Threading.AbandonedMutexException] { $tomado=$true }; if(-not $tomado){[Console]::Out.WriteLine('ocupado'); exit 2}; [Console]::Out.WriteLine('listo'); [Console]::Out.Flush(); [Console]::In.ReadToEnd() | Out-Null } finally {if($tomado){$m.ReleaseMutex()}; $m.Dispose()}`;
  const p=spawn('powershell.exe',['-NoProfile','-NonInteractive','-Command',codigo],{env,windowsHide:true,stdio:['pipe','pipe','pipe']});
  const terminado=new Promise(resolve=>p.once('close',resolve));
  await new Promise((resolve,reject)=> {
    let texto=''; const reloj=setTimeout(()=>{p.kill();reject(new Error('No se pudo adquirir el bloqueo de Windows.'));},15000);
    p.once('error',()=>{clearTimeout(reloj);reject(new Error('No se pudo adquirir el bloqueo de Windows.'));});
    p.stdout.on('data',d=> {texto+=d; if(texto.includes('listo')){clearTimeout(reloj);resolve();} else if(texto.includes('ocupado')){clearTimeout(reloj);p.stdin.end();reject(new Error('Hay otra operación en curso. Inténtalo en unos minutos.'));}});
    p.once('close',c=>{clearTimeout(reloj);if(c!==0)reject(new Error('Hay otra operación en curso o el mutex no está disponible.'));});
  });
  let liberando=false;
  p.once('close',()=>{if(!liberando){console.error('No se pudo mantener el mutex de Windows. Reintenta para recuperar el diario.');process.exit(1);}});
  return async()=>{liberando=true;p.stdin.end();await terminado;};
}
