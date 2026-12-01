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

Este trabajo deja únicamente un repositorio local. **No se ha creado ni publicado ningún repositorio remoto, paquete npm ni token.**

Antes de publicar:

```powershell
npm test
npm pack --dry-run
```

Revisar los archivos y confirmar que no incluyen conocimiento privado ni claves. Crear el repositorio **público** `desarrollo-teba/teba-nabek-instalador`. Publicar el código local usando una cuenta autorizada:

```powershell
git branch -M main
git remote add origin https://github.com/desarrollo-teba/teba-nabek-instalador.git
git push -u origin main
```

No ejecutar `npm publish`. `package.json` contiene `private: true` para impedirlo. El campo `bin` permite a `npx` ejecutar `cli.js` directamente desde GitHub; no hay dependencias, fase de compilación ni scripts de instalación. `npm pack --dry-run` comprueba qué se empaquetaría, pero la ejecución real desde GitHub debe verificarse después de publicar. Si el entorno de npm exige Git para una especificación `github:`, instalar Git for Windows en ese equipo o distribuir una alternativa aprobada; no se ha validado esa descarga real en estas pruebas sin red.

Después de publicar, probar en una cuenta de Windows de laboratorio:

```powershell
npx -y github:desarrollo-teba/teba-nabek-instalador
teba-kb estado
teba-kb actualizar
teba-kb desinstalar
```

No pegar claves en comandos, issues ni registros. Para una entrega reproducible se puede sustituir la rama implícita por `github:desarrollo-teba/teba-nabek-instalador#<etiqueta-o-commit>` tras crear una versión revisada.

## 4. Decisiones y límites operativos

- Reemplazo de `actual`: se crea una junction provisional y se usa `SetFileInformationByHandle(FileRenameInfoEx)` con `REPLACE_IF_EXISTS | POSIX_SEMANTICS`. Es **una operación de Windows**, sin la ventana sin destino que producirían dos renombrados. Se ha ejecutado realmente en Windows 11/NTFS. Si el sistema de archivos o una política no lo permite, se falla sin retirar la junction anterior; no se degrada a una sustitución no atómica. PowerShell compila un pequeño adaptador C# con `Add-Type`, sin paquetes adicionales.
- La atomicidad cubre el puntero de conocimiento, **no una transacción entre NTFS, los enlaces, el registro y el Programador de tareas**. Un fallo de permisos posterior se informa; reejecutar la instalación repara pasos pendientes. El bloqueo evita instalaciones simultáneas y recupera bloqueos de procesos terminados.
- El conocimiento se identifica por el SHA consultado de `main`, y se descarga `/tarball/main` como contrato. Se vuelve a consultar el SHA antes de activar el paquete: si la rama cambió durante la descarga, se conserva la versión anterior y se solicita reintentar. Esto cubre el movimiento normal de la rama (probado); una rama que avanzase y retrocediese exactamente al SHA original entre ambas consultas no es detectable. Para una garantía criptográfica de correspondencia, migrar de forma coordinada a descarga por SHA. El instalador no firma ni ejecuta scripts del paquete descargado.
- Hermes/agentes recibe la jerarquía solicitada `.agents/skills/teba-nabek/<skill>`. Claude Code y Codex reciben cada skill directamente en su carpeta `skills`. No se han ejecutado los tres asistentes para comprobar su descubrimiento: si una versión de un asistente no recorre el nivel `teba-nabek`, adaptar ese destino en una revisión separada. No se modifica configuración real de esos asistentes durante las pruebas.
- La tarea usa inicio de sesión interactivo de usuario y Windows Script Host oculto, sin credenciales almacenadas ni elevación. Las políticas corporativas pueden impedir registrar tareas o usar WScript; se debe comprobar en un equipo de laboratorio antes de repartir el comando. Las pruebas automatizadas simulan **solo** las variables, PATH y tarea; no prueban el alta real de la tarea ni sus horarios disparándose.
- Si se mueve o desinstala Node.js, repetir la instalación tras reparar Node: el shim y la tarea conservan la ruta absoluta del ejecutable usado al instalar.
- Las actualizaciones automáticas renuevan el conocimiento, no el instalador. Actualizar el instalador con `npx` cuando se publique una corrección.
- Una persona que ya descargó datos puede conservar copias después de revocar su clave. La revocación impide futuras descargas; no es borrado remoto.
- El registro tiene un archivo actual y una copia rotada al superar aproximadamente 512 KiB. No contiene respuestas del servidor, mensajes de subprocesos ni claves.

## 5. Diagnóstico sin secretos

Usar `teba-kb estado` y revisar `actualizaciones.log`. El mensaje de clave inválida agrupa 401/403/404 porque GitHub oculta repositorios privados sin permiso. Para CI se admite `TEBA_KB_TOKEN`; usar secretos del sistema de CI, nunca archivos versionados. Se elimina del entorno heredado de los subprocesos. La entrada interactiva es preferible en equipos de usuarios.

`TEBA_KB_API` solo se admite con `--simular-sistema` o `TEBA_KB_DRY_SYSTEM=1`, y host `127.0.0.1`. `TEBA_KB_REPO=x/y` permite fixtures locales; no se necesita en instalaciones normales. No ejecutar instalaciones de producción con el sistema simulado: no configura el entorno real ni programa tareas.
