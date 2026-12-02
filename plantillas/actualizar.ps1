[CmdletBinding()]
param([switch]$Silencioso, [switch]$SimularSistema, [switch]$Desinstalar,
      [string]$ClaveNueva, [string]$MotorTexto, [switch]$SoloFunciones)
$ErrorActionPreference = 'Stop'
Import-Module Microsoft.PowerShell.Security -ErrorAction Stop
Remove-Item Env:TEBA_KB_TOKEN -ErrorAction SilentlyContinue
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$base = Join-Path $env:LOCALAPPDATA 'TEBA-NABEK'
$homeUsuario = $env:USERPROFILE
$simular = $SimularSistema -or $env:TEBA_KB_DRY_SYSTEM -eq '1'
$nombreTarea = 'TEBA-NABEK Actualizar'
$api = 'https://api.github.com/repos/desarrollo-teba/teba-nabek-conocimiento'
function Decir([string]$texto) { if (-not $Silencioso) { Write-Host $texto } }
function Guardar([string]$ruta, $valor) {
    SinEnlaces $ruta; SinEnlaces ($ruta+'.tmp')
    [IO.File]::WriteAllText($ruta + '.tmp', (ConvertTo-Json -InputObject $valor -Depth 12), (New-Object Text.UTF8Encoding($false)))
    Move-Item -LiteralPath ($ruta + '.tmp') -Destination $ruta -Force
}
function Leer([string]$ruta, $defecto) {
    if (Test-Path -LiteralPath $ruta) { return (Get-Content -LiteralPath $ruta -Raw | ConvertFrom-Json) }
    return $defecto
}
function Normal([string]$ruta) { return [IO.Path]::GetFullPath(($ruta -replace '^\\\\\?\\','')).TrimEnd('\').ToLowerInvariant() }
function Item([string]$ruta) { Get-Item -LiteralPath $ruta -Force -ErrorAction SilentlyContinue }
function EsEnlace($item) { return $item -and ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) }
function SinEnlaces([string]$ruta) {
    $p = [IO.Path]::GetFullPath($ruta)
    while ($p) {
        if (EsEnlace (Item $p)) { throw 'Ruta de control enlazada; consulta a TI.' }
        $p = [IO.Path]::GetDirectoryName($p)
    }
}
function Borrar([string]$ruta) {
    $i = Item $ruta
    if (-not $i) { return }
    if (EsEnlace $i) { [IO.Directory]::Delete($ruta); return }
    if ($i.PSIsContainer) {
        foreach ($h in @(Get-ChildItem -LiteralPath $ruta -Force)) { Borrar $h.FullName }
        [IO.Directory]::Delete($ruta)
    } else { [IO.File]::Delete($ruta) }
}
function Registrar([string]$texto) {
    try {
        $p = Join-Path $base 'actualizaciones.log'
        SinEnlaces $p; SinEnlaces ($p+'.1')
        if ((Item $p).Length -gt 524288) { Remove-Item -LiteralPath ($p+'.1') -Force -ErrorAction SilentlyContinue; Move-Item -LiteralPath $p -Destination ($p+'.1') }
        [IO.File]::AppendAllText($p, ([DateTime]::Now.ToString('s')+' '+$texto+"`r`n"))
    } catch { }
}
function NombreSeguro([string]$nombre) {
    return $nombre -and $nombre.Length -le 240 -and $nombre -notmatch '[<>:"\\|?*\x00-\x1f\x7f]' -and $nombre -notmatch '[. ]$' -and $nombre -notmatch '^(?i:CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])(?:\.|$)' -and $nombre -notin @('.','..')
}
function RutaTar([string]$ruta) {
    if ($ruta.Length -gt 240 -or $ruta.StartsWith('/') -or $ruta.Contains('\')) { throw 'Ruta insegura en el paquete.' }
    $partes = $ruta.TrimEnd('/').Split('/')
    if ($partes.Count -gt 32) { throw 'Ruta demasiado profunda.' }
    foreach ($p in $partes) { if (-not (NombreSeguro $p)) { throw 'Nombre inseguro en el paquete.' } }
}
function TextoTar([byte[]]$b, [int]$inicio, [int]$largo) { return [Text.Encoding]::UTF8.GetString($b,$inicio,$largo).Split([char]0)[0] }
function Octal([byte[]]$b,[int]$inicio,[int]$largo) {
    $s = (TextoTar $b $inicio $largo).Trim()
    if ($s -notmatch '^[0-7]+$') { throw 'Cabecera tar invalida.' }
    return [Convert]::ToInt64($s,8)
}
function ValidarTar([string]$archivo) {
    # Descomprimir acotado ANTES de tar.exe; no permitir bombas ni extensiones PAX locales.
    $f = [IO.File]::OpenRead($archivo)
    $gz = New-Object IO.Compression.GZipStream($f,[IO.Compression.CompressionMode]::Decompress)
    $mem = New-Object IO.MemoryStream
    try {
        $buf = New-Object byte[] 65536
        while (($n = $gz.Read($buf,0,$buf.Length)) -gt 0) {
            if ($mem.Length + $n -gt 300MB) { throw 'El paquete descomprimido excede el limite.' }
            $mem.Write($buf,0,$n)
        }
        $b = $mem.ToArray()
    } finally { $gz.Dispose(); $f.Dispose(); $mem.Dispose() }
    $pos=0L; $cuenta=0; $total=0L; $raiz=$null; $vistos=@{}; $ceros=0
    while ($pos + 512 -le $b.Length) {
        $vacio=$true
        for($j=0;$j -lt 512;$j++){if($b[$pos+$j] -ne 0){$vacio=$false;break}}
        if($vacio){$ceros++;$pos+=512;continue}
        if($ceros){throw 'Datos tras el final del tar.'}
        $cuenta++; if($cuenta -gt 20000){throw 'Demasiadas entradas en el paquete.'}
        $checksum=0L
        for($j=0;$j -lt 512;$j++){if($j -ge 148 -and $j -lt 156){$checksum+=32}else{$checksum+=$b[$pos+$j]}}
        if($checksum -ne (Octal $b ($pos+148) 8)){throw 'Checksum de cabecera incorrecto.'}
        $nombre=TextoTar $b $pos 100
        $prefijo=TextoTar $b ($pos+345) 155
        if($prefijo){$nombre=$prefijo+'/'+$nombre}
        $tipo=[char]$b[$pos+156]; $tam=Octal $b ($pos+124) 12
        if($tam -gt 64MB){throw 'Archivo demasiado grande.'}
        $fin=$pos+512+$tam
        if($fin -gt $b.Length){throw 'Paquete truncado.'}
        if($tipo -eq 'g') {
            $pax=TextoTar $b ($pos+512) ([int]$tam)
            if($pax -notmatch '^52 comment=[a-f0-9]{40}\n$'){throw 'Extension tar no autorizada.'}
        } else {
            if($tipo -ne '0' -and $tipo -ne [char]0 -and $tipo -ne '5'){throw 'El paquete contiene enlaces o extensiones no permitidas.'}
            if($tipo -eq '5' -and $tam -ne 0){throw 'Directorio tar invalido.'}
            RutaTar $nombre
            $limpio=$nombre.TrimEnd('/')
            if($vistos.ContainsKey($limpio)){throw 'Rutas duplicadas en el paquete.'};$vistos[$limpio]=$true
            $primero=$limpio.Split('/')[0]
            if(-not $raiz){$raiz=$primero};if($primero -cne $raiz){throw 'El paquete no tiene una sola raiz.'}
            $total+=$tam; if($total -gt 256MB){throw 'Contenido demasiado grande.'}
        }
        $pos=$pos+512+[long]([Math]::Ceiling($tam/512.0)*512)
    }
    if($ceros -lt 2 -or $pos -ne $b.Length -or -not $raiz){throw 'Final de tar invalido.'}
    return @{Raiz=$raiz; Total=$total; Entradas=$cuenta}
}
function Extraer([string]$archivo,[string]$destino) {
    $v=ValidarTar $archivo
    $lista = & "$env:SystemRoot\System32\tar.exe" -tvzf $archivo 2>&1
    if($LASTEXITCODE -ne 0){throw 'No se pudo listar el paquete.'}
    foreach($linea in $lista){if([string]$linea -notmatch '^[d-]'){throw 'Listado tar inseguro.'}}
    [IO.Directory]::CreateDirectory($destino)|Out-Null
    & "$env:SystemRoot\System32\tar.exe" -xzf $archivo -C $destino --strip-components 1 2>$null
    if($LASTEXITCODE -ne 0){throw 'No se pudo extraer el paquete.'}
    $total=0L; $cantidad=0
    foreach($i in @(Get-ChildItem -LiteralPath $destino -Recurse -Force)) {
        if(EsEnlace $i){throw 'Enlace inesperado tras extraer.'}
        $cantidad++;if(-not $i.PSIsContainer){$total+=$i.Length;if($i.Length -gt 64MB){throw 'Archivo extraido demasiado grande.'}}
    }
    if($cantidad -gt 20000 -or $total -ne $v.Total){throw 'La extraccion no coincide con el paquete.'}
}
function Peticion([string]$sufijo,[string]$destino) {
    $url=$api+$sufijo
    for($r=0;$r -lt 8;$r++) {
        $req=[Net.HttpWebRequest]::Create($url);$req.AllowAutoRedirect=$false;$req.Timeout=60000;$req.ReadWriteTimeout=60000
        $req.UserAgent='teba-nabek-instalador';$req.Accept='application/vnd.github+json'
        if(([Uri]$url).GetLeftPart([UriPartial]::Authority) -eq 'https://api.github.com'){$req.Headers['Authorization']='Bearer '+$clave}
        $resp=$null
        try {
            $resp=$req.GetResponse();$codigo=[int]$resp.StatusCode
            if($codigo -in @(301,302,303,307,308)) {
                $otra=New-Object Uri(([Uri]$url),$resp.Headers['Location'])
                if($otra.Scheme -ne 'https'){throw 'Redireccion insegura.'}
                $url=$otra.AbsoluteUri;continue
            }
            if($codigo -ne 200){throw 'GitHub no esta disponible.'}
            $stream=$resp.GetResponseStream();$mem=New-Object IO.MemoryStream
            try {
                $buf=New-Object byte[] 65536
                while(($n=$stream.Read($buf,0,$buf.Length)) -gt 0){if($mem.Length+$n -gt 256MB){throw 'Descarga demasiado grande.'};$mem.Write($buf,0,$n)}
                if($destino){[IO.File]::WriteAllBytes($destino,$mem.ToArray());return}
                return ([Text.Encoding]::UTF8.GetString($mem.ToArray())|ConvertFrom-Json)
            } finally {$stream.Dispose();$mem.Dispose()}
        } finally {if($resp){$resp.Close()}}
    }
    throw 'Demasiadas redirecciones.'
}
function Activar([string]$version) {
    if(-not ('JunctionAtomica' -as [type])) {
        Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
public static class JunctionAtomica {
 [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
 static extern SafeFileHandle CreateFileW(string n,uint a,uint c,IntPtr s,uint d,uint f,IntPtr t);
 [DllImport("kernel32.dll", SetLastError=true)]
 static extern bool SetFileInformationByHandle(SafeFileHandle h,int c,IntPtr b,uint l);
 public static void Cambiar(string origen,string destino) {
  using(var h=CreateFileW(origen,0x10000,7,IntPtr.Zero,3,0x02200000,IntPtr.Zero)) {
   if(h.IsInvalid)throw new Win32Exception(Marshal.GetLastWin32Error());
   byte[] n=System.Text.Encoding.Unicode.GetBytes(destino);
   int o=IntPtr.Size==8?20:12; int l=o+n.Length+2; IntPtr b=Marshal.AllocHGlobal(l);
   try {for(int i=0;i<l;i++)Marshal.WriteByte(b,i,0);
    Marshal.WriteInt32(b,0,3);Marshal.WriteInt32(b,IntPtr.Size==8?16:8,n.Length);Marshal.Copy(n,0,IntPtr.Add(b,o),n.Length);
    if(!SetFileInformationByHandle(h,22,b,(uint)l))throw new Win32Exception(Marshal.GetLastWin32Error());
   }finally{Marshal.FreeHGlobal(b);}
  }
 }
}
'@
    }
    $actual=Join-Path $base 'actual';$nuevo=$actual+'.nuevo'
    if(Item $nuevo){if(-not (EsEnlace (Item $nuevo))){throw 'Activacion provisional ajena.'};[IO.Directory]::Delete($nuevo)}
    New-Item -ItemType Junction -Path $nuevo -Target $version|Out-Null
    try {
        try { [JunctionAtomica]::Cambiar($nuevo,$actual) }
        catch {if(Item $actual){throw};New-Item -ItemType Junction -Path $actual -Target $version|Out-Null}
    } finally {if(Item $nuevo){[IO.Directory]::Delete($nuevo)}}
}
function EnlaceValido($e) {
    if(-not $e.ruta -or -not $e.destino){return $false}
    $n=[IO.Path]::GetFileName($e.ruta)
    if(-not (NombreSeguro $n) -or $n.StartsWith('_')){return $false}
    $permitidos=@((Join-Path $homeUsuario ".agents/skills/teba-nabek/$n"),(Join-Path $homeUsuario ".claude/skills/$n"),(Join-Path $homeUsuario ".codex/skills/$n"))
    return (Normal $e.ruta) -in @($permitidos|ForEach-Object {Normal $_}) -and (Normal $e.destino) -eq (Normal (Join-Path $base "actual/skills/$n"))
}
function Propio($e) {
    if(-not (EnlaceValido $e)){return $false}
    SinEnlaces ([IO.Path]::GetDirectoryName($e.ruta))
    $i=Item $e.ruta
    return (EsEnlace $i) -and (Normal ([string]$i.Target)) -eq (Normal $e.destino)
}
function Enlazar($nombres) {
    $ruta=Join-Path $base 'enlaces.json';$antes=@(Leer $ruta @());$nuevos=@()
    $dirs=@((Join-Path $homeUsuario '.agents/skills/teba-nabek'))
    foreach($d in @('.claude','.codex')){if(Test-Path -LiteralPath (Join-Path $homeUsuario "$d/skills") -PathType Container){$dirs+=Join-Path $homeUsuario "$d/skills"}}
    foreach($d in $dirs){
        SinEnlaces $d;[IO.Directory]::CreateDirectory($d)|Out-Null
        foreach($n in $nombres){
            $e=@{ruta=(Join-Path $d $n);destino=(Join-Path $base "actual/skills/$n")}
            $i=Item $e.ruta
            if($i -and -not @($antes|Where-Object {$_.ruta -eq $e.ruta -and (Propio $_)}).Count){Decir "Se conserva contenido ajeno: $n";continue}
            if(-not $i){New-Item -ItemType Junction -Path $e.ruta -Target $e.destino|Out-Null}
            $nuevos+=$e
            Guardar $ruta @($antes+$nuevos|Sort-Object -Property ruta -Unique)
        }
    }
    foreach($e in $antes){if($e.ruta -notin @($nuevos|ForEach-Object {$_.ruta}) -and (Propio $e)){[IO.Directory]::Delete($e.ruta)}}
    Guardar $ruta @($nuevos)
}
function Accion {
    return @{ejecutable=(Join-Path $env:SystemRoot 'System32/WindowsPowerShell/v1.0/powershell.exe');argumentos=('-NoLogo -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "'+(Join-Path $base 'app/actualizar.ps1')+'" -Silencioso')}
}
function TareaPropia($t,$a) {
    return $t -and @($t.Actions).Count -eq 1 -and $t.Actions[0].Execute -ieq $a.ejecutable -and $t.Actions[0].Arguments -ceq $a.argumentos
}
function Sistema([switch]$Quitar) {
    $a=Accion;$actual=Join-Path $base 'actual'
    if($simular){
        $p=Join-Path $base 'sistema-simulado.json';$s=Leer $p $null
        if(-not $s){$s=[pscustomobject]@{variables=@{};tarea=$null;actualizaciones=0}}
        if($s.tarea -and ($s.tarea.ejecutable -ine $a.ejecutable -or $s.tarea.argumentos -cne $a.argumentos)){if($Quitar){return};throw 'La tarea es ajena.'}
        if($Quitar){$s.tarea=$null;$s.variables=@{}}else{$s.variables=@{TEBA_KB_ROOT=$actual};$s.tarea=@{ejecutable=$a.ejecutable;argumentos=$a.argumentos;horarios=@('inicio de sesion','08:30','13:30');oculta=$true};$s.actualizaciones++}
        Guardar $p $s;return
    }
    $t=Get-ScheduledTask -TaskName $nombreTarea -ErrorAction SilentlyContinue
    $propia=TareaPropia $t $a
    if($Quitar){
        if($propia){Unregister-ScheduledTask -TaskName $nombreTarea -Confirm:$false}
        if([Environment]::GetEnvironmentVariable('TEBA_KB_ROOT','User') -eq $actual){[Environment]::SetEnvironmentVariable('TEBA_KB_ROOT',$null,'User')}
        if($propia -and (Get-ScheduledTask -TaskName $nombreTarea -ErrorAction SilentlyContinue)){throw 'La tarea no se elimino.'};return
    }
    if($t -and -not $propia){throw 'La tarea existente es ajena; no se reemplazara.'}
    $accion=New-ScheduledTaskAction -Execute $a.ejecutable -Argument $a.argumentos
    $usuario=[Security.Principal.WindowsIdentity]::GetCurrent().Name
    $triggers=@((New-ScheduledTaskTrigger -AtLogOn -User $usuario),(New-ScheduledTaskTrigger -Daily -At '08:30'),(New-ScheduledTaskTrigger -Daily -At '13:30'))
    $principal=New-ScheduledTaskPrincipal -UserId $usuario -LogonType Interactive -RunLevel Limited
    $ajustes=New-ScheduledTaskSettingsSet -Hidden -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 20)
    Register-ScheduledTask -TaskName $nombreTarea -Action $accion -Trigger $triggers -Principal $principal -Settings $ajustes -Force|Out-Null
    $leida=Get-ScheduledTask -TaskName $nombreTarea
    if(-not (TareaPropia $leida $a) -or $leida.Triggers.Count -ne 3 -or -not $leida.Settings.Hidden){throw 'La tarea registrada no coincide.'}
    [Environment]::SetEnvironmentVariable('TEBA_KB_ROOT',$actual,'User')
    if([Environment]::GetEnvironmentVariable('TEBA_KB_ROOT','User') -ne $actual){throw 'No se guardo la variable.'}
}
function Skills([string]$dir) {
    return @(Get-ChildItem -LiteralPath (Join-Path $dir 'skills') -Directory|Where-Object {-not $_.Name.StartsWith('_') -and (NombreSeguro $_.Name) -and (Test-Path -LiteralPath (Join-Path $_.FullName 'SKILL.md') -PathType Leaf)}|ForEach-Object {$_.Name})
}
function CopiarMotor {
    $app=Join-Path $base 'app';[IO.Directory]::CreateDirectory($app)|Out-Null
    if($MotorTexto){
        $motorRuta=Join-Path $app 'actualizar.ps1'
        SinEnlaces $motorRuta;SinEnlaces ($motorRuta+'.tmp')
        [IO.File]::WriteAllText(($motorRuta+'.tmp'),$MotorTexto,(New-Object Text.UTF8Encoding($true)))
        Move-Item -LiteralPath ($motorRuta+'.tmp') -Destination $motorRuta -Force
    }
    $cmd=@'
@echo off
setlocal
set "TEBA_DESINSTALAR=%~dp0app\actualizar.ps1"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -Command "& $env:TEBA_DESINSTALAR -Desinstalar -SimularSistema:($env:TEBA_KB_DRY_SYSTEM -eq '1')" & exit
'@
    [IO.File]::WriteAllText((Join-Path $base 'Desinstalar TEBA-NABEK.cmd'),($cmd -replace "`r?`n","`r`n"),[Text.Encoding]::ASCII)
}
if($SoloFunciones){return}
$mutex=$null;$tomado=$false;$clave=$null;$codigo=0;$puedeRegistrar=$false
try {
    if(-not $homeUsuario -or -not $env:LOCALAPPDATA){throw 'Falta el perfil de Windows.'}
    if($simular){
        foreach($perfilPrueba in @($homeUsuario,$env:LOCALAPPDATA)){
            if((Normal $perfilPrueba) -notmatch '\\hermes\\cache\\scratch\\teba-cmd-[^\\]+\\') {throw 'La simulacion requiere USERPROFILE y LOCALAPPDATA scratch teba-cmd-*.'}
        }
    }
    $hash=[Security.Cryptography.SHA256]::Create();try{$id=([BitConverter]::ToString($hash.ComputeHash([Text.Encoding]::UTF8.GetBytes((Normal $base))))).Replace('-','')}finally{$hash.Dispose()}
    $mutex=New-Object Threading.Mutex($false,('Global\TEBA-NABEK-CMD-'+$id))
    try{$tomado=$mutex.WaitOne(0)}catch [Threading.AbandonedMutexException]{$tomado=$true}
    if(-not $tomado){throw 'Ya hay una instalacion en curso.'}
    SinEnlaces $base
    if(Test-Path -LiteralPath $base){
        $marca=Leer (Join-Path $base 'propiedad.json') $null
        if(-not $marca -or $marca.producto -ne 'teba-nabek-instalador'){throw 'La carpeta de instalacion es ajena.'}
    }elseif($Desinstalar){Decir 'No hay instalacion.';return}
    [IO.Directory]::CreateDirectory($base)|Out-Null
    foreach($p in @('propiedad.json','app','versiones','estado.json','enlaces.json','clave.dpapi','sistema-simulado.json','actualizaciones.log','Desinstalar TEBA-NABEK.cmd')){SinEnlaces (Join-Path $base $p)}
    $actual=Join-Path $base 'actual';$i=Item $actual
    if($i -and (-not (EsEnlace $i) -or (Normal ([IO.Path]::GetDirectoryName([string]$i.Target))) -ne (Normal (Join-Path $base 'versiones')) -or [IO.Path]::GetFileName([string]$i.Target) -notmatch '^[a-f0-9]{12}$')){throw 'La version activa es ajena.'}
    Guardar (Join-Path $base 'propiedad.json') @{producto='teba-nabek-instalador';formato=1}
    $puedeRegistrar=$true
    if($Desinstalar){
        Sistema -Quitar
        foreach($e in @(Leer (Join-Path $base 'enlaces.json') @())){if(Propio $e){[IO.Directory]::Delete($e.ruta)}}
        Borrar $base
        Decir 'Conocimiento desinstalado. Tus otras carpetas se conservaron.'
    }else{
        Decir 'Preparando el conocimiento TEBA-NABEK...'
        $rutaClave=Join-Path $base 'clave.dpapi'
        if($ClaveNueva){$clave=$ClaveNueva}else{
            $sec=ConvertTo-SecureString ([IO.File]::ReadAllText($rutaClave));$ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
            try{$clave=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)}finally{[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)}
        }
        $null=Peticion ''
        $sha=(Peticion '/commits/main').sha
        if($sha -notmatch '^[a-f0-9]{40}$'){throw 'Version no valida.'}
        $estado=Leer (Join-Path $base 'estado.json') $null
        $version=Join-Path $base ('versiones/'+$sha.Substring(0,12))
        $pendiente=$false
        if(-not $estado -or $estado.sha -ne $sha -or -not (Test-Path -LiteralPath $actual)){
            [IO.Directory]::CreateDirectory((Join-Path $base 'versiones'))|Out-Null
            $paquete=Join-Path $base 'descarga.tar.gz';$temporal=$version+'.nuevo'
            SinEnlaces $paquete;SinEnlaces $temporal
            try{
                Peticion ('/tarball/'+$sha) $paquete
                Borrar $temporal;Extraer $paquete $temporal
                if(-not (Skills $temporal).Count){throw 'No hay skills validas.'}
                if(Item $version){
                    if($i -and (Normal ([string]$i.Target)) -eq (Normal $version)){throw 'Colision con la version activa.'}
                    SinEnlaces $version;Borrar $version
                }
                Move-Item -LiteralPath $temporal -Destination $version
                $pendiente=$true
            }finally{Remove-Item -LiteralPath $paquete -Force -ErrorAction SilentlyContinue;Borrar $temporal}
        }else{Decir 'El conocimiento ya esta actualizado.'}
        # El puntero anterior nunca se quita primero. Un fallo atomico lo conserva.
        if($pendiente){Activar $version}
        $nombres=Skills $actual
        Enlazar $nombres
        CopiarMotor
        Sistema
        $sec=ConvertTo-SecureString $clave -AsPlainText -Force
        SinEnlaces ($rutaClave+'.tmp')
        [IO.File]::WriteAllText(($rutaClave+'.tmp'),(ConvertFrom-SecureString $sec))
        Move-Item -LiteralPath ($rutaClave+'.tmp') -Destination $rutaClave -Force
        Guardar (Join-Path $base 'estado.json') @{sha=$sha;version='1.2.0';ultimaComprobacion=[DateTime]::UtcNow.ToString('o')}
        $dirs=@(Get-ChildItem -LiteralPath (Join-Path $base 'versiones') -Directory|Where-Object {$_.Name -match '^[a-f0-9]{12}$' -and $_.FullName -ne $version}|Sort-Object LastWriteTime -Descending)
        foreach($d in @($dirs|Select-Object -Skip 1)){Borrar $d.FullName}
        Registrar 'Actualizacion completada.'
        Decir 'Listo. Reinicia tus agentes.'
    }
}catch{
    $codigo=1
    if($simular -and $env:TEBA_KB_DIAGNOSTICO -eq '1') {
        $detalle=$_.Exception.Message
        if($clave){$detalle=$detalle.Replace($clave,'[CLAVE OCULTA]')}
        $detalle=$detalle -replace '(?:gh[pousr]_[A-Za-z0-9_]+|github_pat_[A-Za-z0-9_]+)','[CLAVE OCULTA]'
        Write-Host ('Diagnostico de prueba: '+$detalle+'; linea '+$_.InvocationInfo.ScriptLineNumber)
    }
    # No se registran excepciones, respuestas HTTP ni valores de la clave.
    $mensaje='No se pudo completar. Comprueba Internet o pide ayuda a TI. La version anterior se conserva si fallo la descarga o la activacion.'
    if($puedeRegistrar){Registrar $mensaje}
    Decir $mensaje
}finally{
    $clave=$null;$ClaveNueva=$null
    if($tomado){$mutex.ReleaseMutex()};if($mutex){$mutex.Dispose()}
    if(-not $Silencioso -and -not ($simular -and $env:TEBA_KB_NO_PAUSA -eq '1')){Read-Host 'Pulsa Enter para cerrar'|Out-Null}
}
$global:LASTEXITCODE=$codigo
exit $codigo
