// Las dos sesiones de una persona pueden tener abierto el mismo trabajo.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, aviso, nuevaTarea, personales, sinErrores } from './ayuda.mjs';

let m, d, titular, coordina, tarea, carpeta;
before(async () => {
  if (!hayFuente) return;
  m = await montar();
  d = m.drive;
  const area = d.archivos.get(d.ids.comu);
  coordina = area.permisos.find(x => x.role === 'writer').email;
  titular = d.archivos.get(d.ids.raiz).permisos.find(x => x.role === 'reader' && d.rol(area, x.email) === 'reader').email;
  const c = await m.entrar(coordina);
  const titulo = 'Preparar el aula';
  await abrirArea(c, 'comu', 'Tareas');
  await nuevaTarea(c, { titulo, gente: [titular], avisar: false });
  await aviso(c, 'Tarea asignada');
  ({ carpetas: [carpeta], tareas: [tarea] } = personales(d, titulo));
  sinErrores(c);
  await c.context().close();
});
after(() => m?.cerrar());

function registrar(estado) {
  d.crear(estado === 'devuelta' ? coordina : titular, 'Estado de la entrega.json', carpeta.id, {
    mimeType: 'application/json', contenido: Buffer.from(JSON.stringify({ estado })),
    appProperties: { deleTipo: 'estado', deleCurso: d.ids.curso, persona: titular, estado, post: carpeta.appProperties.post }
  });
}
const historial = () => [...d.archivos.values()].filter(f => f.parents.includes(carpeta.id) && f.appProperties.estado).map(f => f.appProperties.estado);
const adjuntar = () => d.crear(titular, 'Lista.txt', carpeta.id, {
  mimeType: 'text/plain', contenido: Buffer.from('Versión revisada')
});

async function abrir(t, anular = false, conArchivo = false) {
  const ids = new Set(d.archivos.keys()), padres = tarea.parents;
  if (anular) registrar('entregada');
  if (conArchivo) adjuntar();
  const a = await m.entrar(titular, { hash: '#tarea=' + carpeta.appProperties.post });
  t.after(async () => {
    await a.context().close();
    tarea.parents = padres;
    carpeta.limitada = true;
    for (const id of d.archivos.keys()) if (!ids.has(id)) d.archivos.delete(id);
  });
  a.setDefaultTimeout(15000);
  if (conArchivo) await a.waitForSelector('.panel [data-file]');
  await a.click('[data-deliver="' + (anular ? 'anulada' : 'entregada') + '"]');
  await a.waitForSelector('#ask[open]');
  return a;
}

for (const cambio of ['tarea movida', 'carpeta sin limitar', 'entrega posterior', 'devolución posterior', 'otra entrega tras anular']) {
  test('el estado se vuelve a revisar al confirmar: ' + cambio, { skip: !hayFuente }, async t => {
    const anular = ['devolución posterior', 'otra entrega tras anular'].includes(cambio);
    const a = await abrir(t, anular);
    if (cambio === 'tarea movida') tarea.parents = [d.crear(coordina, 'Archivo', null)];
    if (cambio === 'carpeta sin limitar') carpeta.limitada = false;
    if (cambio === 'entrega posterior') registrar('entregada');
    if (cambio === 'devolución posterior') registrar('devuelta');
    if (cambio === 'otra entrega tras anular') {
      registrar('anulada');
      registrar('entregada');
    }
    const antes = historial();
    await a.click('#ask .primary');
    await a.waitForFunction(() => {
      const texto = document.querySelector('#toast:popover-open')?.textContent || '';
      return /Entregada\.|Entrega anulada|ha cambiado/i.test(texto);
    });
    assert.deepEqual(historial(), antes);
    sinErrores(a);
  });
}

test('la marca provisional se ve al confirmar aunque la lista se haya actualizado', { skip: !hayFuente }, async t => {
  const a = await abrir(t);
  for (let i = 0; i < 2; i++) {
    const leido = a.waitForResponse(r => new URL(r.url()).searchParams.get('q')?.includes('deleCurso'));
    await a.evaluate(() => dispatchEvent(new Event('focus')));
    await leido;
  }
  await a.evaluate(() => {
    const pedir = window.fetch;
    window.fetch = async (...args) => {
      if (args[1]?.method === 'POST' && String(args[0]).includes('/upload/drive/') && !window.seguirEntrega)
        await new Promise(resolve => { window.seguirEntrega = resolve; });
      return pedir(...args);
    };
  });
  await a.click('#ask .primary');
  await a.waitForFunction(() => !!window.seguirEntrega);
  const inmediato = await a.isVisible('.panel .state.done');
  await a.evaluate(() => window.seguirEntrega());
  await aviso(a, 'Entregada.');
  assert.ok(inmediato, 'Se tiene que ver mientras Drive confirma');
  await a.click('[data-deliver="anulada"]');
  await a.click('#ask .primary');
  await aviso(a, 'Entrega anulada.');
  assert.deepEqual(historial(), ['entregada', 'anulada']);
  sinErrores(a);
});

for (const cambio of ['añadido', 'sustituido', 'editado por su dueño', 'sin cambios', 'editado al anular']) {
  test('el archivo que se confirma coincide con el revisado: ' + cambio, { skip: !hayFuente }, async t => {
    const anular = cambio === 'editado al anular';
    const a = await abrir(t, anular, cambio !== 'añadido');
    const id = cambio === 'añadido' ? null : await a.getAttribute('.panel [data-file]', 'data-file');
    if (cambio === 'sustituido') d.archivos.get(id).trashed = true;
    if (cambio === 'añadido' || cambio === 'sustituido') adjuntar();
    if (cambio === 'editado por su dueño' || anular) d.tocar(d.archivos.get(id));
    await a.click('#ask .primary');
    await a.waitForFunction(() => /Entregada\.|Entrega anulada|ha cambiado/i.test(document.querySelector('#toast:popover-open')?.textContent || ''));
    assert.deepEqual(historial(), anular ? ['entregada', 'anulada'] : ['sin cambios', 'editado por su dueño'].includes(cambio) ? ['entregada'] : []);
    sinErrores(a);
  });
}


// El archivo del enunciado y la carpeta de entregas son independientes en Drive.
for (const accion of ['cerrar', 'retirar']) for (const directa of [true, false]) {
  test('al ' + accion + ' la tarea mientras se confirma no se entrega (' + (directa ? 'original' : 'versión interna') + ')', { skip: !hayFuente }, async t => {
    const id = carpeta.appProperties.post;
    const original = d.archivos.get(id);
    const copia = { ...original, appProperties: { ...original.appProperties }, app: new Set(original.app) };
    t.after(() => d.archivos.set(id, copia));
    if (!directa) original.app.delete(coordina);
    const c = await m.entrar(coordina, { hash: '#tarea=' + id });
    t.after(() => c.context().close());
    await c.click('#task [data-options]');
    const a = await abrir(t);
    const cerrar = accion === 'cerrar';
    await c.click(cerrar ? '#commands [data-toggle]' : '#commands [data-bin]');
    await aviso(c, cerrar ? 'Tarea cerrada' : 'En la papelera');
    assert.equal(original.version !== copia.version, directa);
    await a.click('#ask .primary');
    await a.waitForFunction(() => /Entregada\.|ha cambiado/i.test(document.querySelector('#toast:popover-open')?.textContent || ''));
    assert.deepEqual(historial(), []);
    sinErrores(a, c);
  });
}


test('abrir el enunciado sin editarlo no impide entregar', { skip: !hayFuente }, async t => {
  const post = d.archivos.get(carpeta.appProperties.post);
  const a = await abrir(t);
  const version = post.version;
  t.after(() => { post.version = version; });
  post.version++;
  await a.click('#ask .primary');
  await aviso(a, 'Entregada.');
  assert.deepEqual(historial(), ['entregada']);
  sinErrores(a);
});

test('la versión interna que se ha revisado admite entregas', { skip: !hayFuente }, async t => {
  const id = carpeta.appProperties.post;
  const post = d.archivos.get(id);
  const internos = d.crear(coordina, 'Archivos internos', post.parents[0], { appProperties: { intranetData: 'v1' } });
  const revisar = 'Preparar la visita';
  const cambio = d.crear(coordina, 'Edición.txt', internos, {
    mimeType: 'text/plain', contenido: Buffer.from(post.contenido.toString().replace('Preparar el aula', revisar)),
    appProperties: { deleEdit: '1', post: id, postVersion: String(post.version) }
  });
  t.after(() => { d.archivos.delete(cambio); d.archivos.delete(internos); });
  const a = await abrir(t);
  assert.equal(await a.innerText('#task h1'), revisar);
  await a.click('#ask .primary');
  await aviso(a, 'Entregada.');
  assert.deepEqual(historial(), ['entregada']);
  sinErrores(a);
});

// Con una red lenta el tablón puede leer la nueva tarea antes de que
// termine la comprobación de la entrega que acabamos de confirmar.
for (const momento of ['antes de consultar', 'con la respuesta en camino']) {
  test('cambiar el enunciado ' + momento + ' no confirma la entrega anterior', { skip: !hayFuente }, async t => {
    const post = d.archivos.get(carpeta.appProperties.post);
    const copia = { ...post };
    t.after(() => d.archivos.set(post.id, copia));
    const a = await abrir(t, false, true);
    const correccion = 'Preparar el aula nueva';
    const cambiar = () => {
      post.contenido = Buffer.from(post.contenido.toString().replace('Preparar el aula', correccion));
      d.tocar(post);
    };
    await a.evaluate(id => {
      const pedir = window.fetch;
      window.fetch = async (...args) => {
        const respuesta = await pedir(...args);
        const q = new URL(respuesta.url).searchParams.get('q');
        if (q?.includes(id) && q.includes('deleItem') && !window.continuarEntrega)
          await new Promise(resolve => { window.continuarEntrega = resolve; });
        return respuesta;
      };
    }, carpeta.id);
    if (momento === 'antes de consultar') cambiar();
    await a.click('#ask .primary');
    await a.waitForFunction(() => window.continuarEntrega);
    if (momento !== 'antes de consultar') cambiar();
    await a.waitForSelector('#task h1:has-text("' + correccion + '")');
    await a.evaluate(() => window.continuarEntrega());
    await a.waitForFunction(() => /Entregada\.|ha cambiado/i.test(document.querySelector('#toast:popover-open')?.textContent || ''));
    assert.deepEqual(historial(), []);
    assert.match(await a.locator('#toast').textContent(), /ha cambiado/);
    sinErrores(a);
  });
}
