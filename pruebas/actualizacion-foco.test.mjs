// Al recuperar el foco puede seguir pendiente una lectura anterior de los permisos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, sinErrores } from './ayuda.mjs';

async function abrir(t) {
  let id;
  const m = await montar({ preparar(d) {
    id = d.crear('direccion@example.com', 'Orden.txt', d.ids.comu, {
      mimeType: 'text/plain', contenido: Buffer.from('Orden de intervención')
    });
  } });
  t.after(() => m.cerrar());
  const p = await m.entrar('coordina@example.com', { ancho: 390, alto: 844, movil: true });
  await abrirArea(p, 'comu', 'Archivos');
  await p.click('.fileOpen:has-text("Orden.txt")');
  await p.waitForSelector('#media pre');
  await p.evaluate(id => {
    const pedir = window.fetch;
    window.consultas = 0;
    window.fetch = async (...args) => {
      const respuesta = await pedir(...args);
      const url = new URL(respuesta.url);
      if (url.pathname.endsWith('/' + id) && url.searchParams.get('fields')?.includes('canDownload')) {
        window.consultas++;
        if (window.consultas === 1) await new Promise(resolve => { window.continuar = resolve; });
      }
      return respuesta;
    };
    dispatchEvent(new Event('focus'));
  }, id);
  await p.waitForFunction(() => !!window.continuar);
  return { p, retirar() {
    const archivo = m.drive.archivos.get(id);
    archivo.trashed = true;
    m.drive.tocar(archivo);
  } };
}

for (const [evento, espera] of [['focus', 0], ['online', 400], ['visibilitychange', 400]]) {
  test('volver con ' + evento + ' durante una consulta pendiente no retrasa la retirada del archivo', { skip: !hayFuente }, async t => {
    const { p, retirar } = await abrir(t);
    retirar();
    await p.evaluate(evento => {
      (evento === 'visibilitychange' ? document : window).dispatchEvent(new Event(evento));
    }, evento);
    if (espera) await p.waitForTimeout(espera);
    assert.equal(await p.evaluate(() => window.consultas), 1);
    await p.evaluate(() => window.continuar());
    await p.waitForSelector('#fileViewer', { state: 'hidden', timeout: 5000 });
    assert.equal(await p.textContent('#fileViewer h2'), '');
    assert.equal(await p.evaluate(() => window.consultas), 2);
    sinErrores(p);
  });
}

test('al reanudar con varios avisos de foco y conexión se hace una sola consulta pendiente', { skip: !hayFuente }, async t => {
  const { p } = await abrir(t);
  await p.evaluate(() => {
    for (let i = 0; i < 5; i++) {
      dispatchEvent(new Event('focus'));
      dispatchEvent(new Event('online'));
      document.dispatchEvent(new Event('visibilitychange'));
    }
    window.continuar();
  });
  await p.waitForFunction(() => window.consultas >= 2, null, { timeout: 5000 });
  await p.waitForTimeout(550);
  assert.equal(await p.evaluate(() => window.consultas), 2);
  assert.equal(await p.textContent('#media pre'), 'Orden de intervención');
  sinErrores(p);
});
