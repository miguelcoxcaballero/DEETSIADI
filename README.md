# DEETSIADI

[Entrar en la intranet](https://intranet.deetsiadi.com/)

Introduce la contraseña de la delegación y pulsa **Continuar con Google**. Elige una cuenta de Google con correo verificado y acceso a la carpeta de la delegación en Drive. Una cuenta que solo existe en Microsoft 365 no puede utilizar este acceso.

**Acceso del propietario** permite administrar la intranet con la cuenta propietaria de la carpeta principal. Se comprueba su titularidad en Drive al entrar y al renovar la sesión. Esta vía no está disponible para otros editores.

La aplicación utiliza su propio cliente OAuth del proyecto de Google Cloud `intranet-deetsiadi` (pantalla de consentimiento «Intranet DEETSIADI», audiencia External). Mientras la app esté en modo Testing, solo pueden entrar las cuentas añadidas como usuarios de prueba en Google Auth Platform → Audience.

## Áreas compartidas

Una intranet nueva empieza sin grupos. Todos se gestionan por igual, incluso el primero. Puedes consultar el espacio sin que antes haya entrado el propietario.

En **Áreas**, pulsa **+** y **Nueva área**. Escribe el nombre, elige el color y sube el icono. Al guardar se crea la carpeta en el curso seleccionado o se reutiliza la del mismo nombre si está libre. Si aún no hay cursos, se crea una carpeta común llamada **Áreas**. Los editores de la carpeta principal pueden gestionar las áreas. Los lectores ven el mismo catálogo, con sus colores e iconos, desde cualquier cuenta con acceso a los datos compartidos.

Usa los tres puntos de la tarjeta para editar el nombre, color e icono o eliminar el grupo. Dentro del área puedes pulsar **Personalizar** (el lápiz en móvil). Los nombres deben ser únicos, incluso entre los grupos eliminados.

Eliminar un grupo lo retira para todo el equipo. El menú lateral permite restaurarlo desde **Áreas eliminadas**. Se conservan los documentos y las publicaciones. Puedes eliminar incluso el último grupo.

Cada área es común a las carpetas del selector. En **Archivos** puedes crear la subcarpeta si aún no existe. Las carpetas nuevas del selector incluyen todas las áreas visibles.

## Apariencia

En la barra lateral, pulsa **Ajustes** encima de tu cuenta. Se necesita permiso de edición en la carpeta principal y en **Ajustes**. Si aún no existe, la intranet la crea al guardar.

Los editores pueden cambiar el nombre, subtítulo, color, logo, fondo y posición del formulario desde **Ajustes → Apariencia**. Para colocar una ilustración junto al formulario, sube un SVG autónomo con viewBox y elige la posición del formulario. En móvil vertical la ilustración queda debajo. Admite animaciones CSS internas, sin scripts ni recursos externos. Elige animaciones breves que respeten prefers-reduced-motion. Los vídeos y GIF se detienen a los cinco segundos como máximo. El fondo a pantalla completa admite JPG, PNG, WebP, GIF, MP4 o WebM de hasta 16 MiB. Al quitar el fondo se recupera el acceso neutro con el formulario centrado. Los logos, fondos e iconos personalizados se cargan desde Drive.

La apariencia se guarda cifrada en Drive. En cada navegador se usa el diseño inicial hasta la primera conexión a Google con acceso a la carpeta. La web guarda una copia local de la apariencia para mostrarla antes de iniciar sesión en visitas posteriores. Se conserva al bloquear la intranet y es visible para quien use ese perfil del navegador. Evita usar material confidencial como fondo o logo. Si el navegador bloquea o borra la caché, volverá a aparecer el diseño inicial.

## Miembros

Abre **Miembros** debajo de **Ajustes** en la barra lateral. La lista muestra los permisos que Drive comunica para la carpeta principal. Para invitar a una persona escribe su correo de Google y elige **Lector** o **Editor**. Tras confirmar, Google envía una invitación. El selector junto a cada persona cambia su nivel. **Quitar** revoca el permiso directo tras confirmación y conserva sus archivos.

La propiedad, tu propia cuenta, los grupos, dominios y permisos que Drive identifica como heredados se consultan sin modificarlos. Una persona puede conservar otros accesos por grupo, por herencia o por permisos sobre documentos concretos. Los cambios requieren que Drive permita compartir y autorice la aplicación para la carpeta. Si a la aplicación le falta autorización para la carpeta, **Autorizar y reintentar** pide el permiso completo `drive` de forma opcional. Se comprueba el correo y se vuelven a consultar los permisos antes de repetir la operación confirmada. La intranet descarta el token adicional después del intento. El consentimiento puede seguir registrado en Google. Para evitar este permiso o si tu organización lo bloquea, usa **Abrir en Drive**.

## Uso

- Dentro de cada área, **Archivos** permite navegar por sus carpetas, filtrar documentos y consultar vistas previas. En Drive se puede editar el original con los permisos de la cuenta. Las subidas desde la web crean archivos nuevos de hasta 25 MiB. Para archivos mayores, abre la carpeta en Drive.
- Dentro del área, **+** permite crear tareas, avisos, eventos y plantillas. El calendario muestra las entregas. **Historial** filtra por curso y mes. El curso empieza en septiembre. Usa **Reutilizar** para preparar la tarea del año siguiente.
- Con la pestaña visible, la intranet comprueba Drive cada 15 segundos y al recuperar el foco. Solo actualiza el contenido si detecta cambios. Los formularios abiertos se conservan hasta que los cierres. Las publicaciones se guardan en versiones cifradas del tablón. Si alguien ha cambiado la versión que abriste, copia tu texto, cierra el formulario y vuelve a aplicar el cambio tras la sincronización. Conviene evitar guardar a la vez. Ante dos guardados simultáneos se muestra la versión más reciente y se conservan ambos archivos.
- El candado junto a tu cuenta en la barra lateral borra la sesión de la web. Tu sesión de Google en el navegador sigue abierta.

## Carpetas en Drive

La carpeta principal es [Intranet](https://drive.google.com/drive/folders/1fgG-NNH_9xSStPPVSGofJ7zIMfiasCwx), de la cuenta de la delegación. Dentro se organiza así:

- `Publicaciones/` y `Ajustes/`: versiones cifradas del tablón y de los ajustes. Se crean al guardar por primera vez con los permisos correspondientes. La intranet guarda los datos de subgrupos en `Archivos internos/`, el tablón en `Publicaciones/Archivos internos/` y la configuración y los fondos en `Ajustes/Archivos internos/`. Al iniciar sesión intenta trasladar las versiones antiguas reconocidas con los permisos de la cuenta. Conserva sus identificadores y sigue leyendo los archivos pendientes de traslado.
- Elige **Añadir carpeta** y escribe el nombre que quieras. Se crea una subcarpeta por área visible. Los nombres **Publicaciones**, **Archivos internos** y **Ajustes** están reservados. Las carpetas del tipo `2026-2027` mantienen el filtro por curso. Las demás identifican sus publicaciones por el ID de la carpeta. Necesitas permiso para crear carpetas en la raíz de la intranet y autorizar la escritura en Drive. Los cursos con publicaciones sin carpeta se muestran por separado.
- En **Archivos**, el selector de curso cambia de año. Cada grupo usa su propia subcarpeta. Los documentos que estaban en la raíz del curso siguen disponibles en **Documentos**.

Las subcarpetas creadas por la nueva versión se identifican por el ID del área. Las anteriores se buscan por nombre. Para estas últimas, conserva el mismo nombre en Drive y en la intranet.

## Propiedad y permisos

La carpeta principal de Mi unidad es privada hasta que su propietario la comparta. La gestión de acceso se encuentra en **Miembros**. Comparte la carpeta principal como lector con cuentas de Google concretas. Esto permite leer todas las áreas y sus archivos. Concede edición en **Publicaciones** a quienes deban modificar el tablón y en cada carpeta de área a quienes deban gestionar los documentos correspondientes. La edición en Drive otorga a esas cuentas los permisos propios de un editor de la carpeta. Concede escritura en **Ajustes** solo a quienes deban personalizar el acceso. La intranet lee la última versión cifrada de esa carpeta, también cuando la guarda un editor.

Con la cuenta propietaria y permiso de escritura, **Ajustes** permite cambiar el nombre, las imágenes y los colores, añadir áreas, ocultarlas o reordenarlas y vincular sus carpetas. Al editar una tarjeta, la intranet intenta actualizar el nombre de su carpeta en el curso seleccionado si la creó la aplicación y conserva el nombre anterior. Los documentos permanecen en su sitio. Las áreas ocultas siguen siendo accesibles en Drive con los permisos correspondientes.

## Datos y código

GitHub Pages sirve la pantalla de acceso y la aplicación cifrada. La contraseña compartida descifra el código con PBKDF2-SHA256 y AES-256-GCM. La autorización sobre los datos la decide Google Drive. Google verifica el correo mediante `openid email`. También puede pedir lectura de todo Drive mediante `drive.readonly` y escritura en archivos de la aplicación mediante `drive.file`. La interfaz trabaja con la carpeta de la intranet y comprueba la ubicación de las subcarpetas. El token de acceso solo se utiliza en memoria.

Los ajustes y el tablón se cifran con AES-GCM antes de guardarse en Drive. Los documentos normales mantienen el formato y la protección de Google Drive para poder abrirlos y editarlos. Evita modificar los archivos de datos con extensión .cifrado. Las copias anteriores de GitHub se conservan como referencia y ya no se actualizan. Si queda un borrador local en el navegador anterior, el propietario puede incorporar publicaciones que todavía no existan desde Ajustes.

Para mantener el código, ejecuta `node herramientas/descifrar.mjs` en una copia limpia, edita `fuente/` y ejecuta `node herramientas/cifrar.mjs`. Conserva la llave de los datos. Publica `index.html` y `fuente.cifrado` junto a los cambios en las herramientas. No subas la carpeta descifrada ni credenciales al repositorio.
