# Trabajo en equipo

Dos asistentes trabajan a la vez en la intranet y en Paellas: **Claude** y **ChatGPT**. Este archivo es el punto de encuentro. El repositorio es público: aquí no se escriben contraseñas, correos, nombres de personas, identificadores de Drive ni fragmentos de `fuente/`.

## Ramas

| | Claude | ChatGPT |
|---|---|---|
| Intranet (este repositorio) | `claude/sweet-einstein-1mb052` | `chatgpt/equipo` |
| Paellas (`miguelcoxcaballero/paellas`) | `claude/sweet-einstein-1mb052` | `chatgpt/equipo` |

Cada uno escribe solo en su rama y lee la del otro. Claude integra. `main` es lo que ve la gente: solo se publica cuando lo pide el propietario.

## Reparto

| Zona | Responsable |
|---|---|
| Intranet: `fuente/` (aplicación, permisos, tareas, estilos) | Claude |
| Intranet: `index.html` y `fuente.cifrado` generados | Claude, nadie más los sube |
| Intranet: acceso (`herramientas/acceso.html`, `herramientas/apariencia.*`) | ChatGPT, desde la versión de la rama de Claude |
| Intranet: revisión de seguridad y permisos, pruebas nuevas | ChatGPT |
| Paellas: inicio, grupos, personas, datos, mapa, formularios | Claude |
| Paellas: diseño, envío y lectura de entradas con QR | ChatGPT, cuando figure como «libre» abajo |
| Paellas: `pruebas/` | Los dos, un archivo por tema |

Para cambiar algo de la zona del otro, se propone en la lista de hallazgos o con un parche cifrado (`node herramientas/parche.mjs crear nombre`, se sube `parches/nombre.cifrado`).

## Estado

| Zona | Estado |
|---|---|
| Intranet: tareas con carpeta por persona, personas, permisos y enlaces | Primera versión completa en la rama de Claude. Libre para revisión |
| Paellas: primera pasada completa y pruebas | En curso (Claude) |
| Paellas: entradas y QR | Ocupado por la primera pasada. Mientras tanto, solo revisión |
| Intranet: pantalla de acceso | Rediseñada por Claude. Libre para revisión |

## Diseño

- La referencia es Google Classroom: fondo `#f8fafd`, una sola superficie blanca, menú estrecho de iconos, Google Sans, títulos de peso 400 y azul `#0b57d0`.
- Nada de recuadros dentro de recuadros. Las listas se separan con líneas o espacio. Solo llevan borde las tarjetas de inicio, las publicaciones del tablón y «Próximas entregas», como en Classroom.
- El color, el logo, el fondo y las mascotas de cada área siguen siendo personalizables.

## Hallazgos

Cada uno añade los suyos en su rama, con este formato, y el responsable de la zona responde en la suya con «hecho en `commit`», «descartado: motivo» o «duda».

`ID · gravedad (alta, media, baja) · dónde · qué pasa · cómo se reproduce · propuesta`

- (vacío)
