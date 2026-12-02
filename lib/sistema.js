import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
export function diagnostico(error, clave) {
  const vistos = new Set(); const partes = [];
  for (let e = error; e && !vistos.has(e); e = e.cause) { vistos.add(e); partes.push(e.stack || String(e)); }
  let texto = partes.join('\nCausa: ');
  if (clave) texto = texto.replaceAll(clave, '[CLAVE OCULTA]');
  return texto.replace(/(?:gh[pousr]_[A-Za-z0-9_]+|github_pat_[A-Za-z0-9_]+)/g, '[CLAVE OCULTA]');
}
export function powershell(codigo, entrada = '') {
  const env = { ...process.env }; delete env.TEBA_KB_TOKEN;
  const r = spawnSync('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', "[Console]::InputEncoding=New-Object System.Text.UTF8Encoding($false); [Console]::OutputEncoding=New-Object System.Text.UTF8Encoding($false); " + codigo], { input: entrada, encoding: 'utf8', windowsHide: true, env, timeout: 60000 });
  if (r.status !== 0) {
    const causa = process.env.TEBA_KB_DEBUG === '1' ? new Error(diagnostico(r.error || new Error(r.stderr || `PowerShell terminó con código ${r.status}`), entrada)) : undefined;
    throw new Error('No se pudo completar la operación de Windows. Consulta a TI.', { cause: causa });
  }
  return r.stdout.trim();
}
// Windows 11/NTFS: reemplazar el punto de reanálisis en una sola operación.
// No se usa la secuencia quitar/renombrar: dejaría un hueco visible a los agentes.
export function cambiarAtomico(origen, destino) {
  powershell(`$ErrorActionPreference='Stop'; $p=([Console]::In.ReadToEnd()|ConvertFrom-Json);
Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
public static class JunctionAtomica {
 [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
 static extern SafeFileHandle CreateFileW(string nombre, uint acceso, uint compartir, IntPtr seguridad, uint creacion, uint atributos, IntPtr plantilla);
 [DllImport("kernel32.dll", SetLastError=true)]
 static extern bool SetFileInformationByHandle(SafeFileHandle archivo, int clase, IntPtr datos, uint longitud);
 public static void Cambiar(string origen, string destino) {
  using(var h=CreateFileW(origen,0x10000,7,IntPtr.Zero,3,0x02200000,IntPtr.Zero)) {
   if(h.IsInvalid) throw new Win32Exception(Marshal.GetLastWin32Error());
   byte[] nombre=System.Text.Encoding.Unicode.GetBytes(destino);
   int desplazamiento=IntPtr.Size==8 ? 20 : 12;
   // La capa Win32 resuelve la ruta como cadena UTF-16 terminada en NUL.
   // FileNameLength excluye el terminador, pero este debe caber en el búfer.
   int longitud=desplazamiento+nombre.Length+2;
   IntPtr datos=Marshal.AllocHGlobal(longitud);
   try {
    for(int i=0;i<longitud;i++) Marshal.WriteByte(datos,i,0);
    Marshal.WriteInt32(datos,0,3);
    Marshal.WriteInt32(datos,IntPtr.Size==8 ? 16 : 8,nombre.Length);
    Marshal.Copy(nombre,0,IntPtr.Add(datos,desplazamiento),nombre.Length);
    if(!SetFileInformationByHandle(h,22,datos,(uint)longitud)) throw new Win32Exception(Marshal.GetLastWin32Error());
   } finally { Marshal.FreeHGlobal(datos); }
  }
 }
}
'@
[JunctionAtomica]::Cambiar($p.origen,$p.destino)`, JSON.stringify({ origen, destino }));
}
export function activarJunction(version, actual, renombrar = cambiarAtomico) {
  const nuevo = actual + '.nuevo';
  const existe = p => fs.lstatSync(p, { throwIfNoEntry: false });
  if (existe(nuevo)) fs.unlinkSync(nuevo);
  fs.symlinkSync(version, nuevo, 'junction');
  try {
    try { renombrar(nuevo, actual); }
    catch (e) {
      // Sin versión anterior no hace falta reemplazo atómico. Nunca quitar
      // «actual» para degradar una actualización a dos operaciones inseguras.
      if (existe(actual)) throw e;
      fs.symlinkSync(version, actual, 'junction');
    }
  } finally { if (existe(nuevo)) fs.unlinkSync(nuevo); }
}
export function cifrar(clave) {
  return powershell("$ErrorActionPreference='Stop'; $s=[Console]::In.ReadToEnd(); ConvertFrom-SecureString (ConvertTo-SecureString $s -AsPlainText -Force)", clave);
}
export function descifrar(texto) {
  return powershell("$ErrorActionPreference='Stop'; $s=ConvertTo-SecureString ([Console]::In.ReadToEnd()); $p=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($s); try { [Console]::Write([Runtime.InteropServices.Marshal]::PtrToStringBSTR($p)) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p) }", texto);
}
export function sistema(base, simular) {
  const archivo = path.join(base, 'sistema-simulado.json');
  const accion = { execute: path.join(process.env.SystemRoot, 'System32', 'wscript.exe'), arguments: '"' + path.join(base, 'app', 'oculto.vbs') + '"' };
  function ejecutar(operacion, restaurar) {
    if (simular) {
      let s = fs.existsSync(archivo) ? JSON.parse(fs.readFileSync(archivo, 'utf8')) : { variables: {}, path: [], tarea: false, acciones: [] };
      if (operacion === 'capturar') return s;
      if (operacion === 'restaurar') { fs.writeFileSync(archivo, JSON.stringify(restaurar)); return; }
      const propia = s.tarea && JSON.stringify(s.tarea) === JSON.stringify(accion);
      if (operacion === 'instalar' && s.tarea && !propia) throw new Error('La tarea existente es ajena; no se reemplazará.');
      s.acciones.push(operacion);
      if (operacion === 'instalar') { s.variables.TEBA_KB_ROOT = path.join(base, 'actual'); if (!s.path.includes(path.join(base, 'bin'))) s.path.push(path.join(base, 'bin')); s.tarea = accion; }
      if (operacion === 'desinstalar') { delete s.variables.TEBA_KB_ROOT; s.path = s.path.filter(x => x !== path.join(base, 'bin')); if (propia) s.tarea = false; }
      if (operacion !== 'estado') fs.writeFileSync(archivo, JSON.stringify(s, null, 2));
      return Boolean(s.tarea);
    }
    return powershell(`$ErrorActionPreference='Stop'; $p=([Console]::In.ReadToEnd()|ConvertFrom-Json); $nombre='TEBA-NABEK Actualizar';
$t=Get-ScheduledTask -TaskName $nombre -ErrorAction SilentlyContinue;
$ejecutable=Join-Path $env:SystemRoot 'System32\\wscript.exe'; $argumentos='"'+(Join-Path $p.base 'app\\oculto.vbs')+'"';
$propia=$t -and $t.Actions.Count -eq 1 -and $t.Actions[0].Execute -ieq $ejecutable -and $t.Actions[0].Arguments -ceq $argumentos;
if($p.operacion -eq 'capturar') { $xml=$null; if($t){$xml=Export-ScheduledTask -TaskName $nombre}; @{ path=[Environment]::GetEnvironmentVariable('Path','User'); root=[Environment]::GetEnvironmentVariable('TEBA_KB_ROOT','User'); tarea=$xml } | ConvertTo-Json -Compress; exit }
if($p.operacion -eq 'restaurar') {
 [Environment]::SetEnvironmentVariable('Path',$p.restaurar.path,'User'); [Environment]::SetEnvironmentVariable('TEBA_KB_ROOT',$p.restaurar.root,'User');
 if($t -and -not $propia){exit}; if($p.restaurar.tarea){Register-ScheduledTask -TaskName $nombre -Xml $p.restaurar.tarea -Force | Out-Null} elseif($propia){Unregister-ScheduledTask -TaskName $nombre -Confirm:$false}; exit
}
if($p.operacion -eq 'instalar' -and $t -and -not $propia){throw 'La tarea existente es ajena'}
if ($p.operacion -eq 'estado') { if(Get-ScheduledTask -TaskName $nombre -ErrorAction SilentlyContinue){'si'}else{'no'}; exit }
$bin=Join-Path $p.base 'bin'; $actual=Join-Path $p.base 'actual';
$lista=@(([Environment]::GetEnvironmentVariable('Path','User') -split ';') | Where-Object { $_ -and $_.TrimEnd('\\') -ine $bin.TrimEnd('\\') });
if($p.operacion -eq 'instalar') {
 [Environment]::SetEnvironmentVariable('TEBA_KB_ROOT',$actual,'User');
 [Environment]::SetEnvironmentVariable('Path',(($lista + $bin) -join ';'),'User');
 $argumentos='"'+(Join-Path $p.base 'app\\oculto.vbs')+'"';
 $accion=New-ScheduledTaskAction -Execute (Join-Path $env:SystemRoot 'System32\\wscript.exe') -Argument $argumentos;
 $triggers=@((New-ScheduledTaskTrigger -AtLogOn -User ([Security.Principal.WindowsIdentity]::GetCurrent().Name)),(New-ScheduledTaskTrigger -Daily -At '08:30'),(New-ScheduledTaskTrigger -Daily -At '13:30'));
 $principal=New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited;
 $ajustes=New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 20);
 Register-ScheduledTask -TaskName $nombre -Action $accion -Trigger $triggers -Principal $principal -Settings $ajustes -Force | Out-Null;
 if(-not(Get-ScheduledTask -TaskName $nombre)){throw 'No se registro la tarea'}
 if([Environment]::GetEnvironmentVariable('TEBA_KB_ROOT','User') -ne $actual){throw 'No se guardo la variable'}
 if([Environment]::GetEnvironmentVariable('Path','User') -cne (($lista + $bin) -join ';')){throw 'No se guardo el PATH'}
 $registrada=Get-ScheduledTask -TaskName $nombre;
 if($registrada.Triggers.Count -ne 3 -or $registrada.Actions[0].Arguments -cne $argumentos){throw 'La tarea no coincide con lo solicitado'}
} else {
 if($propia){Unregister-ScheduledTask -TaskName $nombre -Confirm:$false};
 if([Environment]::GetEnvironmentVariable('TEBA_KB_ROOT','User') -eq $actual){[Environment]::SetEnvironmentVariable('TEBA_KB_ROOT',$null,'User')};
 [Environment]::SetEnvironmentVariable('Path',($lista -join ';'),'User');
 if($propia -and (Get-ScheduledTask -TaskName $nombre -ErrorAction SilentlyContinue)){throw 'No se elimino la tarea'}
 if([Environment]::GetEnvironmentVariable('TEBA_KB_ROOT','User') -eq $actual){throw 'No se elimino la variable'}
 if([Environment]::GetEnvironmentVariable('Path','User') -cne ($lista -join ';')){throw 'No se retiro el PATH'}
}`, JSON.stringify({ base, operacion, restaurar }));
  }
  return { instalar: () => ejecutar('instalar'), desinstalar: () => ejecutar('desinstalar'), tarea: () => { const r=ejecutar('estado'); return r === true || r === 'si'; }, capturar: () => { const r=ejecutar('capturar'); return typeof r === 'string' ? JSON.parse(r) : r; }, restaurar: s => ejecutar('restaurar', s) };
}
