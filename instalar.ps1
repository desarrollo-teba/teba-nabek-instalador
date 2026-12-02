# Arranque publico para Windows PowerShell 5.1 y PowerShell 7.
# No usa npm, Git, privilegios de administrador ni cambia ExecutionPolicy.
& {
    $ErrorActionPreference = 'Stop'
    $temporal = $null
    $clave = $env:TEBA_KB_TOKEN
    $tlsAnterior = [Net.ServicePointManager]::SecurityProtocol
    try {
        # Solo el CLI de Node recibe la clave, nunca tar ni otros subprocesos.
        Remove-Item Env:TEBA_KB_TOKEN -ErrorAction SilentlyContinue
        $node = (Get-Command node.exe -ErrorAction SilentlyContinue).Source
        if (-not $node) { throw 'Falta Node.js. Instala Node.js LTS y vuelve a abrir Terminal.' }
        $version = & $node --version
        if ($LASTEXITCODE -ne 0 -or $version -notmatch '^v(\d+)\.' -or [int]$Matches[1] -lt 18) {
            throw 'Se necesita Node.js 18 o posterior. Instala Node.js LTS.'
        }
        $tar = Join-Path $env:SystemRoot 'System32\tar.exe'
        if (-not (Test-Path -LiteralPath $tar)) { throw 'Falta tar.exe de Windows. Consulta a TI.' }
        $temporal = Join-Path ([IO.Path]::GetTempPath()) ('teba-nabek-instalador-' + [Guid]::NewGuid().ToString('N'))
        New-Item -ItemType Directory -Path $temporal | Out-Null
        $archivo = Join-Path $temporal 'instalador.tar.gz'
        $app = Join-Path $temporal 'paquete'
        New-Item -ItemType Directory -Path $app | Out-Null
        [Net.ServicePointManager]::SecurityProtocol = $tlsAnterior -bor [Net.SecurityProtocolType]::Tls12
        Write-Host 'Descargando instalador TEBA/NABEK...'
        # El emisor fija ambos valores; el payload excluye este bootstrap para evitar un hash circular.
        $versionFijada = 'v1.1.0'
        $sha256Fijado = 'c5fc1c5e74da04c858f838b4209c31e782287df9b1270dcd749a1c56627003b9'
        Invoke-WebRequest -UseBasicParsing -Uri "https://github.com/desarrollo-teba/teba-nabek-instalador/releases/download/$versionFijada/instalador.tar.gz" -OutFile $archivo
        if ((Get-FileHash -LiteralPath $archivo -Algorithm SHA256).Hash -ine $sha256Fijado) { throw 'El SHA-256 del instalador no coincide. No se ejecutara. Consulta a TI.' }
        & $tar -xzf $archivo -C $app --strip-components=1
        if ($LASTEXITCODE -ne 0) { throw 'No se pudo abrir el instalador descargado. Intenta de nuevo o consulta a TI.' }
        $cli = Join-Path $app 'cli.js'
        if (-not (Test-Path -LiteralPath $cli)) { throw 'El paquete del instalador no es valido. Consulta a TI.' }
        if ($clave) { $env:TEBA_KB_TOKEN = $clave }
        & $node $cli
        if ($LASTEXITCODE -ne 0) { throw 'No se pudo completar la instalacion. Revisa el mensaje anterior o consulta a TI.' }
    } finally {
        Remove-Item Env:TEBA_KB_TOKEN -ErrorAction SilentlyContinue
        if ($clave) { $env:TEBA_KB_TOKEN = $clave }
        $clave = $null
        [Net.ServicePointManager]::SecurityProtocol = $tlsAnterior
        if ($temporal -and (Test-Path -LiteralPath $temporal)) {
            Remove-Item -LiteralPath $temporal -Recurse -Force
        }
    }
}
