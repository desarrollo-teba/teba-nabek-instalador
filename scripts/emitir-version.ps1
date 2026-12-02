# Emitir una versión pública revisada. No modifica el repositorio privado.
[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)][ValidatePattern('^\d+\.\d+\.\d+$')][string]$Version,
    [switch]$PrepararSolo
)
$ErrorActionPreference = 'Stop'
$repo = 'desarrollo-teba/teba-nabek-instalador'
$git = 'C:/Program Files/Git/cmd/git.exe'
$raiz = if ($PSScriptRoot) { Split-Path $PSScriptRoot -Parent } else { (Get-Location).Path }
$utf8 = New-Object Text.UTF8Encoding($false)
function Guardar([string]$Ruta, [string]$Texto) { [IO.File]::WriteAllText($Ruta, $Texto, $utf8) }
function Git-Exigir { & $git @args; if($LASTEXITCODE -ne 0){throw 'Fallo de Git; no se continuara la emision.'} }
Push-Location $raiz
try {
    if($env:TEBA_KB_TOKEN){throw 'Emite versiones sin TEBA_KB_TOKEN en el entorno.'}
    & gh auth status; if($LASTEXITCODE -ne 0){throw 'Autentica gh antes de emitir.'}
    if((& $git branch --show-current) -ne 'main'){throw 'La emision exige la rama main.'}
    if((& $git status --porcelain)){throw 'Confirma primero todos los cambios revisados.'}
    & $git show-ref --verify --quiet "refs/tags/v$Version"
    if($LASTEXITCODE -eq 0){throw 'La etiqueta ya existe; nunca se mueve ni reemplaza.'}
    $p = Join-Path $raiz 'package.json'; $j=[IO.File]::ReadAllText($p)
    $c = Join-Path $raiz 'cli.js'; $cli=[IO.File]::ReadAllText($c)
    if(($j|ConvertFrom-Json).version -ne $Version){
        Guardar $p ([regex]::Replace($j,'"version": "[^"]+"',('"version": "'+$Version+'"')))
        Guardar $c ([regex]::Replace($cli,"const VERSION = '[^']+';",("const VERSION = '"+$Version+"';")))
        Git-Exigir add -- package.json cli.js
        Git-Exigir commit -m "Actualizar instalador a $Version"
    }
    & npm.cmd test; if($LASTEXITCODE -ne 0){throw 'Las pruebas fallaron; no se publica.'}
    $scratch=Join-Path $env:LOCALAPPDATA 'hermes/cache/scratch'
    $salida=Join-Path $scratch ('teba-inst-emision-'+[Guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $salida -Force | Out-Null
    $archivo=Join-Path $salida 'instalador.tar.gz'
    # Solo payload ejecutable: NO incluye bootstrap ni README (evita hash autorreferente).
    Git-Exigir archive --format=tar.gz --prefix=instalador/ "--output=$archivo" HEAD cli.js package.json lib
    $hash=(Get-FileHash -LiteralPath $archivo -Algorithm SHA256).Hash.ToLowerInvariant()
    $p=Join-Path $raiz 'instalar.ps1';$s=[IO.File]::ReadAllText($p)
    $s=[regex]::Replace($s,"\`$versionFijada = '[^']*'",("`$versionFijada = 'v"+$Version+"'"))
    $s=[regex]::Replace($s,"\`$sha256Fijado = '[^']*'",("`$sha256Fijado = '"+$hash+"'"))
    Guardar $p $s
    $p=Join-Path $raiz 'README.md';$s=[IO.File]::ReadAllText($p)
    $s=[regex]::Replace($s,'/teba-nabek-instalador/v\d+\.\d+\.\d+/instalar.ps1',('/teba-nabek-instalador/v'+$Version+'/instalar.ps1'))
    Guardar $p $s
    Write-Host "Payload preparado: $archivo"
    Write-Host "SHA-256: $hash"
    if($PrepararSolo){Write-Host 'Solo preparado; revisa los cambios. No se creo etiqueta ni release.'; return}
    Git-Exigir add -- instalar.ps1 README.md
    Git-Exigir commit -m "Fijar entrega v$Version y verificar SHA-256 del instalador"
    Git-Exigir tag -a "v$Version" -m "Instalador TEBA/NABEK v$Version revisado"
    Git-Exigir -c credential.helper= -c credential.helper=manager push origin main "v$Version"
    & gh release create "v$Version" $archivo --repo $repo --verify-tag --draft --title "Instalador v$Version" --notes "Entrega revisada. SHA-256 del payload: $hash. Arranque fijado por etiqueta y hash."
    if($LASTEXITCODE -ne 0){throw 'No se creo el borrador. No muevas la etiqueta; reanuda cargando el mismo payload.'}
    & gh release edit "v$Version" --repo $repo --draft=false --latest
    if($LASTEXITCODE -ne 0){throw 'No se publico el release.'}
    & gh release view "v$Version" --repo $repo --json tagName,isDraft,assets,url
    if($LASTEXITCODE -ne 0){throw 'No se pudo verificar la publicacion.'}
} finally { Pop-Location }
