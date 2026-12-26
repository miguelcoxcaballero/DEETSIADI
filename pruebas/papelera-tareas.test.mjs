// Quitar una tarea desde su ficha o el editor, con y sin autorización por archivo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, abrirTarea, aviso, seguro, sinErrores } from './ayuda.mjs';

const titulo = 'Cartel de la jornada';
const fila = '.row-card:has-text("' + titulo + '")';
const ficha = '#task [data-options]';
const boton = '#commands [data-bin]';
const editar = async p => {
  await p.click('#commands [data-edit]');
  await p.click('#editor #remove');
};

async function escenario(t, { movil = false, autorizado = false, error } = {}) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, original = d.archivos.get(d.ids.tareaVieja);
  const coordina = d.archivos.get(d.ids.comu).permisos.find(x => x.role === 'writer').email;
  if (autorizado) original.app.add(coordina);
  if (error) d.fallos.push({ cuando: r => r.method === 'PATCH' && r.ruta === '/files/' + original.id,
    status: 403, reason: error, veces: 1 });
  const p = await seguro(await m.entrar(coordina, movil ? { movil, ancho: 390, alto: 844 } : {}));
  await abrirArea(p, 'comu', 'Tareas');
  const marcas = () => [...d.archivos.values()].filter(f => f.appProperties.post === original.id && f.appProperties.deleBin);
  return { m, d, p, original, marcas };
}

async function enLista(p) {
  await aviso(p, 'En la papelera');
  assert.equal(await p.getAttribute('body', 'data-view'), 'Tareas');
  assert.equal(await p.locator(fila).count(), 0);
  assert.equal(await p.locator('dialog[open]').count(), 0);
  assert.equal(new URL(p.url()).hash, '');
  assert.equal(await p.evaluate(() => history.state.dele.taskId), '');
  assert.equal(await p.locator('#classHead [data-tab=Tareas]:focus').count(), 1);
}

test('la ficha vuelve a Tareas, se puede deshacer y se conserva el original en Drive', { skip: !hayFuente }, async t => {
  const { p, d, original, marcas } = await escenario(t, { movil: true });
  const antes = original.version;
  await abrirTarea(p, titulo);
  await p.click(ficha);
  await p.click(boton);
  await enLista(p);
  assert.equal(marcas().length, 1);
  const internos = d.archivos.get(marcas()[0].parents[0]);
  assert.deepEqual(internos.parents, [d.ids.comuTareas]);
  await p.click('#toast button');
  await aviso(p, 'Restaurada');
  await p.waitForSelector(fila);
  assert.deepEqual(marcas().map(f => f.appProperties.binAction), ['trash', 'restore']);
  assert.equal(original.version, antes);
  assert.equal(original.trashed, false);
  sinErrores(p);
});

test('el editor cierra la ficha y su enlace tras enviar a la papelera', { skip: !hayFuente }, async t => {
  const { p, d, original, marcas } = await escenario(t, { autorizado: true });
  await abrirTarea(p, titulo);
  await p.click(ficha);
  await editar(p);
  await enLista(p);
  assert.equal(original.appProperties.binSection, d.ids.comuTareas);
  assert.equal(marcas().length, 0);
  await p.reload();
  await p.waitForSelector('body[data-view=Tareas] main:not(.loading)');
  assert.equal(await p.locator(fila).count(), 0);
  await p.click('#classHead [data-tab=Tablón]');
  await p.click('.binLink');
  await p.click('[data-restore-post]');
  await aviso(p, 'Restaurada');
  await p.click('#classHead [data-tab=Tareas]');
  await p.waitForSelector(fila);
  sinErrores(p);
});

test('el editor abierto en la lista retira la fila incluso si Drive exige una marca interna', { skip: !hayFuente }, async t => {
  const { p, d, marcas } = await escenario(t, { autorizado: true, error: 'appNotAuthorizedToFile' });
  await p.click(fila + ' [data-options]');
  await editar(p);
  await aviso(p, 'En la papelera');
  assert.equal(d.fallos.length, 0);
  assert.equal(marcas().length, 1);
  assert.equal(await p.locator(fila).count(), 0);
  await p.click('#toast button');
  await aviso(p, 'Restaurada');
  await p.waitForSelector(fila);
  sinErrores(p);
});

test('un rechazo de permisos conserva la ficha y nunca equivale a enviar a la papelera', { skip: !hayFuente }, async t => {
  const { p, d, original, marcas } = await escenario(t, { autorizado: true, error: 'insufficientFilePermissions' });
  await abrirTarea(p, titulo);
  await p.click(ficha);
  await p.click(boton);
  await p.waitForSelector('#toast.error:popover-open');
  assert.equal(d.fallos.length, 0);
  assert.equal(new URL(p.url()).hash, '#tarea=' + original.id);
  assert.equal(await p.locator(ficha).count(), 1);
  assert.equal(marcas().length, 0);
  assert.equal(original.appProperties.binSection, undefined);
  sinErrores(p);
});

test('quien lee una ficha en otro dispositivo recibe el cambio sin saltos ni permisos nuevos', { skip: !hayFuente }, async t => {
  const { m, d, p, original } = await escenario(t);
  const lector = d.archivos.get(d.ids.raiz).permisos.find(x => x.role === 'reader' && x.email !== p.estado.email).email;
  const q = await seguro(await m.entrar(lector, { movil: true, ancho: 390, alto: 844 }));
  await abrirArea(q, 'comu', 'Tareas');
  await Promise.all([abrirTarea(p, titulo), abrirTarea(q, titulo)]);
  assert.equal(await q.locator(ficha).count(), 0);
  await p.click(ficha);
  await p.click(boton);
  await enLista(p);
  await q.waitForSelector('#content .empty');
  assert.equal(new URL(q.url()).hash, '#tarea=' + original.id);
  assert.equal(await q.locator('[data-restore-post]').count(), 0);
  await p.click('#toast button');
  await aviso(p, 'Restaurada');
  await q.waitForSelector('#task');
  assert.equal(await q.locator(ficha).count(), 0);
  sinErrores(p, q);
});
