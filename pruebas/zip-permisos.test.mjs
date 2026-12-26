// Al salir del visor se debe soltar el documento, también si ha cambiado el permiso de Drive.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, aviso, seguro, sinErrores } from './ayuda.mjs';

const curso = readFileSync(new URL('./muestras/Curso.zip', import.meta.url));
const abrir = (p, nombre) => p.click('#zip .fileOpen:has(strong:text-is("' + nombre + '"))');
const atras = p => p.click('#zip .zipBack');
async function preparar(t) {
  const m = await montar({ preparar(d) {
    d.crear('direccion@example.com', 'Cuaderno.txt', d.ids.comu, { mimeType: 'text/plain', contenido: Buffer.from('Ejemplo') });
    d.crear('direccion@example.com', 'Curso.zip', d.ids.comu, { mimeType: 'application/zip', contenido: curso });
  } });
  t.after(() => m.cerrar());
  const p = await seguro(await m.entrar('coordina@example.com', { ancho: 390, alto: 844, movil: true }));
  await abrirArea(p, 'comu', 'Archivos');
  await p.click('.fileOpen:has-text("Curso.zip")');
  await p.waitForSelector('#zip .fileRow');
  const retirar = async (nombre = 'Curso.zip') => {
    const original = m.drive.vista.bind(m.drive);
    m.drive.vista = (archivo, cuenta) => {
      const datos = original(archivo, cuenta);
      if (archivo.name === nombre) datos.capabilities.canDownload = false;
      return datos;
    };
    await p.evaluate(() => window.dispatchEvent(new Event('focus')));
    await aviso(p, 'Archivo no disponible');
    await p.waitForSelector('#zip *, #fileViewer[open]', { state: 'detached' });
  };
  return { p, retirar, d: m.drive };
}

async function escuchar(p) {
  await p.evaluate(() => {
    const alta = window.addEventListener, baja = window.removeEventListener, activos = new Set();
    window.cuantos = () => activos.size;
    window.addEventListener = function (tipo, fn, opciones) {
      if (tipo === 'message') {
        activos.add(fn);
        opciones?.signal?.addEventListener('abort', () => activos.delete(fn));
      }
      return alta.call(this, tipo, fn, opciones);
    };
    window.removeEventListener = function (tipo, fn, opciones) {
      if (tipo === 'message') activos.delete(fn);
      return baja.call(this, tipo, fn, opciones);
    };
  });
}
async function liberado(p) {
  assert.equal(await p.evaluate(() => window.cuantos()), 0, 'quedó una escucha del documento cerrado');
  assert.equal(await p.evaluate(() => typeof document.querySelector('#zip').stepFile === 'function'), false,
    'la navegación sigue reteniendo el índice del zip');
  sinErrores(p);
}

test('al perder la descarga de Drive se sueltan el documento abierto y la navegación del zip', { skip: !hayFuente }, async t => {
  const { p, retirar } = await preparar(t);
  await escuchar(p);
  await abrir(p, 'Documentos');
  await abrir(p, 'acta.docx');
  await p.waitForSelector('.zipStage iframe:not(.drawing)', { timeout: 20000 });
  await retirar();
  await liberado(p);
});

test('salir del PowerPoint y de un documento dañado suelta el visor sin esperar a otro mensaje', { skip: !hayFuente }, async t => {
  const { p } = await preparar(t);
  await escuchar(p);
  await abrir(p, 'Documentos');
  await abrir(p, 'charla.pptx');
  await p.waitForSelector('.zipStage iframe:not(.drawing)', { timeout: 20000 });
  await atras(p);
  await p.waitForSelector('#zip .fileRow');
  await liberado(p);
  await atras(p);
  await abrir(p, 'roto.docx');
  await p.waitForSelector('.zipEmpty:has-text("No se pudo abrir")');
  await atras(p);
  await p.waitForSelector('#zip .fileRow');
  await liberado(p);
  await atras(p);
  await p.waitForSelector('#zip *', { state: 'detached' });
  await liberado(p);
});

test('filtrar fotos o pasar a lista libera las miniaturas anteriores sin cerrar la carpeta', { skip: !hayFuente }, async t => {
  const { p } = await preparar(t);
  await p.evaluate(() => {
    const alta = URL.createObjectURL, baja = URL.revokeObjectURL, fotos = new Set();
    window.miniaturas = () => fotos.size;
    URL.createObjectURL = function (objeto) {
      const url = alta.call(this, objeto);
      if (objeto.type.startsWith('image/')) fotos.add(url);
      return url;
    };
    URL.revokeObjectURL = function (url) { fotos.delete(url); return baja.call(this, url); };
  });
  await abrir(p, 'Medios');
  await p.click('#zip [data-look=grid]');
  for (const filtro of ['foto.png', 'foto.jpg', 'foto.png']) {
    await p.fill('#zip .findFile', filtro);
    await p.waitForSelector('#zip .fileRow:has-text("' + filtro + '") .thumb img');
    assert.equal(await p.evaluate(() => window.miniaturas()), 1);
  }
  await p.click('#zip [data-look=list]');
  assert.equal(await p.evaluate(() => window.miniaturas()), 0);
  sinErrores(p);
});

for (const revocar of [true, false]) {
  test('descarga en curso al ' + (revocar ? 'perder el permiso de Drive' : 'volver a la carpeta con permiso'), { skip: !hayFuente }, async t => {
    const { p, retirar } = await preparar(t);
    await abrir(p, 'Documentos');
    await abrir(p, 'acta.docx');
    await p.waitForSelector('.zipStage iframe:not(.drawing)', { timeout: 20000 });
    // Pausar solo el flujo local de descompresión. Las dos respuestas de Drive son válidas.
    await p.evaluate(() => {
      window.descargas = [];
      const pulsar = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () {
        if (this.download) window.descargas.push(this.download);
        else pulsar.call(this);
      };
      const leer = Blob.prototype.stream;
      Blob.prototype.stream = function () {
        Blob.prototype.stream = leer;
        return leer.call(this).pipeThrough(new TransformStream({
          async transform(datos, flujo) {
            if (!window.seguir) await new Promise(resolve => { window.seguir = resolve; });
            flujo.enqueue(datos);
          },
          flush() { window.terminada = true; }
        }));
      };
    });
    await p.click('#zipDownload');
    await p.waitForFunction(() => !!window.seguir);
    if (revocar) await retirar();
    else { await atras(p); await p.waitForSelector('#zip .fileRow'); }
    await p.evaluate(() => window.seguir());
    await p.waitForFunction(() => window.terminada);
    if (!revocar) await p.waitForFunction(() => window.descargas.length);
    else await p.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
    assert.deepEqual(await p.evaluate(() => window.descargas), revocar ? [] : ['acta.docx']);
    sinErrores(p);
  });
}

for (const nombre of ['Curso.zip', 'Cuaderno.txt']) {
  test('el archivo completo no se guarda tras confirmar la pérdida de acceso a ' + nombre, { skip: !hayFuente }, async t => {
    const { p, retirar } = await preparar(t);
    const zip = nombre.endsWith('.zip');
    if (!zip) {
      await atras(p);
      await p.click('.fileOpen:has-text("Cuaderno.txt")');
      await p.waitForSelector('#media pre');
    }
    await p.evaluate(() => {
      window.descargas = [];
      const pulsar = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () {
        if (this.download) window.descargas.push(this.download);
        else pulsar.call(this);
      };
      const leer = Response.prototype.blob;
      Response.prototype.blob = async function () {
        const datos = await leer.call(this);
        if (this.url.includes('alt=media')) {
          Response.prototype.blob = leer;
          await new Promise(resolve => { window.seguir = resolve; });
        }
        return datos;
      };
    });
    await p.click(zip ? '#zip .zipSave' : '#saveFile');
    await p.waitForFunction(() => !!window.seguir);
    await retirar(nombre);
    await p.evaluate(() => { window.seguir(); return new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))); });
    assert.deepEqual(await p.evaluate(() => window.descargas), []);
    sinErrores(p);
  });
}

test('el PDF móvil de Archivos también suelta su visor al cerrar', { skip: !hayFuente }, async t => {
  const { p, d } = await preparar(t);
  await abrir(p, 'Documentos');
  const baja = p.waitForEvent('download');
  await p.click('#zip [aria-label="Descargar acta.pdf"]');
  const contenido = readFileSync(await (await baja).path());
  await atras(p);
  await atras(p);
  await p.waitForSelector('#zip *', { state: 'detached' });
  d.crear('direccion@example.com', 'Informe.pdf', d.ids.comu, { mimeType: 'application/pdf', contenido });
  await p.evaluate(() => window.dispatchEvent(new Event('focus')));
  await escuchar(p);
  await p.click('.fileOpen:has-text("Informe.pdf")');
  await p.waitForSelector('#media iframe:not(.drawing)', { timeout: 20000 });
  await p.click('#fileViewer .close');
  await p.waitForSelector('#media *', { state: 'detached' });
  await liberado(p);
});

test('al volver antes de conocer la duración del vídeo se suelta la dirección temporal', { skip: !hayFuente }, async t => {
  const { p } = await preparar(t);
  await abrir(p, 'Medios');
  await p.evaluate(() => {
    const alta = URL.createObjectURL, baja = URL.revokeObjectURL;
    URL.createObjectURL = function (objeto) {
      const url = alta.call(this, objeto);
      if (objeto.type.startsWith('video/')) window.videoPendiente = url;
      return url;
    };
    URL.revokeObjectURL = function (url) {
      if (url === window.videoPendiente) window.videoPendiente = null;
      return baja.call(this, url);
    };
    for (const evento of ['loadedmetadata', 'error']) {
      document.addEventListener(evento, e => {
        if (e.target.tagName === 'VIDEO') e.stopImmediatePropagation();
      }, true);
    }
  });
  await abrir(p, 'v.webm');
  await p.waitForSelector('.zipStage video');
  assert.match(await p.evaluate(() => window.videoPendiente), /^blob:/);
  await atras(p);
  await p.waitForSelector('#zip .fileRow');
  assert.equal(await p.evaluate(() => window.videoPendiente), null);
  sinErrores(p);
});
