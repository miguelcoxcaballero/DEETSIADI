// Reutilizar publicaciones entre áreas con permisos de copia distintos. Solo Drive simulado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, seguro, aviso, sinErrores } from './ayuda.mjs';

const cuenta = 'direccion@example.com', origen = 'coordina@example.com';
async function reutilizar(t, modo) {
  let id;
  const nombre = 'Material.pdf';
  const m = await montar({ preparar: d => {
    id = d.crear(origen, nombre, d.ids.comu, {
      mimeType: 'application/pdf', contenido: Buffer.from('material de ejemplo')
    });
  } });
  t.after(() => m.cerrar());
  const d = m.drive;
  const p = await seguro(await m.entrar(cuenta));
  await abrirArea(p, 'comu');
  await p.click('.announce');
  await p.fill('[name=title]', 'Preparar la jornada');
  await p.click('[data-add=intranet]');
  await p.click('#entries button:has-text("Material.pdf")');
  await p.click('#entry [type=submit]');
  await p.click('.notice:has-text("Material.pdf") [data-options]');
  await p.click('#commands button:has-text("Reutilizar")');
  await p.selectOption('[name=area]', 'depo');

  let descargas = 0, solicitudes = 0;
  const atender = d.atender.bind(d);
  const origenArchivo = d.archivos.get(id);
  if (modo === 'respuesta perdida' || modo === 'directa') origenArchivo.app.add(cuenta);
  d.atender = peticion => {
    const url = new URL(peticion.url);
    const archivo = url.pathname.endsWith('/files/' + id);
    const copia = peticion.method === 'POST' && url.pathname.endsWith('/files/' + id + '/copy');
    const descarga = archivo && url.searchParams.get('alt') === 'media';
    if (descarga) descargas++;
    if (copia) {
      solicitudes++;
      if (modo === 'denegada') throw Object.assign(Error('No se puede copiar'), { status: 403, reason: 'cannotCopyFile' });
    }
    const datos = atender(peticion);
    if (copia && modo === 'respuesta perdida') throw Object.assign(Error('Sin respuesta'), { status: 503, reason: 'backendError' });
    if (archivo && !descarga && peticion.method === 'GET') {
      if (modo === 'sin copia') datos.capabilities.canCopy = false;
      if (modo === 'sin descarga') datos.capabilities.canDownload = false;
      if (modo === 'sin confirmar') delete datos.capabilities.canCopy;
      if (modo === 'papelera') datos.trashed = true;
    }
    return datos;
  };
  await p.click('#entry [type=submit]');
  await p.waitForSelector('#editor', { state: 'hidden' });
  assert.equal(solicitudes, 1);
  const copias = [...d.archivos.values()].filter(f => f.name === nombre && !f.trashed && f.id !== id);
  return { p, descargas, copias, origenArchivo };
}

for (const modo of ['denegada', 'sin copia', 'sin descarga', 'sin confirmar', 'papelera', 'respuesta perdida']) {
  test('reutilizar respeta los permisos y evita una segunda subida (' + modo + ')', { skip: !hayFuente }, async t => {
    const { p, descargas, copias, origenArchivo } = await reutilizar(t, modo);
    assert.equal(descargas, 0);
    assert.equal(copias.length, modo === 'respuesta perdida' ? 1 : 0);
    assert.equal(origenArchivo.trashed, false);
    await aviso(p, 'No se ha podido copiar «Material.pdf»');
    sinErrores(p);
  });
}

for (const modo of ['directa', 'desde archivo de otra cuenta']) {
  test('se conserva una única copia permitida (' + modo + ')', { skip: !hayFuente }, async t => {
    const { p, descargas, copias, origenArchivo } = await reutilizar(t, modo);
    assert.equal(descargas, modo === 'directa' ? 0 : 1);
    assert.equal(copias.length, 1);
    assert.deepEqual(copias[0].contenido, origenArchivo.contenido);
    assert.notEqual(copias[0].parents[0], origenArchivo.parents[0]);
    sinErrores(p);
  });
}
