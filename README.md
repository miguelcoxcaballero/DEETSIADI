# DEETSIADI

[Acceder a la intranet](https://miguelcoxcaballero.github.io/DEETSIADI/)

La clase general está abierta a toda la delegación. Cada área tiene su propio tablón, tareas, calendario y plantillas. La contraseña compartida da acceso a todas las clases. El estado de una tarea es común para el equipo.

## Recuperar el trabajo de otros cursos

El curso empieza en septiembre y termina en agosto. Las tareas y los eventos se agrupan por fecha de entrega o celebración. Los avisos se ordenan por fecha de creación. Las plantillas están disponibles todos los cursos.

En **Archivo**, selecciona el curso y el mes o pulsa **Este mes del curso pasado**. Usa **Reutilizar** para elegir la clase, ajustar la nueva fecha y crear una copia pendiente. **Guardar plantilla** conserva las instrucciones, el material y el responsable para futuras tareas.

## Publicar cambios

Los cambios se guardan como borrador cifrado en el navegador. Pulsa **Compartir** para publicar el conjunto de cambios, incluidas las tareas y plantillas que deban conservarse para años posteriores. Hay dos opciones para los editores con escritura en el repositorio.

- **Publicar directamente en GitHub** utiliza un token de acceso específico para este repositorio con permiso de escritura en Contents. Se usa una vez y se descarta al terminar. La aplicación comprueba la versión publicada antes de escribir.
- **Publicar manualmente** copia el texto cifrado, abre GitHub y reemplaza el contenido completo de `tablon.cifrado`. Confirma en `main` y pulsa **Actualizar** en la intranet.

Al abrir la web o actualizar se recuperan las publicaciones compartidas. Si otra persona ha editado la misma tarea, revisa los cambios antes de descartar el borrador. El historial de Git conserva las versiones publicadas.

## Mantenimiento

La pantalla de acceso y las herramientas son públicas. La aplicación y la copia de las fuentes usan AES-256-GCM y PBKDF2-SHA256 con 600 000 iteraciones. El tablón y los borradores usan AES-256-GCM con una llave aleatoria incluida en la aplicación cifrada.

Ejecuta estos comandos desde la raíz del repositorio con Node.js y la contraseña de acceso.

1. Ejecuta `node herramientas/descifrar.mjs` en una copia limpia para recuperar `fuente/`.
2. Edita los archivos de la aplicación. Conserva `fuente/llave` para poder leer el tablón.
3. Ejecuta `node herramientas/cifrar.mjs` y sube `index.html` y `fuente.cifrado`. La carpeta `fuente/` queda excluida de Git.
