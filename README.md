# DEETSIADI

[Entrar en la intranet](https://intranet.deetsiadi.com/)

Introduce la contraseña de la delegación y pulsa **Continuar con Google**. Elige una cuenta de Google con correo verificado y acceso a la carpeta de la delegación en Drive. Una cuenta que solo existe en Microsoft 365 no puede utilizar este acceso.

**Acceso del propietario** permite administrar la intranet con la cuenta propietaria de la carpeta principal. Se comprueba su titularidad en Drive al entrar y al renovar la sesión. Esta vía no está disponible para otros editores.

La aplicación utiliza su propio cliente OAuth del proyecto de Google Cloud `intranet-deetsiadi` (pantalla de consentimiento «Intranet DEETSIADI», audiencia External). Mientras la app esté en modo Testing, solo pueden entrar las cuentas añadidas como usuarios de prueba en Google Auth Platform → Audience.

## Áreas compartidas

Una intranet nueva empieza sin grupos. Todos se gestionan por igual, incluso el primero. Puedes consultar el espacio sin que antes haya entrado el propietario.

En **Áreas**, pulsa **+**, arriba a la derecha, y **Nueva área**. Al guardar el nombre, color e icono se crea la carpeta del área dentro de la carpeta del curso, con sus tres subcarpetas. Se necesita permiso para crear en la raíz y guardar el catálogo.

Usa los tres puntos de la tarjeta para editar el nombre, color e icono o eliminar el grupo. Dentro del área puedes pulsar **Personalizar** en la cabecera del tablón. Los nombres deben ser únicos, incluso entre los grupos eliminados.

Eliminar un grupo lo retira para todo el equipo. El menú lateral permite restaurarlo desde **Áreas eliminadas**. Se conservan los documentos y las publicaciones. Puedes eliminar incluso el último grupo.

El desplegable a la derecha de **Áreas** permite elegir entre las carpetas de curso de Drive. Al entrar se selecciona el curso actual, con inicio en septiembre, o el disponible más cercano. Las carpetas de curso admiten nombres como `2026/2027` o `2026-2027`.

## Apariencia

En la barra lateral, pulsa **Ajustes**. Se necesita permiso de edición en la carpeta principal y en **Ajustes**. Si aún no existe, la intranet la crea al guardar.

Los editores pueden cambiar el nombre, subtítulo, color, logo, fondo y posición del formulario desde **Ajustes → Apariencia**. Para colocar una ilustración junto al formulario, sube un SVG autónomo con viewBox y elige la posición del formulario. En móvil vertical la ilustración queda arriba y el formulario abajo, al alcance del pulgar. Admite animaciones CSS internas, sin scripts ni recursos externos. Elige animaciones breves que respeten prefers-reduced-motion. Los vídeos y GIF se detienen a los cinco segundos como máximo. El fondo a pantalla completa admite JPG, PNG, WebP, GIF, MP4 o WebM de hasta 16 MiB. Al quitar el fondo se recupera el acceso neutro con el formulario centrado. Los logos, fondos e iconos personalizados se cargan desde Drive.

La apariencia se guarda cifrada en Drive. En un dispositivo nuevo se ve el diseño inicial, que va dentro de la página de acceso y es público: `fuente/portada.json` (nombre, subtítulo, color, posición y logo) y `fuente/portada.svg` (ilustración). Para cambiarlo, sustituye esos archivos y vuelve a cifrar. Tras la primera conexión a Google manda la apariencia guardada en Ajustes. La web guarda una copia local de la apariencia para mostrarla antes de iniciar sesión en visitas posteriores. Se conserva al bloquear la intranet y es visible para quien use ese perfil del navegador. Evita usar material confidencial como fondo o logo. Si el navegador bloquea o borra la caché, volverá a aparecer el diseño inicial.

## Personas

Todo se hace dentro de la intranet, como en Google Classroom.

- **Personas**, dentro de cada área, tiene dos listas: **Coordinación** y **Miembros**. El botón con la persona y el **+** abre la ventana para invitar. Admite varios correos a la vez, sugiere a quien ya está en la intranet y acepta listas pegadas.
- El menú de tres puntos permite enviar un correo, hacer coordinador a alguien, pasarlo a miembro o quitarlo del área. Las casillas y **Acciones** sirven para hacerlo con varias personas.
- **Miembros**, en la barra lateral, gestiona a las personas de toda la intranet. Quien se quita de aquí pierde el acceso a todas las áreas.

Quien coordina un área recibe permiso de edición en su carpeta de Drive. Los miembros leen el área y solo pueden escribir en sus carpetas de tareas. La primera vez que alguien gestiona personas, Google pide un permiso más amplio sobre Drive. Quien no gestiona personas no lo ve nunca. Ese permiso, `https://www.googleapis.com/auth/drive`, debe estar añadido en la pantalla de consentimiento del proyecto de Google Cloud.

## Tareas

1. En **Tareas**, quien coordina pulsa **Crear → Tarea** y elige a las personas en **Asignar a**.
2. Al asignarla se crea la carpeta de la tarea y, dentro, una carpeta por persona. Cada una solo puede editar la suya. Con **Carpetas privadas** tampoco ve las de los demás. La coordinación las ve todas.
3. Cada persona añade archivos o crea documentos desde **Tu trabajo** y pulsa **Entregar**. Puede anular la entrega.
4. La coordinación ve el estado de cada persona en **Trabajo de cada persona** y puede devolver el trabajo con un comentario.

Una tarea sin personas asignadas es común a toda el área. Los temas agrupan las tareas. Si se interrumpe la creación de carpetas, la intranet avisa y ofrece terminarla sin duplicar nada.

Entregar marca la entrega. A diferencia de Classroom, no cambia la propiedad de los archivos: si alguien los modifica después, la intranet lo avisa.

## Enlaces a otras aplicaciones

**Ajustes → Enlaces** añade al menú accesos a otras webs, con su nombre e icono. Cada aplicación sigue siendo independiente. Un enlace puede mostrarse a todo el equipo o solo a quien tenga acceso a una carpeta concreta de Drive.

## Uso

- Dentro de cada área, **Archivos** funciona como Google Drive: carpetas, cuadrícula o lista, orden, búsqueda, varias subidas a la vez (también arrastrando), documentos nuevos, cambiar nombre, descargar y eliminar. Google Drive queda como almacén.
- **Documentación** es un área más: se crea cada curso con **Nueva área**. Si el curso ya tiene una carpeta con ese nombre, el área la aprovecha con todo su contenido.
- Al crear o editar un área se elige un icono de serie o se sube uno propio.
- En el editor de tareas y avisos, **Adjuntar** sube archivos desde el dispositivo, elige uno de la intranet o añade un enlace. Lo subido se guarda en la carpeta `Material` de la sección y se abre dentro de la intranet.
- Las presentaciones tienen un botón **Presentar**. El enlace público por archivo se activa con `presentacion.enlaces` en `instancia.json`, cuando la web que las muestra admite `?p=`.
- **Crear** añade tareas, avisos y eventos. El calendario muestra las entregas. Usa **Reutilizar** para preparar la tarea del año siguiente.
- Con la pestaña visible, las novedades de los demás aparecen en unos segundos. Los formularios abiertos se conservan hasta que los cierres. Se vuelve a comprobar la versión del archivo antes de modificarlo.
- Pulsa tu foto, arriba a la derecha, y **Bloquear la intranet** para borrar la sesión de la web. Tu sesión de Google en el navegador sigue abierta.

## Carpetas en Drive

[Intranet](https://drive.google.com/drive/folders/1fgG-NNH_9xSStPPVSGofJ7zIMfiasCwx) contiene la carpeta del curso con una subcarpeta por área. Por ejemplo, `Intranet → 2026/2027 → Comu → Tareas`.

- **Publicaciones** contiene los avisos.
- **Tareas** contiene las tareas.
- **Calendario** contiene los eventos. Las fechas de entrega se leen directamente de las tareas.

Cada elemento creado en la intranet es un archivo de texto legible. La aplicación reconoce los suyos por metadatos de Drive. Los demás documentos siguen disponibles en **Archivos**. Conserva los nombres de las tres subcarpetas y el formato de los textos. Los ajustes y el catálogo de iconos siguen en Ajustes y Archivos internos.

## Propiedad y permisos

El acceso se hereda. Para limitar la edición a una sección, concede lectura en Intranet y edición sobre esa subcarpeta en Drive. El permiso de creación depende de la carpeta. Editar y enviar a la papelera dependen de los permisos efectivos del archivo y de la autorización concedida a la aplicación. Ocultar un área no revoca accesos.

Las áreas antiguas se buscan por su nombre hasta que se guarda la vinculación por identificador. Los cambios de nombre desde la tarjeta conservan los documentos.

## Datos y código

GitHub Pages sirve la pantalla de acceso y la aplicación cifrada. La contraseña compartida descifra el código con PBKDF2-SHA256 y AES-256-GCM. La autorización sobre los datos la decide Google Drive. Google verifica el correo mediante `openid email`. También puede pedir lectura de todo Drive mediante `drive.readonly` y escritura en archivos de la aplicación mediante `drive.file`. La interfaz trabaja con la carpeta de la intranet y comprueba la ubicación de las subcarpetas. Para recargar la misma pestaña, la web transfiere el token ordinario y la clave derivada de la versión mediante sessionStorage. La portada solo acepta esa copia en recargas durante un máximo de 60 segundos, dentro de la vigencia original de Google. Se elimina al verificar el acceso para tolerar otra recarga durante el arranque. Vuelve a verificar la cuenta y la carpeta de Drive. La contraseña queda fuera de la copia. Bloquear impide la recuperación. Una actualización de la web o un navegador que desactive el almacenamiento de sesión pueden exigir volver a entrar.

Los archivos de configuración y las versiones históricas cifradas conservan su formato. Las nuevas publicaciones se guardan en texto plano, protegidas por los permisos de Drive.

Para mantener el código, ejecuta `node herramientas/descifrar.mjs` en una copia limpia, edita `fuente/` y ejecuta `node herramientas/cifrar.mjs`. Conserva la llave de los datos. Publica `index.html` y `fuente.cifrado` junto a los cambios en las herramientas. Los lectores de documentos de `visor/` se generan con `npm install && npm run construir` en `visores/`; después hay que volver a cifrar, porque la página comprueba su huella. No subas la carpeta descifrada ni credenciales al repositorio.

### Otra organización

La aplicación no depende de ninguna organización concreta. `fuente/instancia.json` reúne el nombre, el subtítulo, el cliente OAuth y la carpeta principal de Drive. Las áreas, colores, iconos, logo y fondo se cambian desde la propia web.

### Pruebas

Con la fuente descifrada, `node --test pruebas/*.test.mjs herramientas/recarga.test.mjs` abre la intranet en Chromium con un Drive simulado y varias cuentas a la vez. Las pruebas no tocan el Drive real. Comprueban permisos, tareas, entregas, personas, cortes de red, el botón atrás y varios tamaños de pantalla.
