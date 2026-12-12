# DEETSIADI

[Acceder a la intranet](https://miguelcoxcaballero.github.io/DEETSIADI/)

El área general está abierta a toda la delegación. Cada área tiene su propio tablón, tareas, calendario y plantillas. La contraseña compartida da acceso a todas las áreas. El estado de una tarea es común para el equipo.

El botón **+** abre las opciones de tarea, aviso, evento y plantilla. En móvil, la barra inferior permite cambiar de sección y **Mis áreas** vuelve al inicio. Si hay más de ocho áreas se puede desplazar la lista.

## Personalización

En el menú lateral, pulsa **Identificarse** y utiliza un token de GitHub limitado a este repositorio con permiso de lectura y escritura en Contents. La aplicación comprueba el rol de administrador con GitHub al entrar y al publicar. El token de administración se conserva en memoria durante diez minutos como máximo. Pulsa **Cerrar sesión de admin** cuando termines.

En **Ajustes** puedes cambiar el nombre, el logo y el color de la intranet tras el acceso. También puedes añadir áreas, cambiar sus nombres, colores y mascotas, reordenarlas u ocultarlas del inicio. Para recuperar un área, selecciónala y desmarca la opción de ocultar. La general siempre está disponible. Las imágenes se procesan en el navegador. La configuración cifrada admite hasta 990 000 caracteres en total.

**Publicar ajustes** actualiza `ajustes.cifrado` sin modificar el tablón. Las publicaciones se vinculan al identificador de cada área y conservan su historial aunque cambie el nombre. Ocultar un área no restringe el acceso a su contenido.

GitHub Pages sirve archivos estáticos. La restricción de Ajustes se aplica en la interfaz. Quien tenga escritura directa en el repositorio puede modificar sus archivos fuera de la aplicación. Limita la escritura a personas de confianza.

## Recuperar el trabajo de otros cursos

El curso empieza en septiembre y termina en agosto. Las tareas y los eventos se agrupan por fecha de entrega o celebración. Los avisos se ordenan por fecha de creación. Las plantillas están disponibles todos los cursos.

En **Archivo**, selecciona el curso y el mes o pulsa **Este mes del curso pasado**. Usa **Reutilizar** para elegir el área, ajustar la nueva fecha y crear una copia pendiente. **Guardar plantilla** conserva las instrucciones, el material y el responsable para futuras tareas.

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
