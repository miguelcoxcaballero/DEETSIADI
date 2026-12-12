# DEETSIADI

[Acceder a la intranet](https://miguelcoxcaballero.github.io/DEETSIADI/)

El tablón reúne avisos, tareas y eventos. Las tareas y los eventos aparecen en el calendario. Cada tarea tiene un estado compartido por el equipo.

## Publicar cambios

1. Entra en la intranet y pulsa **Crear**. Los cambios se guardan cifrados en el navegador.
2. Pulsa **Compartir** y luego **Copiar cifrado**.
3. Pulsa **Abrir GitHub** con una cuenta que pueda escribir en este repositorio. Reemplaza el contenido completo de `tablon.cifrado` y confirma el cambio en `main`.
4. Vuelve a la intranet y pulsa **Actualizar**. Cuando el contenido publicado coincida con el borrador, la aplicación retirará la copia local.

El archivo contiene el tablón completo. Coordina las publicaciones con los demás editores. Si alguien publica durante la edición, revisa su versión antes de reemplazarla. El historial de Git conserva las versiones anteriores.

## Mantenimiento

La pantalla de acceso y las herramientas son públicas. La aplicación y la copia de las fuentes usan AES-256-GCM y PBKDF2-SHA256 con 600 000 iteraciones. El tablón y los borradores usan AES-256-GCM con una llave aleatoria incluida en la aplicación cifrada.

Ejecuta estos comandos desde la raíz del repositorio con Node.js y la contraseña de acceso.

1. Ejecuta `node herramientas/descifrar.mjs` en una copia limpia para recuperar `fuente/`.
2. Edita los archivos de la aplicación. Conserva `fuente/llave` para poder leer el tablón.
3. Ejecuta `node herramientas/cifrar.mjs` y sube `index.html` y `fuente.cifrado`. La carpeta `fuente/` queda excluida de Git.
