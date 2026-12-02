# Verificación del instalador de doble clic v1.2.0

## Ejecución comprobada

- Windows del equipo de desarrollo, PowerShell 5.1, DPAPI del usuario y `C:\Windows\System32\tar.exe` reales. No requiere ejecutar Node para instalar.
- Perfil de aceptación: `C:/Users/Teba/AppData/Local/hermes/cache/scratch/teba-cmd-ddyza5yy`. USERPROFILE, LOCALAPPDATA, HOME, TEMP y TMP aislados; variables y tarea simuladas, sin modificar las del usuario real.
- `TEBA_KB_TOKEN="$(gh auth token)" python tests/cmd-real.py`: finalizó con código **0** contra el repositorio privado real, sin modificarlo.
- Generación del único `.cmd` autocontenido; una clave inválida fue rechazada sin sobrescribir la entrega válida.
- **15 skills distintas**, **45 junctions**: 15 en agentes/Hermes, 15 en Claude Code y 15 en Codex; se comprobó `SKILL.md` a través de cada enlace.
- Segunda ejecución: **«El conocimiento ya esta actualizado.»**.
- Ejecución silenciosa del motor instalado con la clave DPAPI guardada, sin token de entorno ni clave incrustada en ese motor.
- Reparación de horarios simulados obsoletos a inicio de sesión, **08:30 y 13:30**, manteniendo acción propia. Conservación de solo dos versiones (activa y una anterior).
- Sustitución de una junction de prueba por carpeta real ajena: el instalador la omitió y la desinstalación conservó su contenido.
- Desinstalación desde el `.cmd` instalado: código **0**, carpeta de instalación y junctions propias eliminadas.
- Búsqueda literal de la credencial mediante `grep -rlF`, patrón por stdin, antes y después de desinstalar: **sin coincidencias**. Todos los `.cmd` de la prueba se eliminaron en `finally`.

## Regresiones

- `python tests/cmd-seguridad.py`: código **0**; **12 tarballs inseguros rechazados** (traversal, absoluto, ADS, dispositivo, nombre ambiguo, carácter de control DEL, profundidad, symlink, hardlink, duplicado, tamaño y checksum). Prueba además la activación real de dos junctions, conservación de la anterior ante fallo, tarea ajena, inventario manipulado y borrado sin recorrer junctions.
- `npm test`: **33 pruebas aprobadas, 0 fallos** del instalador Node anterior. El paquete Node permanece en v1.1.0 para no alterar el payload/hash ya distribuido; v1.2.0 identifica el nuevo flujo PowerShell.
- `git diff --check`: sin errores. `.cmd`, `.dpapi` y `.env` de prueba quedan excluidos por `.gitignore`.

## Alcance pendiente

La tarea y las variables del sistema se **simularon deliberadamente**. No se afirma que se hayan registrado/disparado tareas reales ni que se haya probado Windows 10 o cada política empresarial. Validar primero en una cuenta o VM Windows 10/11 aislada, sin privilegios de administrador, antes de distribuir masivamente. El motor no tiene un rollback transaccional conjunto de todos los subsistemas: una descarga/activación fallida conserva la junction anterior; un fallo posterior de configuración requiere volver a ejecutar para reparar.

La credencial de `gh` utilizada en las pruebas no es una clave de distribución: puede tener permisos mayores. El administrador debe crear el token fine-grained de solo lectura descrito en [PUBLICAR.md](PUBLICAR.md#instalador-de-doble-clic-v120). No se ha publicado ni preparado un paquete npm en esta entrega.
