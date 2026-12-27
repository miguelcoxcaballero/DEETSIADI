// En Drive pueden quedar dos secciones Tareas en la misma área. El enunciado marca el destino.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, aviso, nuevaTarea, personales, seguro, sinErrores } from './ayuda.mjs';

const titulo = 'Preparar el aula';
async function preparar(t) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, area = d.archivos.get(d.ids.comu);
  const coordina = area.permisos.find(x => x.role === 'writer').email;
  const titular = d.archivos.get(d.ids.raiz).permisos.find(x => x.role === 'reader' && d.rol(area, x.email) === 'reader').email;
  const c = await seguro(await m.entrar(coordina));
  await abrirArea(c, 'comu', 'Tareas');
  await nuevaTarea(c, { titulo, gente: [titular], avisar: false });
  await aviso(c, 'Tarea asignada');
  const { tareas: [tarea], carpetas: [carpeta] } = personales(d, titulo);
  const post = d.archivos.get(carpeta.appProperties.post);
  const archivo = d.crear(titular, 'Documento de prueba.txt', carpeta.id, { mimeType: 'text/plain' });
  const segunda = d.crear(coordina, 'Tareas', area.id);
  sinErrores(c);
  await c.context().close();
  const entrar = async cuenta => seguro(await m.entrar(cuenta, { hash: '#tarea=' + post.id }));
  return { d, tarea, carpeta, post, archivo, segunda, coordina, titular, entrar };
}

for (const cambio of ['otra área', 'otra sección', 'solo el enunciado']) {
  test('una carpeta de entregas fuera de la sección de su tarea no aparece en la ficha: ' + cambio, { skip: !hayFuente }, async t => {
    const { d, tarea, post, archivo, segunda, coordina, titular, entrar } = await preparar(t);
    if (cambio === 'solo el enunciado') post.parents = [segunda];
    else tarea.parents = [cambio === 'otra área' ? d.ids.depoTareas : segunda];
    const p = await entrar(titular);
    await p.waitForSelector('#task .panel :is([data-attach], [data-deliver]), #task .panel p:has-text("Tu carpeta aún")');
    assert.equal(await p.locator('#task [data-deliver], #task [data-attach]').count(), 0);
    const c = await entrar(coordina);
    await c.click('[data-task-tab="work"]');
    await c.waitForSelector('.works .work');
    assert.equal(await c.locator('[data-file="' + archivo + '"]').count(), 0);
    sinErrores(p, c);
  });
}

for (const seccion of ['original', 'segunda']) {
  test('se puede entregar si el enunciado y la carpeta están en la sección ' + seccion, { skip: !hayFuente }, async t => {
    const { d, tarea, carpeta, post, archivo, segunda, titular, entrar } = await preparar(t);
    if (seccion === 'segunda') {
      post.parents = [segunda];
      tarea.parents = [segunda];
    }
    const p = await entrar(titular);
    await p.waitForSelector('[data-file="' + archivo + '"]', { state: 'attached' });
    await p.click('[data-deliver="entregada"]');
    await p.click('#ask .primary');
    await p.waitForFunction(() => /Entregada\.|ha cambiado/i.test(document.querySelector('#toast:popover-open')?.textContent || ''));
    const marcas = [...d.archivos.values()].filter(f => f.parents.includes(carpeta.id) && f.appProperties.deleTipo === 'estado');
    assert.deepEqual(marcas.map(f => f.appProperties.estado), ['entregada']);
    sinErrores(p);
  });
}

test('añadir material y otra persona conserva la carpeta de la segunda sección', { skip: !hayFuente }, async t => {
  const { d, tarea, carpeta, post, segunda, coordina, titular, entrar } = await preparar(t);
  tarea.parents = [segunda];
  post.parents = [segunda];
  const otra = d.archivos.get(d.ids.raiz).permisos.find(x => x.role === 'reader' && x.email !== titular &&
    d.rol(d.archivos.get(d.ids.comu), x.email) === 'reader').email;
  const c = await entrar(coordina);
  await c.click('#task [data-options]');
  await c.click('#commands [data-edit]');
  await c.setInputFiles('#materialInput', { name: 'Temario.txt', mimeType: 'text/plain', buffer: Buffer.from('Tema de prueba') });
  await c.click('#assignOpen');
  await c.check('.pickList input[value="' + otra + '"]');
  await c.click('#assignPanel .primary');
  await c.uncheck('[name=notify]');
  await c.click('#entry [type=submit]');
  await aviso(c, 'Tarea asignada');
  const material = [...d.archivos.values()].find(f => f.name === 'Temario.txt');
  assert.equal(d.archivos.get(material.parents[0]).parents[0], segunda);
  const { tareas, carpetas } = personales(d, titulo);
  assert.deepEqual(tareas.map(f => f.id), [tarea.id]);
  assert.ok(carpetas.some(f => f.id === carpeta.id));
  assert.ok(carpetas.some(f => f.appProperties.persona === otra && f.parents[0] === tarea.id));
  sinErrores(c);
});
