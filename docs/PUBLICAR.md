# Publicar y administrar

## 1. Repositorio privado de conocimiento

Crear `desarrollo-teba/teba-nabek-conocimiento`, privado, con rama `main`. La raíz debe incluir:

```text
skills/
  nombre-skill/
    SKILL.md
    references/
    scripts/
data/
docs/
sql_metadatos/
scripts/
historial/validacion_sqlserver/
antigravity/
```

El paquete se descarga completo. No debe contener secretos ni enlaces simbólicos o enlaces duros: el instalador rechaza enlaces dentro del tarball para impedir escrituras fuera del destino. Solo se enlazan carpetas de primer nivel de `skills` con `SKILL.md` directo; los nombres que comienzan con `_` se excluyen. Debe existir al menos una skill instalable.

Las skills deben resolver archivos mediante `TEBA_KB_ROOT`, nunca mediante rutas del equipo del autor. Mantener frontmatter y contenido válidos para cada asistente. Una actualización puede borrar skills retiradas del repositorio; el instalador solo elimina enlaces que conserva en su registro y cuyo destino sigue coincidiendo.

## 2. Crear una clave fine-grained de GitHub

En una cuenta autorizada de la organización:

1. GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token.
2. Dar un nombre identificable y definir una **expiración corta acorde con la política de TI**. Registrar responsable, destinatario y fecha; no guardar el valor en este repositorio.
3. **Resource owner: `desarrollo-teba`**. Si no aparece, la cuenta no tiene acceso o la organización debe permitir estos tokens.
4. Repository access: **Only select repositories** → únicamente **`teba-nabek-conocimiento`**.
5. Repository permissions: **Contents: Read-only**. **Metadata: Read-only** (GitHub normalmente lo agrega automáticamente). No conceder escritura, Actions, administración ni acceso a otros repositorios.
6. Generar y, si la organización lo exige, obtener la aprobación del administrador antes de entregarlo. Una autorización pendiente o una política de organización puede responder 403/404.
7. Entregar la clave por el canal autorizado. El usuario solo debe pegarla en el indicador oculto del instalador, nunca en argumentos del comando. Preferir claves distintas por destinatario para poder revocarlas por separado. WhatsApp/correo son canales de entrega, no almacenes permanentes de secretos.

Rotación: crear una nueva clave, pedir al usuario `teba-kb actualizar --clave-nueva` y revocar la anterior. Ante pérdida de un equipo o exposición, revocar inmediatamente. La desinstalación local **no revoca** el token en GitHub.

## 3. Publicar el instalador público

El instalador está publicado en el repositorio público `desarrollo-teba/teba-nabek-instalador`, rama `main`. No publicar datos privados en él ni ejecutar `npm publish`: `private: true` lo impide.

Antes de cada publicación, ejecutar en un perfil ficticio (ver [PRUEBAS.md](PRUEBAS.md)):

```powershell
npm test
npm pack --dry-run
```

Revisar el diff, confirmar que no incluye conocimiento privado ni claves, crear commits en español y publicar en `main` con una cuenta autorizada. No cambiar el repositorio privado durante esta comprobación.

### Comando recomendado para usuarios

```powershell
irm https://raw.githubusercontent.com/desarrollo-teba/teba-nabek-instalador/main/instalar.ps1 | iex
```

`instalar.ps1` comprueba Node.js 18+, descarga el tarball **público**, extrae con el `tar.exe` de Windows y ejecuta `node cli.js`. Usa una carpeta temporal aleatoria que elimina incluso si falla, no usa npm ni Git ni cambia ExecutionPolicy. El usuario debe confiar en el repositorio público; no se deben eludir políticas empresariales que bloqueen la ejecución. No pasar la clave por argumentos: el CLI la pide de forma oculta. Para automatización se admite `TEBA_KB_TOKEN`, mantenido solo en memoria.

### Alternativa npx y compatibilidad

```powershell
npx.cmd -y --allow-remote=all https://github.com/desarrollo-teba/teba-nabek-instalador/archive/refs/heads/main.tar.gz
```

Se usa `npx.cmd` explícitamente: en la comprobación real de este equipo, `npx` desde PowerShell intentó ejecutar `npx.ps1` y falló por ExecutionPolicy. El lanzador `.cmd` no requiere modificar esa política.

Se comprobó la descarga pública y ejecución de `estado` con **npm 10.9.0, 10.9.11, 11.0.0, 11.21.3 y 12.0.1**, usando Node 24 en Windows 11. npm 10.9.0 y 11.0.0 aceptan `--allow-remote=all` aunque no aplican esa política; no abortan por la bandera desconocida. npm 12 requiere esa autorización para la URL (`EALLOWREMOTE` si se omite).

También se comprobó `npx.cmd -y --allow-git=all github:desarrollo-teba/teba-nabek-instalador estado`: supera `EALLOWGIT`, pero puede necesitar Git. En este equipo el ejecutable Git detectado por npm devolvió `spawn EPERM`; con `--git="C:/Program Files/Git/cmd/git.exe"` funcionó en npm 10.9.0, 11.0.0 y 12.0.1. Por depender de Git y su detección, **no es la vía recomendada** para usuarios.

Después del push, verificar ambos comandos de instalación contra GitHub con USERPROFILE, LOCALAPPDATA, HOME, TEMP, TMP y caché npm bajo `C:/Users/Teba/AppData/Local/hermes/cache/scratch/teba-inst-*`, y `TEBA_KB_DRY_SYSTEM=1`. Inyectar el token desde `gh auth token` únicamente en el entorno, sin imprimirlo ni guardarlo. Comprobar las 15 skills, `actual`, `estado`, segunda ejecución sin cambios y `desinstalar --si`; buscar al final el valor literal con `grep -rlF` en la carpeta scratch. Así no se alteran PATH, variables, tareas ni asistentes reales.

Para fijar una entrega revisada se puede reemplazar `main` por un SHA o etiqueta en **ambas** URL del arranque (script y tarball). Los comandos de rama ejecutan código que puede cambiar al publicar una nueva versión.

## 4. Decisiones y límites operativos

- Reemplazo de `actual`: se crea una junction provisional y se usa `SetFileInformationByHandle(FileRenameInfoEx)` con `REPLACE_IF_EXISTS | POSIX_SEMANTICS`. Es **una operación de Windows**, sin la ventana sin destino que producirían dos renombrados. El búfer UTF-16 incluye un NUL adicional, excluido de FileNameLength: omitirlo provocaba lectura fuera del búfer, nombres corruptos como `actualdll` y fallos intermitentes, tanto directo como con npx. La regresión real repite 24 renombrados con espacios. Ante un fallo se limpia `actual.nuevo`; si no existe `actual`, se permite crearla directamente. Si ya existe, se conserva y se informa del fallo, nunca se elimina para intentar un reemplazo no atómico. PowerShell compila el adaptador C# con `Add-Type`, sin paquetes adicionales.
- La atomicidad cubre el puntero de conocimiento, **no una transacción entre NTFS, los enlaces, el registro y el Programador de tareas**. Un fallo de permisos posterior se informa; reejecutar la instalación repara pasos pendientes. El bloqueo evita instalaciones simultáneas y recupera bloqueos de procesos terminados.
- El conocimiento se identifica por el SHA consultado de `main`, y se descarga `/tarball/main` como contrato. Se vuelve a consultar el SHA antes de activar el paquete: si la rama cambió durante la descarga, se conserva la versión anterior y se solicita reintentar. Esto cubre el movimiento normal de la rama (probado); una rama que avanzase y retrocediese exactamente al SHA original entre ambas consultas no es detectable. Para una garantía criptográfica de correspondencia, migrar de forma coordinada a descarga por SHA. El instalador no firma ni ejecuta scripts del paquete descargado.
- Hermes/agentes recibe la jerarquía solicitada `.agents/skills/teba-nabek/<skill>`. Claude Code y Codex reciben cada skill directamente en su carpeta `skills`. No se han ejecutado los tres asistentes para comprobar su descubrimiento: si una versión de un asistente no recorre el nivel `teba-nabek`, adaptar ese destino en una revisión separada. No se modifica configuración real de esos asistentes durante las pruebas.
- La tarea usa inicio de sesión interactivo de usuario y Windows Script Host oculto, sin credenciales almacenadas ni elevación. Las políticas corporativas pueden impedir registrar tareas o usar WScript; se debe comprobar en un equipo de laboratorio antes de repartir el comando. Las pruebas automatizadas simulan **solo** las variables, PATH y tarea; no prueban el alta real de la tarea ni sus horarios disparándose.
- Si se mueve o desinstala Node.js, repetir la instalación tras reparar Node: el shim y la tarea conservan la ruta absoluta del ejecutable usado al instalar.
- Las actualizaciones automáticas renuevan el conocimiento, no el instalador. Actualizar el instalador con `npx` cuando se publique una corrección.
- Una persona que ya descargó datos puede conservar copias después de revocar su clave. La revocación impide futuras descargas; no es borrado remoto.
- El registro tiene un archivo actual y una copia rotada al superar aproximadamente 512 KiB. No contiene respuestas del servidor, mensajes de subprocesos ni claves.

## 5. Diagnóstico sin secretos

Usar `teba-kb estado` y revisar `actualizaciones.log`. Para diagnóstico optativo en PowerShell: `$env:TEBA_KB_DEBUG='1'; teba-kb actualizar`; después `Remove-Item Env:TEBA_KB_DEBUG`. Imprime la pila y las causas nativas por stderr, redactando la clave, pero no guarda esos detalles en archivos. Revisar siempre los diagnósticos antes de compartirlos: pueden incluir rutas locales. El mensaje de clave inválida agrupa 401/403/404 porque GitHub oculta repositorios privados sin permiso. Para CI se admite `TEBA_KB_TOKEN`; usar secretos del sistema de CI, nunca archivos versionados. Se elimina del entorno heredado de los subprocesos. La entrada interactiva es preferible en equipos de usuarios.

`TEBA_KB_API` solo se admite con `--simular-sistema` o `TEBA_KB_DRY_SYSTEM=1`, y host `127.0.0.1`. `TEBA_KB_REPO=x/y` permite fixtures locales; no se necesita en instalaciones normales. No ejecutar instalaciones de producción con el sistema simulado: no configura el entorno real ni programa tareas.
