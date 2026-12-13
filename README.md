# DEETSIADI

[Entrar en la intranet](https://miguelcoxcaballero.github.io/DEETSIADI/)

Introduce la contraseña de la delegación y pulsa **Continuar con Google**. Elige una cuenta de Google cuyo correo principal verificado termine en `@upv.es`. También necesitas permiso para acceder a la carpeta de la delegación. Una cuenta que solo existe en Microsoft 365 no puede utilizar este acceso.

**Acceso del propietario** permite administrar la intranet con la cuenta propietaria de la carpeta principal. Se comprueba su titularidad en Drive al entrar y al renovar la sesión. Esta vía no está disponible para otros editores.

La aplicación utiliza el cliente de Google Cloud compartido con AEAE. Puede aparecer ese nombre en la ventana de consentimiento. Las carpetas y los tablones de las dos intranets son independientes. Si Google restringe el cliente a una organización o a usuarios de prueba, el administrador del proyecto debe habilitar las cuentas correspondientes o usar un cliente propio para DEETSIADI.

## Uso

- Dentro de cada área, **Archivos** permite navegar por sus carpetas, filtrar documentos y consultar vistas previas. En Drive se puede editar el original con los permisos de la cuenta. Las subidas desde la web crean archivos nuevos de hasta 25 MiB. Para archivos mayores, abre la carpeta en Drive.
- **+** permite crear tareas, avisos, eventos y plantillas. El calendario muestra las entregas. **Historial** filtra por curso y mes. El curso empieza en septiembre. Usa **Reutilizar** para preparar la tarea del año siguiente.
- **Actualizar** vuelve a consultar Drive. Las publicaciones se guardan en versiones cifradas del tablón. Si alguien ha cambiado la versión que abriste, actualiza y vuelve a aplicar el cambio. Conviene evitar guardar a la vez. Ante dos guardados simultáneos se muestra la versión más reciente y se conservan ambos archivos.
- **Bloquear** borra la sesión de la web. Tu sesión de Google en el navegador sigue abierta.

## Propiedad y permisos

La carpeta principal de Mi unidad es privada hasta que su propietario la comparta. En **Ajustes → Acceso del equipo en Drive** se encuentran los enlaces para gestionar el acceso. Comparte la carpeta principal como lector con cuentas concretas de `@upv.es`. El filtro de la web no modifica los permisos directos en Drive. Esto permite leer todas las áreas y sus archivos. Concede edición en **Publicaciones** a quienes deban modificar el tablón y en cada carpeta de área a quienes deban gestionar los documentos correspondientes. La edición en Drive otorga a esas cuentas los permisos propios de un editor de la carpeta. Mantén **Ajustes** bajo control del propietario.

Con la cuenta propietaria y permiso de escritura, **Ajustes** permite cambiar el nombre, las imágenes y los colores, añadir áreas, ocultarlas o reordenarlas y vincular sus carpetas. Una nueva área crea una carpeta al guardar si hay permisos. Cambiar el nombre de un área no mueve ni renombra archivos. Las áreas ocultas siguen siendo accesibles en Drive con los permisos correspondientes.

## Datos y código

GitHub Pages sirve la pantalla de acceso y la aplicación cifrada. La contraseña compartida descifra el código con PBKDF2-SHA256 y AES-256-GCM. La autorización sobre los datos la decide Google Drive. Google verifica el correo mediante `openid email`. También puede pedir lectura de todo Drive mediante `drive.readonly` y escritura en archivos de la aplicación mediante `drive.file`. La interfaz trabaja con la carpeta de la intranet y comprueba la ubicación de las subcarpetas. El token de acceso solo se utiliza en memoria.

Los ajustes y el tablón se cifran con AES-GCM antes de guardarse en Drive. Los documentos normales mantienen el formato y la protección de Google Drive para poder abrirlos y editarlos. Evita modificar los archivos de datos con extensión .cifrado. Las copias anteriores de GitHub se conservan como referencia y ya no se actualizan. Si queda un borrador local en el navegador anterior, el propietario puede incorporar publicaciones que todavía no existan desde Ajustes.

Para mantener el código, ejecuta `node herramientas/descifrar.mjs` en una copia limpia, edita `fuente/` y ejecuta `node herramientas/cifrar.mjs`. Conserva la llave de los datos. Publica `index.html` y `fuente.cifrado` junto a los cambios en las herramientas. No subas la carpeta descifrada ni credenciales al repositorio.
