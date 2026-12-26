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

Las pruebas generan una página temporal con una contraseña aleatoria. El navegador intercepta las solicitudes a Google, usa datos ficticios y bloquea la salida a la red. Estas pruebas no requieren una cuenta, no envían invitaciones ni modifican Drive. Los tiempos y permisos de una cuenta real pueden variar.

| Archivo | Qué comprueba |
| --- | --- |
| `acceso.py` | Corrección de contraseña, foco y mensaje accesible en cuatro tamaños |
| `acceso_descarga.py` | Envío durante una descarga parcial y doble pulsación en un servidor temporal en 127.0.0.1 |
| `recarga.test.mjs` | Compatibilidad entre publicaciones y cambio de contraseña |
| `acceso_pantallas.py` | Dos pasos, tres posiciones, siete tamaños y controles visibles |
| `acceso_apariencia.py` | Fondos ilegibles, logotipo dañado, apariencia incompleta y contraste con ocho colores de marca |
| `acceso_permisos.py` | Identidad, consentimiento y alcance de los controles por carpeta |
| `acceso_recarga.py` | Actualización, doble recarga, fallo de Google, bloqueo, caducidad y cambios de cuenta, permisos o contraseña |
| `privacidad-entregas.test.mjs` | Rechazo de privacidad, reintento parcial, sesión de lectura y cambios de permiso en una entrega abierta |

### Propuestas para revisión

Las pruebas de regresión de `EQUIPO.md` reproducen los fallos en la aplicación original. Para verificar las correcciones, parte de una copia de trabajo aparte con la fuente recuperada y comprueba primero si las propuestas ya se han integrado. El montaje de Node usa el paquete Playwright con Chromium y un Drive en memoria.

```sh
node herramientas/parche.mjs aplicar recarga-tras-navegar
python -B pruebas/acceso_recarga.py
node herramientas/parche.mjs aplicar entregas-privadas
node --test pruebas/privacidad-entregas.test.mjs pruebas/tareas.test.mjs
```
