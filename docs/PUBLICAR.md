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

## 3. Publicar una versión fijada

El repositorio público es `desarrollo-teba/teba-nabek-instalador`. No publicar datos privados ni ejecutar `npm publish` (`private: true`). No modificar el repositorio de conocimiento durante estas pruebas.

### Flujo automatizado

1. Revisar el diff y los hallazgos de seguridad. Confirmar cambios en español en `main`; dejar el árbol limpio.
2. Ejecutar `npm test` (las pruebas crean únicamente perfiles falsos bajo la caché scratch de Hermes y usan `TEBA_KB_DRY_SYSTEM=1`). Autenticar `gh`, sin `TEBA_KB_TOKEN` en el entorno del emisor.
3. Ejecutar en PowerShell desde este repositorio:

```powershell
.\scripts\emitir-version.ps1 -Version 1.1.0
```

Para la siguiente entrega usar, por ejemplo, `-Version 1.1.1`. El script incrementa `package.json` y `VERSION` si hace falta, ejecuta la suite, produce `instalador.tar.gz` con `git archive HEAD cli.js package.json lib`, calcula SHA-256, fija versión y hash en `instalar.ps1`, actualiza el comando de README, confirma los anclajes y crea/pushea la etiqueta anotada `vX.Y.Z`. Crea un release en borrador con ese payload y lo publica después de cargarlo. Verifica el release mediante lectura de GitHub. El payload **excluye el bootstrap y README**: incluir el hash dentro del tarball del que se calcula causaría una autorreferencia imposible. El commit etiquetado contiene el código del payload sin cambios y el bootstrap con su hash.

`-PrepararSolo` permite comprobar la preparación sin crear etiqueta/release, pero deja los anclajes modificados para revisión. Antes de emitir de verdad, confirmar o descartar esos cambios explícitamente. Los artefactos se guardan bajo `.../hermes/cache/scratch/teba-inst-emision-*`, nunca dentro del repositorio. Un fallo de push/publicación no autoriza mover etiquetas: recuperar usando **el mismo payload y hash** o emitir un número nuevo. Nunca usar `--clobber`, borrar/recrear tags ni sustituir un asset ya distribuido.

### Canal de confianza y protección

El comando recomendado es una sola línea, **fijada a una etiqueta**, no a `main`:

```powershell
irm https://raw.githubusercontent.com/desarrollo-teba/teba-nabek-instalador/v1.1.0/instalar.ps1 | iex
```

El bootstrap comprueba Node.js 18+, descarga el asset público de esa versión, verifica su SHA-256 fijado **antes de extraer o ejecutar**, y limpia su temporal en `finally`. No requiere Git/npm ni cambia ExecutionPolicy. No se ofrece una alternativa npx que eluda la verificación.

El hash protege la integridad del payload respecto del bootstrap confiado; **no es una firma independiente** ni protege de la sustitución simultánea de etiqueta y bootstrap por un administrador comprometido. TI debe distribuir el comando por un canal autenticado y conservar el commit/hash revisados. Configurar rulesets de GitHub que impidan actualizar/borrar `v*`, proteger `main` con revisión obligatoria y activar releases inmutables donde esté disponible. No se afirma que esas políticas estén activas sin consultarlas. Para autenticidad adicional, firmar tags con la clave institucional y verificarla por un canal independiente; el emisor actual genera tags anotados, no firmas criptográficas.

Tras publicar, leer de nuevo el tag/release, descargar el payload y comprobar su hash contra el script etiquetado. Ejecutar **literalmente el comando de README** en un perfil falso nuevo, inyectando `TEBA_KB_TOKEN="$(gh auth token)"` solo en memoria/entorno. Verificar 15 o más skills enlazadas por destino, segunda ejecución «ya está actualizado», `desinstalar --si`, y ausencia del token con `grep -rlF` antes y después. No guardar el token en scripts, argumentos de procesos ni registros. Ver [PRUEBAS.md](PRUEBAS.md).

## 4. Garantías y límites

- **Conocimiento:** se consulta `commits/main` y se descarga `tarball/<SHA de 40 hex>`, no `tarball/main`. El conocimiento no ejecuta scripts al instalarse. Su aprobación sigue dependiendo de revisión/protección de la rama privada; no se modifica aquí esa política.
- **Tarball:** límite de transferencia de 256 MiB, descompresión acotada a 300 MiB de tar, contenido acumulado de 256 MiB, archivo individual de 64 MiB, 20.000 entradas, 32 niveles y rutas de hasta 240 caracteres. Se verifican checksum de cabeceras, tamaños y truncamiento antes de extraer. Solo archivos/directorios y el PAX global `comment=<SHA>` de GitHub; se rechazan PAX locales y demás extensiones, enlaces, rutas absolutas, `..`, ADS, barras inversas, nombres de dispositivos y sufijos ambiguos. Paquetes legítimos con extensiones no admitidas requieren una nueva revisión, no desactivar controles. Se hace también `tar.exe -tvzf` antes de extraer y se verifican tamaños reales y enlaces después en un directorio aislado. Los límites en memoria impiden que una bomba comprimida agote disco antes de validarla.
- **Propiedad/borrado:** marcador `propiedad.json` (o estado SHA/version reconocido para migración 1.0.x); se rechazan junctions en raíz y ancestros de control. El borrado recursivo usa `lstat` y desenlaza junctions sin recorrerlas. Inventarios de enlaces solo pueden referirse a skills directas de los tres destinos autorizados y al `actual/skills/<nombre>` de esta instalación. Una tarea homónima solo se reemplaza o elimina si su única acción coincide en ejecutable y argumentos con los que registra el instalador; las tareas ajenas se conservan.
- **Transacción recuperable:** antes de activar se guarda `transaccion.json` por renombrado, con configuración anterior, archivos de app/shim, enlaces y estado cifrado DPAPI. Se revierte explícitamente `actual`, estado, enlaces, app y configuración de sistema ante excepciones. Una interrupción deja el diario: la siguiente operación mutante lo recupera antes de empezar. La junction cambia con `SetFileInformationByHandle(FileRenameInfoEx)` sin quitar primero el puntero anterior. La transacción no hace simultáneamente visibles NTFS/registro/tareas ni garantiza recuperación de corrupción física de disco: ofrece rollback/recuperación por diario. Si falla la recuperación, se conserva el diario y se pide intervención; no se afirma falsamente que toda la instalación anterior se haya restaurado.
- **Concurrencia:** mutex nombrado de Windows por ruta normalizada. Un guardián PowerShell lo mantiene mientras Node tiene abierto el canal de entrada. Al terminar o morir Node, el canal se cierra y el SO libera el recurso; no hay archivo vacío, PID reciclable ni borrado competitivo de locks. Se mantiene hasta después del borrado completo al desinstalar. Un mutex abandonado se recupera con la semántica de Windows.
- **Amenaza local:** no se considera confiable un inventario de rutas externas. Los controles de ancestros reducen riesgos de junctions, pero no son una frontera frente a otro proceso malicioso del mismo usuario que reemplace directorios entre syscalls o edite el código/configuración. Ese usuario también puede descifrar DPAPI. Usar ACL de usuario y no instalar como administrador.
- Las pruebas simulan exclusivamente PATH/variables/tareas, no los cambios de registro ni el Programador real. El adaptador de PowerShell se valida sintácticamente; comprobar políticas empresariales y disparo de horarios en una VM aislada antes de distribuir. No desactivar políticas bloqueantes.
- El registro rota al superar aproximadamente 512 KiB. No almacena respuestas del servidor ni secretos. El modo `TEBA_KB_DEBUG=1` imprime pilas redactadas solo por consola: revisar rutas locales antes de compartirlas.
- Las actualizaciones automáticas renuevan conocimiento, no Node ni instalador; TI debe distribuir un nuevo comando fijado tras revisar cada entrega.

## 5. Diagnóstico

Usar `teba-kb estado` y `actualizaciones.log`. `TEBA_KB_API` solo se admite con sistema simulado y host `127.0.0.1`, para fixtures. `TEBA_KB_REPO` permite fixtures del repositorio. No ejecutar pruebas con el perfil real. El token se retira del entorno antes de crear procesos y se cifra por stdin con DPAPI.
