// La respuesta de Drive llega entre apoyar el dedo en un botón y levantarlo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, sinErrores } from './ayuda.mjs';

async function abrir(t, titulo, opciones) {
  let id, coordina;
  const m = await montar({ preparar(d) {
    coordina = d.archivos.get(d.ids.comu).permisos.find(x => x.role === 'writer').email;
    id = d.crear(coordina, titulo, d.ids.comu, titulo.endsWith('.pdf')
      ? { mimeType: 'application/pdf', contenido: Buffer.from('%PDF-1.4') }
      : { mimeType: 'text/plain', contenido: Buffer.from('Presupuesto y acta de la reunión.\n'.repeat(140)) });
  } });
  t.after(() => m.cerrar());
  const p = await m.entrar(coordina, opciones);
  p.setDefaultTimeout(15000);
  await abrirArea(p, 'comu', 'Archivos');
  await p.evaluate(id => {
    const pedir = window.fetch;
    window.fetch = async (...args) => {
      const respuesta = await pedir(...args);
      const url = new URL(respuesta.url);
      if (!window.soltar && url.pathname.endsWith('/' + id) && url.searchParams.get('alt') === 'media') {
        await new Promise(resolve => { window.soltar = resolve; });
      }
      return respuesta;
    };
  }, id);
  await p.locator('.fileRow').filter({ hasText: titulo }).first().locator('.fileOpen').click();
  await p.waitForFunction(() => !!window.soltar);
  return p;
}

for (const [titulo, opciones, cerrar] of [
  ['Presupuesto.pdf', { ancho: 1280, alto: 800 }, false],
  ['Acta.txt', { ancho: 1440, alto: 900 }, false],
  ['Acuerdos.txt', { ancho: 390, alto: 844, movil: true }, true],
  ['Presupuesto de la actividad de bienvenida al curso.txt', { ancho: 568, alto: 320, movil: true }, true],
]) {
  const accion = cerrar ? 'Cerrar' : 'Descargar';
  test(accion + ' sigue bajo el dedo al cargar ' + titulo, { skip: !hayFuente }, async t => {
    const p = await abrir(t, titulo, opciones);
    const boton = p.locator(cerrar ? '#fileViewer .close' : '#saveFile');
    const sitio = await boton.boundingBox();
    const x = sitio.x + sitio.width / 2, y = sitio.y + sitio.height / 2;
    assert.ok(y > 0 && y < opciones.alto);
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.evaluate(() => window.soltar());
    await p.waitForSelector(titulo.endsWith('.pdf') ? '#media iframe' : '#media pre');
    const final = await boton.boundingBox();
    const sigue = await boton.evaluate((b, punto) => b.contains(document.elementFromPoint(...punto)), [x, y]);
    assert.ok(sigue, 'El botón se ha movido de ' + sitio.y + ' a ' + final.y);
    const fin = cerrar ? p.waitForSelector('#fileViewer[open]', { state: 'detached' })
      : p.waitForEvent('download', d => d.suggestedFilename() === titulo);
    await p.mouse.up();
    await fin;
    sinErrores(p);
  });
}
test('el nombre largo no tapa las acciones y el texto se puede leer hasta el final al girar', { skip: !hayFuente }, async t => {
  const titulo = 'Acta de la reunión de coordinación de '.repeat(5) + 'septiembre.txt';
  const p = await abrir(t, titulo, { ancho: 390, alto: 844, movil: true });
  await p.evaluate(() => window.soltar());
  await p.waitForSelector('#media pre');
  assert.equal(await p.textContent('#fileViewer h2'), titulo);
  for (const [width, height] of [[390, 844], [568, 320], [320, 224], [1280, 800], [1920, 1080], [2560, 1440], [3840, 2160]]) {
    await p.setViewportSize({ width, height });
    await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const vista = await p.locator('#fileViewer').evaluate(d => {
      const texto = d.querySelector('pre'), medio = d.querySelector('#media');
      medio.scrollTop = medio.scrollHeight;
      const visibles = [...d.querySelectorAll('.close,#openFile,#saveFile')].every(b => {
        const r = b.getBoundingClientRect();
        return r.bottom <= innerHeight && r.y >= 0 && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      });
      return [visibles, medio.scrollWidth <= medio.clientWidth, texto.getBoundingClientRect().bottom <= medio.getBoundingClientRect().bottom + 1];
    });
    assert.deepEqual(vista, [true, true, true], width + ' × ' + height);
  }
  sinErrores(p);
});
