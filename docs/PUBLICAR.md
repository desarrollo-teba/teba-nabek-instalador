# Publicar y administrar

## Instalador de doble clic (v1.2.0)

### Pasos exactos del administrador

1. Descarga el código público revisado desde [v1.2.0](https://github.com/desarrollo-teba/teba-nabek-instalador/archive/refs/tags/v1.2.0.zip), extrae el ZIP y abre PowerShell en esa carpeta. No requiere Node, npm, Git ni elevación.
2. Crea la clave en [GitHub: nuevo token fine-grained](https://github.com/settings/personal-access-tokens/new). **Resource owner: `desarrollo-teba`**, acceso **Only select repositories → `teba-nabek-conocimiento`**, permiso **Contents: Read-only** (Metadata de lectura automático), **expiración: 1 año** o la máxima menor permitida por la política de la organización. No autorices escritura ni otros repositorios. Si la organización requiere aprobación, espera a que se apruebe.
3. Desde esa carpeta ejecuta:

   ```powershell
   powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\crear-instalador.ps1
   ```

4. Pega la clave en el indicador oculto `Read-Host -AsSecureString`. Se valida un HTTP **200** contra `https://api.github.com/repos/desarrollo-teba/teba-nabek-conocimiento`. No se imprime. Si falla, no se genera otro archivo; una copia previa no se modifica.
5. El resultado es **`%USERPROFILE%\Desktop\Instalar TEBA-NABEK.cmd`**. Para elegir otra carpeta: `-CarpetaSalida 'D:\Entrega privada'`. No generarlo dentro del repositorio público.
6. Entrega **solo ese `.cmd`** por WhatsApp/correo o un canal privado autorizado. El compañero lo guarda y hace doble clic. No le entregues las plantillas ni le pidas claves/comandos. Si el servicio bloquea ejecutables, usa un canal corporativo aprobado: no desactives controles.
7. Conserva responsable, fecha de expiración y destinatarios, pero no el valor de la clave en este repositorio. Prueba primero con una cuenta Windows aislada antes de distribuir masivamente.

**Renovar:** crea otro token con los mismos permisos, ejecuta de nuevo el generador y distribuye el nuevo `.cmd`; al ejecutarlo reemplaza `clave.dpapi` y repara la tarea. Cuando todos lo hayan recibido, revoca el anterior en [tokens fine-grained](https://github.com/settings/personal-access-tokens). **Filtración:** revoca inmediatamente el token comprometido y genera/distribuye otro; no esperes a completar la renovación. Desinstalar no revoca la clave en GitHub.

### Seguridad y alcance

- **Base64 + XOR simple es ofuscación reversible, NO protección real.** El riesgo aceptado es que quien reciba o robe el `.cmd` puede recuperar la clave y leer el repositorio privado seleccionado hasta su revocación/expiración. El contenido privado descargado tampoco se cifra. La clave no puede limitarse técnicamente solo a este instalador. Distribuye el archivo como un secreto; no lo adjuntes a issues, releases, PR ni npm.
- El motor instalado en `app\actualizar.ps1` no incluye la clave ofuscada; solo el archivo de entrega la contiene. Guarda el secreto con DPAPI del usuario (`ConvertFrom-SecureString` e importación explícita de `Microsoft.PowerShell.Security`), no con una contraseña compartida. Un proceso del mismo usuario puede descifrarlo.
- Consulta `commits/main` y descarga `tarball/<SHA exacto>` con TLS 1.2 y Bearer solo al origen API. Las redirecciones HTTPS no reciben autorización de otro origen. Valida antes de extraer: 256 MiB de descarga, 300 MiB descomprimidos, 256 MiB de contenido, 64 MiB por archivo, 20.000 entradas, 32 niveles y 240 caracteres por ruta; checksums, truncamiento, raíz única, duplicados insensibles a mayúsculas y PAX global `comment=<SHA>`. Rechaza enlaces duros/simbólicos, extensiones, ADS, dispositivos Windows y traversal. Además lista con `tar.exe -tvzf`, extrae y verifica enlaces/tamaño reales. No ejecuta código del conocimiento.
- El cambio de junction utiliza la lógica nativa revisada de `lib/sistema.js`: no se quita `actual` antes de reemplazarla; si la activación falla, la anterior permanece. Conserva dos versiones tras completar. Un mutex de Windows evita ejecuciones concurrentes de este motor. **No usa el diario transaccional del instalador Node**: un fallo posterior de enlaces/tarea se repara al volver a ejecutar el `.cmd`, no garantiza rollback conjunto de NTFS/registro/tarea. No mezclar ambos motores en un mismo perfil.
- Registro de enlaces restringido a las tres ubicaciones admitidas y al destino `actual/skills/<nombre>`, sin seguir ancestros junction. Respeta carpetas/enlaces ajenos. `.claude/skills` y `.codex/skills` solo se usan si ya existen. La base requiere marcador propio y no puede ser junction. La desinstalación desenlaza sin recorrer junctions y elimina una tarea homónima **solo si coincide la única acción (ejecutable y argumentos)**. No elimina carpetas de skills de otros productos.
- La tarea ejecuta PowerShell con `-WindowStyle Hidden ... -Silencioso`, usuario interactivo sin elevación, inicio de sesión y 08:30/13:30. Registro rotativo de 512 KiB sin excepciones HTTP ni clave. No cambia PATH, ExecutionPolicy persistente ni políticas corporativas. La opción Bypass solo afecta a ese proceso y no elude GPO/AppLocker.
- Los compañeros deben confiar en el archivo recibido y en el canal de TI: no hay firma Authenticode. No autoactualiza el motor público; para una nueva versión TI revisa el código y distribuye otro `.cmd`.

### Pruebas de desarrollo

Desde Git Bash, con `gh` autenticado (esta credencial puede tener permisos mayores y se usa **solo en pruebas**, nunca se distribuye):

```bash
python tests/cmd-seguridad.py
TEBA_KB_TOKEN="$(gh auth token)" python tests/cmd-real.py
npm test # regresiones del instalador anterior; solo desarrollo
```

`-ClaveDesdeEntorno` es un parámetro **solo para pruebas** del generador. El motor acepta `-SimularSistema`; las pruebas además heredan `TEBA_KB_DRY_SYSTEM=1`. USERPROFILE/LOCALAPPDATA/HOME/TEMP/TMP son falsos bajo `C:/Users/Teba/AppData/Local/hermes/cache/scratch/teba-cmd-*`. Se usan DPAPI, tar.exe, junctions y GitHub reales; variables/tarea se escriben solo en `sistema-simulado.json`. No tocar el perfil real. Los `.cmd` generados se borran en `finally`; una búsqueda literal con `grep -rlF` por stdin comprueba ausencia de clave en claro. Falta comprobar registro/disparo real de tareas y políticas en una cuenta/VM Windows 10/11 aislada: no se afirma que la simulación lo pruebe.

### Publicar el código (sin claves)

Ejecuta las pruebas, revisa `git diff` y verifica que no hay `.cmd`, DPAPI, `.env` ni claves en los archivos preparados. Confirma los cambios, crea la etiqueta anotada `v1.2.0` y publícala junto con `main`. **No uses `scripts/emitir-version.ps1` para esta entrega**: ese emisor corresponde al payload Node con hash de v1.1.0. No subas el `.cmd` generado como asset. El generador/plantilla son autocontenidos y la entrega privada se genera localmente después. No se publica nada en npm.

---

Las secciones históricas siguientes describen exclusivamente el instalador **Node v1.1.0**.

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
