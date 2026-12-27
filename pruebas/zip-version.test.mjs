// Drive conserva el identificador de un zip cuando cambia su contenido.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, sinErrores } from './ayuda.mjs';

const original = readFileSync(new URL('./muestras/Curso.zip', import.meta.url));
// Mismo tamaño y mismos datos. Solo cambia el nombre en el índice y la cabecera local.
const variante = (antes, despues) => {
  assert.equal(antes.length, despues.length);
  const bytes = Buffer.from(original.toString('latin1').replaceAll(antes, despues), 'latin1');
  assert.equal(bytes.length, original.length);
  assert.ok(!bytes.equals(original));
  return bytes;
};
async function preparar(t, conRevision = true) {
  let id;
  const m = await montar({ preparar(d) {
    id = d.crear('direccion@example.com', 'Curso.zip', d.ids.comu, { mimeType: 'application/zip', contenido: original });
  } });
  t.after(() => m.cerrar());
  const d = m.drive, archivo = d.archivos.get(id), vista = d.vista.bind(d);
  let revision = 1, disponible = true;
  d.vista = (f, correo) => {
    const meta = vista(f, correo);
    if (f.id === id) {
      if (conRevision) meta.headRevisionId = 'copia-' + revision;
      if (!disponible) meta.capabilities.canDownload = false;
    }
    return meta;
  };
  const p = await m.entrar('coordina@example.com', { ancho: 390, alto: 844, movil: true });
  p.setDefaultTimeout(16000);
  await abrirArea(p, 'comu', 'Archivos');
  await p.click('.fileOpen:has-text("Curso.zip")');
  await p.waitForSelector('#zip .fileRow');
  const cambiar = async (contenido, acceso = true) => {
    disponible = acceso;
    if (contenido) { archivo.contenido = contenido; revision++; }
    d.tocar(archivo);
    const consulta = p.waitForResponse(res => {
      const url = new URL(res.url());
      return url.pathname.endsWith('/' + id) && res.request().method() === 'GET' &&
        url.searchParams.get('fields')?.includes('canDownload');
    }, { timeout: 8000 });
    await p.evaluate(() => window.dispatchEvent(new Event('focus')));
    assert.ok((await consulta).ok());
  };
  const renombrar = async nombre => {
    archivo.name = nombre;
    await cambiar();
    await p.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
  };
  return { p, cambiar, renombrar };
}
const abrir = (p, nombre) => p.click('#zip .fileOpen:has(strong:text-is("' + nombre + '"))');

test('un zip sustituido por otro de igual tamaño deja de ofrecer los archivos anteriores', { skip: !hayFuente }, async t => {
  const { p, cambiar } = await preparar(t);
  await abrir(p, 'Leeme.md');
  await p.waitForSelector('.zipStage pre');
  await cambiar(variante('Leeme.md', 'Notas.md'));
  await p.waitForSelector('#zip .fileOpen:has-text("Notas.md")', { timeout: 6000 });
  assert.equal(await p.locator('#zip .fileOpen:has-text("Leeme.md")').count(), 0);
  assert.equal(await p.locator('#zipDownload').count(), 0);
  await abrir(p, 'Notas.md');
  await p.waitForSelector('.zipStage pre');
  sinErrores(p);
});

test('la versión nueva conserva la carpeta en la que se estaba leyendo', { skip: !hayFuente }, async t => {
  const { p, cambiar } = await preparar(t);
  await abrir(p, 'Documentos');
  await abrir(p, 'acta.docx');
  await p.waitForSelector('.zipStage iframe:not(.drawing)');
  await cambiar(variante('acta.docx', 'nota.docx'));
  await p.waitForSelector('#zip .fileOpen:has-text("nota.docx")', { timeout: 6000 });
  assert.equal(await p.textContent('#zipTitle'), 'Documentos');
  assert.equal(await p.locator('.zipStage iframe').count(), 0);
  await abrir(p, 'nota.docx');
  await p.waitForSelector('.zipStage iframe:not(.drawing)');
  await p.goBack();
  await p.waitForSelector('#zip .fileOpen:has-text("nota.docx")');
  await p.goBack();
  await p.waitForSelector('#zip .fileOpen:has-text("Documentos")');
  sinErrores(p);
});

test('una actualización de metadatos de Drive no reinicia la lectura', { skip: !hayFuente }, async t => {
  const { p, cambiar } = await preparar(t);
  await abrir(p, 'Documentos');
  await abrir(p, 'charla.pptx');
  const marco = await (await p.waitForSelector('.zipStage iframe:not(.drawing)')).contentFrame();
  await cambiar();
  await p.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
  assert.equal(marco.isDetached(), false);
  assert.equal(await p.textContent('#zipTitle'), 'charla.pptx');
  sinErrores(p);
});

test('si falta el identificador de revisión se detecta un cambio de tamaño', { skip: !hayFuente }, async t => {
  const { p, cambiar } = await preparar(t, false);
  const bytes = variante('Leeme.md', 'Notas.md');
  // Un comentario al final hace que el nuevo zip tenga un tamaño distinto.
  const final = bytes.lastIndexOf(Buffer.from([80, 75, 5, 6]));
  const comentario = Buffer.from('Prueba');
  bytes.writeUInt16LE(bytes.readUInt16LE(final + 20) + comentario.length, final + 20);
  await cambiar(Buffer.concat([bytes, comentario]));
  await p.waitForSelector('#zip .fileOpen:has-text("Notas.md")', { timeout: 6000 });
  assert.equal(await p.locator('#zip .fileOpen:has-text("Leeme.md")').count(), 0);
  sinErrores(p);
});

test('la descarga de un archivo retirado de la nueva versión no continúa con los bytes anteriores', { skip: !hayFuente }, async t => {
  const { p, cambiar } = await preparar(t);
  await abrir(p, 'Documentos');
  const descargas = [];
  p.on('download', a => descargas.push(a.suggestedFilename()));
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
  await cambiar(variante('acta.docx', 'nota.docx'));
  await p.waitForSelector('#zip .fileOpen:has-text("nota.docx")', { timeout: 6000 });
  await p.evaluate(() => window.seguir());
  await p.waitForFunction(() => window.terminada);
  const nueva = p.waitForEvent('download', { predicate: a => a.suggestedFilename() === 'nota.docx', timeout: 8000 });
  await p.click('#zip [aria-label="Descargar nota.docx"]');
  await nueva;
  assert.deepEqual(descargas, ['nota.docx']);
  sinErrores(p);
});

for (const accion of ['cerrar', 'retirar el permiso', 'sustituirlo otra vez']) {
  test('mientras se carga la nueva versión del zip se puede ' + accion, { skip: !hayFuente }, async t => {
    const { p, cambiar } = await preparar(t);
    await p.evaluate(() => {
      const pedir = window.fetch;
      window.fetch = async (...args) => {
        const respuesta = await pedir(...args);
        if (respuesta.url.includes('alt=media') && !window.continuar) {
          window.fetch = pedir;
          await new Promise(resolve => { window.continuar = resolve; });
          window.devuelta = true;
        }
        return respuesta;
      };
    });
    await cambiar(variante('Leeme.md', 'Notas.md'));
    await p.waitForFunction(() => !!window.continuar);
    if (accion === 'cerrar') await p.click('#zip .zipBack');
    if (accion === 'retirar el permiso') await cambiar(null, false);
    if (accion === 'sustituirlo otra vez') {
      await cambiar(variante('Leeme.md', 'Actas.md'));
      await p.waitForSelector('#zip .fileOpen:has-text("Actas.md")');
    } else await p.waitForSelector('#zip[open]', { state: 'detached' });
    await p.evaluate(() => window.continuar());
    await p.waitForFunction(() => window.devuelta);
    await p.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
    assert.equal(await p.locator('#zip .fileOpen:has-text("Notas.md")').count(), 0);
    assert.equal(await p.locator('#zip[open]').count(), Number(accion === 'sustituirlo otra vez'));
    sinErrores(p);
  });
}

test('renombrar un zip conserva el filtro y da el nombre actual a la descarga', { skip: !hayFuente }, async t => {
  const { p, renombrar } = await preparar(t);
  const filtro = p.locator('#zip .findFile');
  await filtro.fill('charla');
  await p.waitForSelector('#zip .fileOpen:has-text("charla.pptx")');
  const resultado = await p.locator('#zip .fileOpen:has-text("charla.pptx")').elementHandle();
  await renombrar('Bienvenida.zip');
  assert.equal(await p.textContent('#zipTitle'), 'Bienvenida');
  assert.equal(await filtro.inputValue(), 'charla');
  assert.equal(await filtro.getAttribute('placeholder'), 'Buscar en Bienvenida');
  assert.ok(await resultado.evaluate(e => e.isConnected));
  assert.ok(await filtro.evaluate(e => e === document.activeElement));
  const guardado = p.waitForEvent('download');
  await p.click('#zip .zipSave');
  assert.equal((await guardado).suggestedFilename(), 'Bienvenida.zip');
  sinErrores(p);
});

test('renombrar durante la lectura mantiene la diapositiva y actualiza la ruta al volver', { skip: !hayFuente }, async t => {
  const { p, renombrar } = await preparar(t);
  await abrir(p, 'Documentos');
  await abrir(p, 'charla.pptx');
  const marco = await (await p.waitForSelector('.zipStage iframe:not(.drawing)')).contentFrame();
  await renombrar('Jornada.ZIP');
  assert.equal(marco.isDetached(), false);
  assert.equal(await p.textContent('#zipTitle'), 'charla.pptx');
  await p.click('#zip .zipBack');
  assert.equal(await p.textContent('#zipTitle'), 'Documentos');
  assert.equal(await p.textContent('#zip .trail button'), 'Jornada');
  await renombrar('Encuentro.zip');
  assert.equal(await p.textContent('#zip .trail button'), 'Encuentro');
  assert.equal(await p.getAttribute('#zip .findFile', 'placeholder'), 'Buscar en Documentos');
  await p.click('#zip .trail button');
  assert.equal(await p.textContent('#zipTitle'), 'Encuentro');
  sinErrores(p);
});
