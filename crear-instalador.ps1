[CmdletBinding()]
param(
    [string]$CarpetaSalida = (Join-Path $env:USERPROFILE 'Desktop'),
    [switch]$ClaveDesdeEntorno
)
$ErrorActionPreference = 'Stop'
Import-Module Microsoft.PowerShell.Security -ErrorAction Stop
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$secreto = $null; $clave = $null; $ptr = [IntPtr]::Zero
try {
    if ($ClaveDesdeEntorno) {
        if (-not $env:TEBA_KB_TOKEN) { throw 'Falta TEBA_KB_TOKEN (solo pruebas).' }
        $secreto = ConvertTo-SecureString $env:TEBA_KB_TOKEN -AsPlainText -Force
        Remove-Item Env:TEBA_KB_TOKEN
    } else { $secreto = Read-Host 'Clave de lectura de GitHub (no se muestra)' -AsSecureString }
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secreto)
    $clave = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
    $r = Invoke-WebRequest -UseBasicParsing -Uri 'https://api.github.com/repos/desarrollo-teba/teba-nabek-conocimiento' -Headers @{ Authorization = "Bearer $clave"; 'User-Agent' = 'teba-nabek-instalador'; Accept = 'application/vnd.github+json' } -TimeoutSec 60
    if ($r.StatusCode -ne 200) { throw 'Acceso no autorizado.' }
    # Ofuscacion reversible, NO cifrado: cualquiera con el .cmd puede recuperar la clave.
    $bytes = [Text.Encoding]::UTF8.GetBytes($clave)
    for ($i = 0; $i -lt $bytes.Length; $i++) { $bytes[$i] = $bytes[$i] -bxor 173 }
    $ofuscada = [Convert]::ToBase64String($bytes)
    $motor = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'plantillas/actualizar.ps1'))
    $carga = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($motor))
    $cmd = @'
@echo off
setlocal
set "TEBA_CMD_ARCHIVO=%~f0"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -Command "$s=[IO.File]::ReadAllText($env:TEBA_CMD_ARCHIVO); & ([scriptblock]::Create($s.Substring($s.LastIndexOf('# MOTOR_TEBA_NABEK')+18)))"
exit /b %errorlevel%
# MOTOR_TEBA_NABEK
$ErrorActionPreference='Stop'
try {
 $b=[Convert]::FromBase64String('__CLAVE__')
 for($i=0;$i -lt $b.Length;$i++){$b[$i]=$b[$i] -bxor 173}
 $clave=[Text.Encoding]::UTF8.GetString($b)
 $motor=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('__MOTOR__'))
 & ([scriptblock]::Create($motor)) -ClaveNueva $clave -MotorTexto $motor -SimularSistema:($env:TEBA_KB_DRY_SYSTEM -eq '1')
 exit $LASTEXITCODE
} catch { Write-Host 'No se pudo iniciar. Pide ayuda a TI.'; Read-Host 'Pulsa Enter para cerrar'; exit 1 }
'@
    $cmd = $cmd.Replace('__CLAVE__', $ofuscada).Replace('__MOTOR__', $carga)
    [IO.Directory]::CreateDirectory($CarpetaSalida) | Out-Null
    $salida = Join-Path $CarpetaSalida 'Instalar TEBA-NABEK.cmd'
    [IO.File]::WriteAllText($salida, ($cmd -replace "`r?`n", "`r`n"), [Text.Encoding]::ASCII)
    Write-Host "Instalador creado: $salida"
    Write-Host 'Entregalo solo por un canal privado. Si se filtra, revoca la clave y genera otro.'
} catch {
    Write-Host 'No se pudo generar el instalador. Comprueba la clave, sus permisos e Internet.'
    exit 1
} finally {
    if ($ptr -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
    $clave = $null; $secreto = $null; $bytes = $null
}
