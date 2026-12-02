"""Regresiones sin red: valida tarballs antes de extraer y activacion atomica."""
import io, os, pathlib, subprocess, tarfile, tempfile
REPO=pathlib.Path(__file__).resolve().parents[1]
raiz=pathlib.Path(tempfile.mkdtemp(prefix='teba-cmd-seguridad-',dir='C:/Users/Teba/AppData/Local/hermes/cache/scratch'))
def paquete(nombre, ruta='repo/skills/ejemplo/SKILL.md', tipo=tarfile.REGTYPE, tam=4, duplicado=False):
    p=raiz/(nombre+'.tar.gz')
    with tarfile.open(p,'w:gz',format=tarfile.USTAR_FORMAT) as t:
        i=tarfile.TarInfo(ruta);i.type=tipo;i.size=tam if tipo==tarfile.REGTYPE else 0;i.linkname='../../afuera'
        t.addfile(i,io.BytesIO(b'hola') if tam==4 and tipo==tarfile.REGTYPE else None)
        if duplicado:t.addfile(i,io.BytesIO(b'hola'))
    return p
paquete('bueno')
paquete('traversal','repo/../afuera')
paquete('absoluto','/afuera')
paquete('ads','repo/a:b')
paquete('dispositivo','repo/CON.txt')
paquete('ambiguo','repo/a. ')
paquete('control','repo/a\x7f')
paquete('profundo','repo/'+'a/'*33+'f')
paquete('symlink',tipo=tarfile.SYMTYPE)
paquete('hardlink',tipo=tarfile.LNKTYPE)
paquete('duplicado',duplicado=True)
# Tamaño malicioso se rechaza antes de comprobar el truncamiento.
p=paquete('grande')
import gzip
b=bytearray(gzip.decompress(p.read_bytes()));b[124:136]=b'04000000000\0';b[148:156]=b'        ';b[148:156]=f'{sum(b[:512]):06o}\0 '.encode();p.write_bytes(gzip.compress(b))
p=paquete('checksum');b=bytearray(gzip.decompress(p.read_bytes()));b[0]^=1;p.write_bytes(gzip.compress(b))
script=raiz/'comprobar.ps1'
script.write_text('''param($Repo,$Raiz)
$ErrorActionPreference='Stop'
. (Join-Path $Repo 'plantillas/actualizar.ps1') -SoloFunciones
$v=ValidarTar (Join-Path $Raiz 'bueno.tar.gz')
if($v.Total -ne 4){throw 'Paquete correcto rechazado'}
$cuenta=0
foreach($f in Get-ChildItem -LiteralPath $Raiz -Filter '*.tar.gz'){
 if($f.Name -eq 'bueno.tar.gz'){continue}
 $rechazado=$false
 try{$null=ValidarTar $f.FullName}catch{$rechazado=$true}
 if(-not $rechazado){throw ('Paquete inseguro aceptado: '+$f.Name)}
 $cuenta++
}
$base=Join-Path $Raiz 'atomico'
[IO.Directory]::CreateDirectory($base)|Out-Null
$v1=Join-Path $base 'v1';$v2=Join-Path $base 'v2'
[IO.Directory]::CreateDirectory($v1)|Out-Null;[IO.Directory]::CreateDirectory($v2)|Out-Null
Activar $v1
Activar $v2
if((Normal ([string](Item (Join-Path $base 'actual')).Target)) -ne (Normal $v2)){throw 'No se activo la segunda version'}
$fallo=$false
try{Activar (Join-Path $base 'no-existe')}catch{$fallo=$true}
if(-not $fallo -or (Normal ([string](Item (Join-Path $base 'actual')).Target)) -ne (Normal $v2)){throw 'Se perdio la version anterior'}
$simular=$true
$accionAjena=@{ejecutable='ajeno.exe';argumentos='--no-tocar';horarios=@('01:00')}
Guardar (Join-Path $base 'sistema-simulado.json') @{variables=@{AJENA='conservar'};tarea=$accionAjena;actualizaciones=0}
$rechazado=$false
try{Sistema}catch{$rechazado=$true}
if(-not $rechazado){throw 'Se reemplazo una tarea ajena'}
Sistema -Quitar
$guardada=Leer (Join-Path $base 'sistema-simulado.json') $null
if($guardada.tarea.ejecutable -ne 'ajeno.exe'){throw 'Se borro una tarea ajena'}
$afuera=Join-Path $Raiz 'fuera'
[IO.Directory]::CreateDirectory($afuera)|Out-Null
[IO.File]::WriteAllText((Join-Path $afuera 'conservar.txt'),'ajeno')
New-Item -ItemType Junction -Path (Join-Path $base 'enlace-ajeno') -Target $afuera|Out-Null
if(EnlaceValido @{ruta=$afuera;destino=(Join-Path $base 'actual/skills/fuera')}){throw 'Se acepto un inventario manipulado'}
Write-Host "OK: $cuenta tarballs inseguros rechazados; activacion y conservacion de version anterior; tarea e inventario ajenos protegidos."
Borrar $base
if(-not (Test-Path -LiteralPath (Join-Path $afuera 'conservar.txt'))){throw 'El borrado siguio una junction'}
''',encoding='utf-8-sig')
env=os.environ.copy();env.update(USERPROFILE=str(raiz/'perfil'),LOCALAPPDATA=str(raiz/'local'),HOME=str(raiz/'perfil'),TEMP=str(raiz),TMP=str(raiz))
env.pop('TEBA_KB_TOKEN',None)
r=subprocess.run(['powershell.exe','-NoProfile','-ExecutionPolicy','Bypass','-File',str(script),str(REPO),str(raiz)],env=env,capture_output=True)
print(r.stdout.decode(errors='replace'));print(r.stderr.decode(errors='replace'))
assert r.returncode==0
