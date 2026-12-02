# Pruebas y verificación local

## Ejecutar

En Windows 11, desde la raíz del instalador:

```powershell
npm test
npm pack --dry-run
```

No se instala ninguna dependencia. Se utiliza `node:test`, HTTP de Node y el `tar.exe` nativo de `%SystemRoot%\System32` (bsdtar). Se evita el `tar.exe` de Git Bash, que puede ser GNU tar.

## Aislamiento

Las pruebas crean directorios `teba-inst-*` dentro de `C:/Users/Teba/AppData/Local/hermes/cache/scratch/`. Los subprocesos del instalador reciben HOME, USERPROFILE y LOCALAPPDATA ficticios. TEMP y TMP se dirigen al fixture para que la compilación del adaptador de Windows no use carpetas ajenas. Todos los fixtures se eliminan al terminar.

Un servidor **127.0.0.1** imita la API de GitHub y entrega tarballs generados localmente, incluyendo una redirección HTTP local. No se hacen solicitudes a GitHub ni se usan claves reales. El token de prueba es deliberadamente falso. Un error 401 incluso devuelve ese token en el cuerpo, para comprobar que no se filtran respuestas del servidor.

Solo las operaciones de variables de usuario, PATH y tareas programadas se simulan mediante `TEBA_KB_DRY_SYSTEM=1`. Se registran en `sistema-simulado.json`. No se llama a `setx`, no se cambia el registro de usuario real, no se registra una tarea real y no se leen ni modifican `.agents`, `.claude` o `.codex` reales.

**Sí se ejecutan de verdad**: cifrado/descifrado DPAPI con PowerShell y entrada estándar; HTTP y redirecciones locales; creación de tar.gz con bsdtar; extracción; junctions de NTFS; sustitución atómica con `SetFileInformationByHandle`; shim `.cmd`; copia local del instalador y limpieza de archivos.

## Cobertura

- Instalación desde una copia del paquete en una carpeta con espacios, simulando la caché de npx, y comprobación de la app copiada.
- Arranque PowerShell con descarga pública sustituida por un paquete local, ejecución real de tar/Node y limpieza temporal.
- Reparación del estado guardado sin junction `actual` tras una instalación incompleta.
- Diagnóstico optativo con pila y causas, con redacción de claves.
- Instalación limpia y enlaces en tres destinos ficticios; estado y entorno simulado.
- Lectura de clave DPAPI sin variable de token y sin volver a descargar si no hay cambios.
- Cambio de SHA, enlace nuevo, retiro de enlace antiguo y respeto a una carpeta real ajena.
- Rechazo de un paquete dañado sin activar otra versión.
- Retención de dos versiones y exclusión de nombres `_`.
- Ejecución del `.cmd` instalado sin npx.
- Detección de que `main` se movió durante la descarga.
- Bloqueo de una actualización concurrente.
- Error 401 con mensaje para pedir nueva clave a TI y sin cambiar el SHA instalado.
- Estado de versiones, destinos y tarea simulada.
- Fallo de conexión conservando la versión instalada.
- Búsqueda de la clave en todos los archivos del fixture (salvo `.dpapi`) y en todas las salidas capturadas.
- Desinstalación sin eliminar carpetas ajenas.
- Operación atómica real: sustitución y fallo con origen inexistente conservando la junction activa.
- Capa de sistema simulada: alta idempotente, baja de variable/PATH/tarea y conservación de valores ajenos.
- Análisis sintáctico del adaptador real con el analizador de PowerShell 5, sin ejecutar cambios de registro ni tareas.

## Flujo reutilizable para cambios

1. Añadir una prueba del comportamiento antes de cambiar el instalador; observar su fallo.
2. Implementar y ejecutar la prueba, después la suite completa.
3. Usar exclusivamente el servidor local y perfiles ficticios; nunca probar tareas/registro sobre la sesión del desarrollador.
4. Si una sustitución de junction falla, reproducir con un fixture y comprobar siempre que `actual` sigue resolviendo el archivo anterior y no queda `actual.nuevo`. Para la pila y stderr nativo se admite `TEBA_KB_DEBUG=1`, redactando la clave; no se guardan en el registro de mantenimiento.
5. Para el shim, invocar `cmd.exe /d /s /c` con `windowsVerbatimArguments: true` y doble comilla externa. Node de otro modo escapa las comillas como si el ejecutable utilizara las reglas de una aplicación Win32 normal.
6. Verificar `npm pack --dry-run`, revisar el diff y commitear sin publicar.

## Verificación contra GitHub después de publicar

Además de la suite local, se ejecutaron literalmente los dos comandos del README (PowerShell y npx.cmd), contra GitHub público y el conocimiento privado real, con perfiles nuevos bajo scratch y rutas con espacios. En cada vía se comprobaron 15 junctions de skills con SKILL.md legible, `actual`, estado, segunda ejecución sin token de entorno usando DPAPI, mensaje «ya está actualizado», limpieza del temporal y desinstalación completa. Las operaciones de sistema siguieron simuladas; no se modificó el repositorio privado ni el perfil real.

Se buscó el token literal con `grep -rlF` antes de cada desinstalación y después en todas las carpetas `teba-inst-*`: sin coincidencias. Los registros reales están en [RESULTADO-GITHUB-REAL.txt](RESULTADO-GITHUB-REAL.txt).

La salida real de la última ejecución se conserva en [RESULTADO-PRUEBAS.txt](RESULTADO-PRUEBAS.txt). Las limitaciones de validación real de tareas y descubrimiento de skills están en [PUBLICAR.md](PUBLICAR.md).
