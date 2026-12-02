# Conocimiento TEBA/NABEK

Instala las instrucciones y los datos internos de TEBA/NABEK para tus asistentes. No necesitas una cuenta de GitHub ni saber usar Git. TI debe entregarte una clave de acceso.

## Requisitos

- Windows 11, disco local NTFS y sesión de usuario normal. No ejecutes como administrador.
- Node.js LTS (el programa acepta Node.js 18 o posterior; recomendamos la LTS vigente).
- Internet para instalar y actualizar. El conocimiento instalado puede leerse sin Internet.
- PowerShell 5.1 y `tar.exe`, incluidos en Windows 11. Las políticas de tu empresa deben permitir tareas programadas de usuario, Windows Script Host y compilación local mediante PowerShell. Si están bloqueados, consulta a TI.

Para instalar Node.js, abre Terminal y pega:

```powershell
winget install OpenJS.NodeJS.LTS
```

Después **cierra y vuelve a abrir Terminal**.

## Instalar: un comando

Abre **PowerShell** (no el símbolo del sistema), pega esta línea y pulsa Enter:

```powershell
irm https://raw.githubusercontent.com/desarrollo-teba/teba-nabek-instalador/main/instalar.ps1 | iex
```

Descarga y ejecuta el instalador público de TEBA/NABEK desde GitHub. Solo debes ejecutar este comando si confías en TEBA/NABEK y en esa dirección. No requiere Git ni depende de la versión de npm; tampoco cambia las políticas de PowerShell. Si tu empresa lo bloquea, consulta a TI: no desactives la protección.

Pega la clave que te entregó TI cuando el programa la solicite y pulsa Enter. **No aparecerán caracteres ni asteriscos** mientras la introduces; es normal. No escribas la clave dentro del comando.

Al terminar, abre una nueva Terminal y reinicia tus asistentes. Si Claude Code o Codex todavía no estaban instalados, vuelve a ejecutar la instalación después de instalarlos.

### Alternativa con npx

Si prefieres npx, este comando funciona con npm 10, 11 y 12, sin instalar Git:

```powershell
npx.cmd -y --allow-remote=all https://github.com/desarrollo-teba/teba-nabek-instalador/archive/refs/heads/main.tar.gz
```

Se escribe `npx.cmd` para que PowerShell use el lanzador de Windows, incluso cuando su política bloquea `npx.ps1`; no cambia ninguna política.

Con npm 12, omitir `--allow-remote=all` produce `EALLOWREMOTE`. No uses el comando abreviado `npx github:...`: puede requerir Git y, con npm 12, autorización adicional (`EALLOWGIT`).

## Qué hace

- Descarga el conocimiento desde el repositorio privado de TEBA/NABEK, sin instalar Git ni descargar el historial de Git.
- Guarda los archivos en `%LOCALAPPDATA%\TEBA-NABEK` y conserva dos versiones.
- Crea enlaces a las skills en `.agents\skills\teba-nabek`, y en `.claude\skills` y `.codex\skills` si existen esos programas. No reemplaza carpetas ajenas; avisa si encuentra un nombre ocupado.
- Configura la variable de usuario `TEBA_KB_ROOT` para que las skills encuentren los datos.
- Agrega su carpeta `bin` al PATH **de usuario**, sin usar `setx` ni truncarlo. Las consolas abiertas antes de la instalación deben cerrarse.
- Programa comprobaciones silenciosas al iniciar sesión y diariamente a las **08:30 y 13:30**, hora local del equipo. El usuario debe tener una sesión iniciada; no se pide contraseña ni elevación. Una ejecución omitida se intenta cuando vuelva a estar disponible.
- Guarda un registro de mantenimiento sin la clave. Si no hay conexión, conserva la versión instalada.

## Actualizar

```powershell
teba-kb actualizar
```

También puedes volver a ejecutar el comando PowerShell de instalación, o usar npx si aún no abriste otra Terminal:

```powershell
npx.cmd -y --allow-remote=all https://github.com/desarrollo-teba/teba-nabek-instalador/archive/refs/heads/main.tar.gz actualizar
```

Las tareas automáticas actualizan **el conocimiento**, no Node.js ni el código público del instalador. Para renovar el instalador, vuelve a ejecutar el comando PowerShell de instalación o la alternativa `npx`.

### Si la clave expiró o no funciona

**Pide una nueva clave a TI** y ejecuta:

```powershell
teba-kb actualizar --clave-nueva
```

No envíes la clave junto con capturas de pantalla o registros de errores.

## Ver el estado

```powershell
teba-kb estado
```

Muestra el SHA de conocimiento instalado, la fecha de instalación, la última comprobación correcta, las skills enlazadas por asistente y si está registrada la tarea automática. El registro de intentos fallidos está en `%LOCALAPPDATA%\TEBA-NABEK\actualizaciones.log`.

## Desinstalar

```powershell
teba-kb desinstalar
```

Te pedirá escribir `SI`. Para automatizarlo: `teba-kb desinstalar --si`.

También funciona:

```powershell
npx.cmd -y --allow-remote=all https://github.com/desarrollo-teba/teba-nabek-instalador/archive/refs/heads/main.tar.gz desinstalar
```

Se elimina el conocimiento, su clave cifrada, sus enlaces registrados, su tarea y sus entradas de entorno. Tus otras skills se conservan. No guardes documentos personales dentro de `%LOCALAPPDATA%\TEBA-NABEK`: esa carpeta pertenece al instalador y se borra al desinstalar.

## Privacidad

La clave solo autoriza lectura del repositorio privado indicado por TI. Se envía por HTTPS a la API de GitHub y se guarda cifrada mediante **DPAPI del usuario de Windows** en `clave.dpapi`. No se pasa a PowerShell por argumentos ni por variables de entorno; se transmite por entrada estándar. No se imprime ni se incorpora a los registros. Una clave cifrada no se puede trasladar a otro usuario/equipo como forma de instalación.

No enviamos tus conversaciones, archivos personales ni datos de tus asistentes. No hay telemetría. GitHub recibe las solicitudes necesarias para validar la clave y descargar el conocimiento; las redirecciones a otros servidores HTTPS no reciben el encabezado de autorización. Otros programas que ejecuten con tu misma cuenta de Windows podrían descifrar DPAPI: protege tu sesión y avisa a TI si sospechas un acceso indebido.

## Para administración y desarrollo

Consulta [docs/PUBLICAR.md](docs/PUBLICAR.md) y [docs/PRUEBAS.md](docs/PRUEBAS.md). El instalador no tiene dependencias de npm.
