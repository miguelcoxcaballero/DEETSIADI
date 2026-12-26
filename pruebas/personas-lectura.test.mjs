import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { seguro, abrirArea, crear, sinErrores } from './ayuda.mjs';

async function escenario(t, contenido, seccion = 'Personas') {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, area = d.archivos.get(d.ids.comu);
  const coordina = area.permisos.find(x => x.role === 'writer').email;
  const [persona, otra] = [...d.efectivos(area)].filter(([, p]) => p.role === 'reader').map(([email]) => email);
  const internos = d.crear(coordina, 'Archivos internos', area.id, { appProperties: { intranetData: 'v1' } });
  const id = d.crear(coordina, 'Personas.json', internos, {
    mimeType: 'application/json', contenido: Buffer.from(contenido), app: new Set([coordina]),
    appProperties: { deleTipo: 'personas', deleCurso: d.ids.curso, area: 'comu' }
  });
  const archivo = d.archivos.get(id);
  const p = await seguro(await m.entrar(coordina));
  await abrirArea(p, 'comu', seccion);
  const intacta = () => {
    assert.equal(archivo.contenido.toString(), contenido);
    assert.deepEqual([...d.archivos.values()].filter(f => f.appProperties?.deleTipo === 'personas').map(f => f.id), [id]);
    assert.equal(d.correos.length, 0);
    sinErrores(p);
  };
  return { p, d, persona, otra, archivo, intacta };
}

for (const [caso, contenido] of [
  ['se corta el documento', '{"v":1,"auto":false,"members":['],
  ['faltan los miembros', '{"v":1,"auto":false,"leaders":[]}'],
  ['se rompe una fila', '{"v":1,"auto":false,"members":[null],"leaders":[]}'],
  ['llega una versión desconocida', '{"v":2,"members":[],"leaders":[]}']
]) {
  test('si ' + caso + ', Personas no reemplaza la selección por los lectores de Drive', { skip: !hayFuente }, async t => {
    const { p, d, persona, otra, archivo, intacta } = await escenario(t, contenido);
    await p.waitForSelector('#people :is(.person,[data-people=retry])');
    assert.equal(await p.locator('#people .person').count(), 0);
    await p.waitForSelector('#people [data-people=retry]');
    intacta();
    archivo.contenido = Buffer.from(JSON.stringify({ v: 1, auto: false, leaders: [], members: [{ email: persona }] }));
    d.tocar(archivo);
    // La comprobación periódica puede haber recuperado ya la lista y retirado el botón.
    await p.evaluate(() => document.querySelector('#people [data-people=retry]')?.click());
    await p.waitForSelector('#people .person');
    assert.equal(await p.locator('#people [data-pick="' + persona + '"]').count(), 1);
    assert.equal(await p.locator('#people [data-pick="' + otra + '"]').count(), 0);
    sinErrores(p);
  });
}

test('el selector de destinatarios de una tarea tampoco reconstruye una lista ilegible', { skip: !hayFuente }, async t => {
  const { p, intacta } = await escenario(t, '{', 'Tareas');
  await crear(p);
  await p.click('#composer [data-new=Tarea]');
  await p.click('#assignOpen');
  await p.waitForFunction(() => {
    const lista = document.querySelector('#assignPanel .pickList');
    return lista && (lista.querySelector('input') || /lista|personas\.json/i.test(lista.textContent));
  });
  assert.equal(await p.locator('#assignPanel .pickList input').count(), 0);
  assert.match(await p.locator('#assignPanel .pickList').innerText(), /lista|personas\.json/i);
  intacta();
});

test('una lista manual vacía sigue vacía aunque no tenga el campo de coordinación', { skip: !hayFuente }, async t => {
  const { p } = await escenario(t, '{"members":[]}');
  await p.waitForSelector('#people .person');
  assert.equal(await p.locator('#people [data-pick]').count(), 0);
  assert.equal(await p.locator('#people [data-people=retry]').count(), 0);
  sinErrores(p);
});

test('si cambia el archivo con la pantalla abierta, se detiene la edición hasta leer una lista válida', { skip: !hayFuente }, async t => {
  const { p, d, archivo } = await escenario(t, '{"auto":false,"members":[],"leaders":[]}');
  await p.waitForSelector('#people .person');
  // La primera apertura sincroniza los nombres de quienes coordinan el área.
  await p.waitForFunction(() => performance.getEntriesByType('resource').some(e => e.name.includes('/upload/drive/')));
  const guardada = archivo.contenido;
  archivo.contenido = Buffer.from('{');
  d.tocar(archivo);
  await p.evaluate(() => dispatchEvent(new Event('focus')));
  await p.waitForSelector('#people [data-people=retry]');
  assert.equal(await p.locator('#people [data-people=invite]').count(), 0);
  assert.equal(archivo.contenido.toString(), '{');
  archivo.contenido = guardada;
  d.tocar(archivo);
  // Con la pestaña abierta, se recupera sin tener que pulsar un botón que puede haber desaparecido.
  await p.waitForSelector('#people .person');
  assert.equal(await p.locator('#people [data-people=retry]').count(), 0);
  assert.ok(await p.locator('#people [data-people=invite]').count());
  assert.equal(await p.locator('#people [data-pick]').count(), 0);
  assert.deepEqual(archivo.contenido, guardada);
  sinErrores(p);
});
