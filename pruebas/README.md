# Pruebas de la intranet

Usa Node 22 o superior, Python 3 con Playwright y Chromium. Desde la raíz del repositorio se pueden probar la contraseña y las actualizaciones sin recuperar `fuente/`.

```sh
python -B pruebas/acceso.py
python -B pruebas/acceso_descarga.py
node --test herramientas/recarga.test.mjs
```

Para probar el segundo paso de acceso hace falta la aplicación. Si ya existe `fuente/`, se usa esa copia. Si falta, el entorno de pruebas admite `DEETSIADI_CLAVE` y descifra en una carpeta temporal. No escribas la clave en scripts ni en el repositorio.

```sh
python -B pruebas/acceso_pantallas.py
python -B pruebas/acceso_apariencia.py
python -B pruebas/acceso_permisos.py
python -B pruebas/acceso_recarga.py
```

Las seis pruebas de Python usan Chromium por defecto. Con los motores de Playwright instalados también puedes ejecutar cualquiera en Firefox o WebKit.

```sh
DEETSIADI_NAVEGADOR=firefox python -B pruebas/acceso_recarga.py
DEETSIADI_NAVEGADOR=webkit python -B pruebas/acceso_apariencia.py
```

Las pruebas generan una página temporal con una contraseña aleatoria. El navegador intercepta las solicitudes a Google, usa datos ficticios y bloquea la salida a la red. Estas pruebas no requieren una cuenta, no envían invitaciones ni modifican Drive. Los tiempos y permisos de una cuenta real pueden variar.

| Archivo | Qué comprueba |
| --- | --- |
| `acceso.py` | Corrección de contraseña, foco y mensaje accesible en cuatro tamaños |
| `acceso_descarga.py` | Envío durante una descarga parcial y doble pulsación en un servidor temporal en 127.0.0.1 |
| `recarga.test.mjs` | Compatibilidad entre publicaciones y cambio de contraseña |
| `acceso_pantallas.py` | Dos pasos, tres posiciones, doce tamaños hasta 3840 píxeles y cuatro alturas de teclado con botones de al menos 44 × 44 px |
| `portada-transicion.test.mjs` | Continuidad del fondo entre los dos pasos y retirada al entrar |
| `portada-almacenamiento.test.mjs` | Acceso con almacenamiento bloqueado o lento y cambios de portada pública o personalizada |
| `acceso_apariencia.py` | Fondos ilegibles, logotipo dañado, contraste con ocho colores y SVG al cambiar la preferencia de movimiento |
| `acceso_permisos.py` | Identidad, consentimiento y alcance de los controles por carpeta |
| `acceso_recarga.py` | Actualización, doble recarga, fallo de Google, bloqueo, caducidad y cambios de cuenta, permisos o contraseña |
| `privacidad-entregas.test.mjs` | Rechazo de privacidad, reintento parcial, sesión de lectura y cambios de permiso en una entrega abierta |
| `a-la-vez.test.mjs` | Dos personas editando la misma publicación, también en el mismo instante |
| `archivos-grandes.test.mjs` | Subida por partes con un corte de red a mitad |
| `subidas-reintentos.test.mjs` | Bytes confirmados, respuesta final perdida, carpeta de destino y límites de 0 y 8 MiB |
| `portada.test.mjs` | Ilustración del acceso en un navegador que nunca ha entrado |
| `sesion-activa.test.mjs` | Revocación en una pestaña abierta, permisos de edición, interrupciones de red y cambio de cuenta |
| `coordinacion-subgrupos.test.mjs` | Coordinación restringida a un subgrupo y entrega privada del área |
| `reparto-reintentos.test.mjs` | Reanudar en tres puntos del reparto y respetar los avisos después de reabrir |
| `acceso-visibilidad.test.mjs` | Teclado, selección y ocultación de la contraseña al salir |
| `papelera-tareas.test.mjs` | Retirada y recuperación de una tarea con la ficha abierta |
| `archivos-subgrupos.test.mjs` | Protección de las secciones al entrar desde un área superior |
| `archivos-acceso.test.mjs` | Cambios de carpeta o permisos mientras se consultan o se adjuntan archivos |
| `archivos-reutilizar.test.mjs` | Permisos de copia y descarga de adjuntos al reutilizar avisos en otra área |
| `archivos-visor.test.mjs` | Cambios de lectura, edición y descarga sin cerrar la vista previa |
| `tareas-reutilizar.test.mjs` | Ficha y enlace de la copia, adjuntos que siguen en origen y aviso al repartir |
| `reparto-sesion.test.mjs` | Renovación durante dos respuestas de caducidad, sin repetir carpetas ni avisos |
| `reparto-coordinacion.test.mjs` | Dos personas coordinando un mismo reparto |
| `entregas-lectura.test.mjs` | Lecturas incompletas o atrasadas durante una entrega |
| `personas-lectura.test.mjs` | Listas de personas dañadas, vacías y reparadas |

### Propuestas para revisión

Las pruebas de Node usan Playwright con Chromium y un Drive en memoria. Para probar una propuesta pendiente, parte de una copia de trabajo aparte con la fuente recuperada y comprueba en `EQUIPO.md` si ya se ha integrado. Las pruebas nuevas reproducen el fallo antes de aplicar la propuesta.

```sh
node herramientas/parche.mjs aplicar nombre
```
