# DEETSIADI

[Entrar en la intranet](https://intranet.deetsiadi.com/)

Introduce la contraseña de la delegación y pulsa **Continuar con Google**. Elige una cuenta de Google con correo verificado y acceso a la carpeta de la delegación en Drive. Una cuenta que solo existe en Microsoft 365 no puede utilizar este acceso.

**Acceso del propietario** permite administrar la intranet con la cuenta propietaria de la carpeta principal. Se comprueba su titularidad en Drive al entrar y al renovar la sesión. Esta vía no está disponible para otros editores.

La aplicación utiliza su propio cliente OAuth del proyecto de Google Cloud `intranet-deetsiadi` (pantalla de consentimiento «Intranet DEETSIADI», audiencia External). Mientras la app esté en modo Testing, solo pueden entrar las cuentas añadidas como usuarios de prueba en Google Auth Platform → Audience.

## Áreas compartidas

Una intranet nueva empieza sin grupos. Todos se gestionan por igual, incluso el primero. Puedes consultar el espacio sin que antes haya entrado el propietario.

En **Áreas**, pulsa **+** y **Nueva área**. Al guardar el nombre, color e icono se crea la carpeta del área dentro de la carpeta del curso, con sus tres subcarpetas. Se necesita permiso para crear en la raíz y guardar el catálogo.

Usa los tres puntos de la tarjeta para editar el nombre, color e icono o eliminar el grupo. Dentro del área puedes pulsar **Configuración** y después **Editar nombre, color e icono**. Los nombres deben ser únicos, incluso entre los grupos eliminados.

Eliminar un grupo lo retira para todo el equipo. El menú lateral permite restaurarlo desde **Áreas eliminadas**. Se conservan los documentos y las publicaciones. Puedes eliminar incluso el último grupo.

La intranet abre el curso correspondiente a la fecha, con inicio en septiembre. Si aún no existe, usa el último disponible. Las carpetas de curso admiten nombres como `2026/2027` o `2026-2027`.

## Apariencia

En la barra lateral, pulsa **Ajustes** encima de tu cuenta. Se necesita permiso de edición en la carpeta principal y en **Ajustes**. Si aún no existe, la intranet la crea al guardar.

Los editores pueden cambiar el nombre, subtítulo, color, logo, fondo y posición del formulario desde **Ajustes → Apariencia**. Para colocar una ilustración junto al formulario, sube un SVG autónomo con viewBox y elige la posición del formulario. En móvil vertical la ilustración queda debajo. Admite animaciones CSS internas, sin scripts ni recursos externos. Elige animaciones breves que respeten prefers-reduced-motion. Los vídeos y GIF se detienen a los cinco segundos como máximo. El fondo a pantalla completa admite JPG, PNG, WebP, GIF, MP4 o WebM de hasta 16 MiB. Al quitar el fondo se recupera el acceso neutro con el formulario centrado. Los logos, fondos e iconos personalizados se cargan desde Drive.

La apariencia se guarda cifrada en Drive. En cada navegador se usa el diseño inicial hasta la primera conexión a Google con acceso a la carpeta. La web guarda una copia local de la apariencia para mostrarla antes de iniciar sesión en visitas posteriores. Se conserva al bloquear la intranet y es visible para quien use ese perfil del navegador. Evita usar material confidencial como fondo o logo. Si el navegador bloquea o borra la caché, volverá a aparecer el diseño inicial.

## Miembros

Abre **Miembros** debajo de **Ajustes** en la barra lateral. La lista muestra los permisos que Drive comunica para la carpeta principal. Para invitar a una persona escribe su correo de Google y elige **Lector** o **Editor**. Tras confirmar, Google envía una invitación. El selector junto a cada persona cambia su nivel. **Quitar** revoca el permiso directo tras confirmación y conserva sus archivos.

La propiedad, tu propia cuenta, los grupos, dominios y permisos que Drive identifica como heredados se consultan sin modificarlos. Una persona puede conservar otros accesos por grupo, por herencia o por permisos sobre documentos concretos. Los cambios requieren que Drive permita compartir y autorice la aplicación para la carpeta. Si a la aplicación le falta autorización para la carpeta, **Autorizar y reintentar** pide el permiso completo `drive` de forma opcional. Se comprueba el correo y se vuelven a consultar los permisos antes de repetir la operación confirmada. La intranet descarta el token adicional después del intento. El consentimiento puede seguir registrado en Google. Para evitar este permiso o si tu organización lo bloquea, usa **Abrir en Drive**.

## Uso

- Dentro de cada área, **Archivos** permite navegar por sus carpetas, filtrar documentos y consultar vistas previas. En Drive se puede editar el original con los permisos de la cuenta. Las subidas desde la web crean archivos nuevos de hasta 25 MiB. Para archivos mayores, abre la carpeta en Drive.
- Dentro del área, **+** permite crear tareas, avisos y eventos. El calendario muestra las entregas. Usa **Reutilizar** para preparar la tarea del año siguiente.
- Con la pestaña visible, la intranet comprueba Drive cada 15 segundos y al recuperar el foco. Solo actualiza el contenido si detecta cambios. Los formularios abiertos se conservan hasta que los cierres. Se vuelve a comprobar la versión del archivo antes de modificarlo.
- El candado junto a tu cuenta en la barra lateral borra la sesión de la web. Tu sesión de Google en el navegador sigue abierta.

## Carpetas en Drive

[Intranet](https://drive.google.com/drive/folders/1fgG-NNH_9xSStPPVSGofJ7zIMfiasCwx) contiene la carpeta del curso con una subcarpeta por área. Por ejemplo, `Intranet → 2026/2027 → Comu → Tareas`.

- **Publicaciones** contiene los avisos.
- **Tareas** contiene las tareas.
- **Calendario** contiene los eventos. Las fechas de entrega se leen directamente de las tareas.

Cada elemento creado en la intranet es un archivo de texto legible. La aplicación reconoce los suyos por metadatos de Drive. Los demás documentos siguen disponibles en **Archivos**. Conserva los nombres de las tres subcarpetas y el formato de los textos. Los ajustes y el catálogo de iconos siguen en Ajustes y Archivos internos.

## Participantes

En **Configuración** de cada área, las casillas indican qué personas con acceso aparecen en **Participantes**. Al principio aparecen todas las cuentas individuales que Drive permite consultar. La selección se guarda con el área y no cambia permisos.

El selector de rol y el botón **Quitar** operan sobre la carpeta del área. Una persona con lectura heredada puede recibir edición adicional. Los permisos heredados se gestionan en el origen. Una invitación al área por sí sola no concede acceso a la raíz de la intranet.

## Propiedad y permisos

El acceso se hereda. Para limitar la edición a una sección, concede lectura en Intranet y edición sobre esa subcarpeta en Drive. El permiso de creación depende de la carpeta. Editar y enviar a la papelera dependen de los permisos efectivos del archivo y de la autorización concedida a la aplicación. Ocultar un área no revoca accesos.

Las áreas antiguas se buscan por su nombre hasta que se guarda la vinculación por identificador. Los cambios de nombre desde la tarjeta conservan los documentos.

## Datos y código

GitHub Pages sirve la pantalla de acceso y la aplicación cifrada. La contraseña compartida descifra el código con PBKDF2-SHA256 y AES-256-GCM. La autorización sobre los datos la decide Google Drive. Google verifica el correo mediante `openid email`. También puede pedir lectura de todo Drive mediante `drive.readonly` y escritura en archivos de la aplicación mediante `drive.file`. La interfaz trabaja con la carpeta de la intranet y comprueba la ubicación de las subcarpetas. Para recargar la misma pestaña, la web transfiere el token ordinario y la clave derivada de la versión mediante sessionStorage. La portada solo acepta esa copia en recargas durante un máximo de 60 segundos, dentro de la vigencia original de Google. Se elimina al verificar el acceso para tolerar otra recarga durante el arranque. Vuelve a verificar la cuenta y la carpeta de Drive. La contraseña y el permiso adicional de gestión de miembros quedan fuera de la copia. Bloquear impide la recuperación. Una actualización de la web o un navegador que desactive el almacenamiento de sesión pueden exigir volver a entrar.

Los archivos de configuración y las versiones históricas cifradas conservan su formato. Las nuevas publicaciones se guardan en texto plano, protegidas por los permisos de Drive.

Para mantener el código, ejecuta `node herramientas/descifrar.mjs` en una copia limpia, edita `fuente/` y ejecuta `node herramientas/cifrar.mjs`. Conserva la llave de los datos. Publica `index.html` y `fuente.cifrado` junto a los cambios en las herramientas. No subas la carpeta descifrada ni credenciales al repositorio.
