// Se concede de nuevo la lectura mientras aún se prepara una descarga del permiso anterior.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, aviso, sinErrores } from './ayuda.mjs';

const curso = readFileSync(new URL('./muestras/Curso.zip', import.meta.url));
async function preparar(t, nombre) {
  let id, concedido = true;
  const m = await montar({ preparar(d) {
    id = d.crear('direccion@example.com', nombre, d.ids.comu, nombre.endsWith('.zip') ?
      { mimeType: 'application/zip', contenido: curso } : { mimeType: 'text/plain', contenido: Buffer.from('Versión anterior') });
  } });
  t.after(() => m.cerrar());
  const d = m.drive, original = d.vista.bind(d), archivo = d.archivos.get(id);
  d.vista = (f, email) => {
    const datos = original(f, email);
    if (f.id === id && !concedido) datos.capabilities.canDownload = false;
    return datos;
  };
  const p = await m.entrar('coordina@example.com', { ancho: 390, alto: 844, movil: true });
  p.setDefaultTimeout(16000);
  await abrirArea(p, 'comu', 'Archivos');
  const fila = p.locator('.fileRow').filter({ hasText: nombre }).first();
  const abrir = async () => {
    await fila.locator('.fileOpen').click();
    await p.waitForSelector(nombre.endsWith('.zip') ? '#zip .fileRow' : '#media pre');
  };
  const permiso = async disponible => {
    concedido = disponible;
    d.tocar(archivo);
    await p.evaluate(() => window.dispatchEvent(new Event('focus')));
    if (!disponible) {
      await aviso(p, 'Archivo no disponible');
      await p.waitForSelector('#zip[open], #fileViewer[open]', { state: 'detached' });
    }
  };
  await abrir();
  await p.evaluate(() => {
    window.guardados = [];
    const pulsar = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download) window.guardados.push(this.download);
      else pulsar.call(this);
    };
  });
  return { p, fila, abrir, permiso };
}
const esperar = p => p.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));

for (const nombre of ['Informe.txt', 'Curso.zip']) {
  test('recuperar el acceso permite una descarga nueva desde el menú de ' + nombre, { skip: !hayFuente }, async t => {
    const { p, fila, permiso } = await preparar(t, nombre);
    await permiso(false);
    await permiso(true);
    await fila.locator('.fileMore').click();
    await p.click('#popMenu button:has-text("Descargar")');
    await p.waitForFunction(() => window.guardados.length, null, { timeout: 5000 });
    assert.deepEqual(await p.evaluate(() => window.guardados), [nombre]);
    sinErrores(p);
  });

  test('reabrir ' + nombre + ' no reactiva la descarga revocada', { skip: !hayFuente }, async t => {
    const { p, abrir, permiso } = await preparar(t, nombre);
    const boton = nombre.endsWith('.zip') ? '#zip .zipSave' : '#saveFile';
    await p.evaluate(() => {
      const leer = Response.prototype.blob;
      Response.prototype.blob = async function () {
        const datos = await leer.call(this);
        if (this.url.includes('alt=media')) {
          Response.prototype.blob = leer;
          await new Promise(resolve => { window.seguir = resolve; });
          window.devuelta = true;
        }
        return datos;
      };
    });
    await p.click(boton);
    await p.waitForFunction(() => !!window.seguir);
    await permiso(false);
    await permiso(true);
    await abrir();
    await p.click(boton);
    await p.waitForFunction(() => window.guardados.length);
    await p.evaluate(() => window.seguir());
    await p.waitForFunction(() => window.devuelta);
    await esperar(p);
    assert.deepEqual(await p.evaluate(() => window.guardados), [nombre]);
    sinErrores(p);
  });
}

test('reabrir el zip no recupera los permisos de un documento que seguía descomprimiéndose', { skip: !hayFuente }, async t => {
  const { p, abrir, permiso } = await preparar(t, 'Curso.zip');
  await p.click('#zip .fileOpen:has-text("Documentos")');
  await p.evaluate(() => {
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
  await p.click('#zip [aria-label="Descargar acta.docx"]');
  await p.waitForFunction(() => !!window.seguir);
  await permiso(false);
  await permiso(true);
  await abrir();
  await p.evaluate(() => window.seguir());
  await p.waitForFunction(() => window.terminada);
  await esperar(p);
  assert.deepEqual(await p.evaluate(() => window.guardados), []);
  sinErrores(p);
});
