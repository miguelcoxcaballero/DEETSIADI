// Drive conserva el identificador de un documento cuando alguien sube otra versión.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, sinErrores } from './ayuda.mjs';

async function abrir(t, { conRevision = true, descarga = true, nativo = false, foto = false } = {}) {
  let id, cuenta, version = 1;
  const nombre = nativo ? 'Programa' : foto ? 'Cartel.png' : 'Programa.txt';
  const m = await montar({ preparar(d) {
    cuenta = d.archivos.get(d.ids.comu).permisos.find(x => x.role === 'writer').email;
    id = d.crear(cuenta, nombre, d.ids.comu, {
      mimeType: nativo ? 'application/vnd.google-apps.document' : foto ? 'image/png' : 'text/plain',
      contenido: Buffer.from('Puerta norte')
    });
  } });
  t.after(() => m.cerrar());
  const d = m.drive, archivo = d.archivos.get(id), vista = d.vista.bind(d);
  d.vista = (f, correo) => {
    const meta = vista(f, correo);
    if (f.id === id) {
      if (conRevision && !nativo) meta.headRevisionId = 'copia-' + version;
      meta.capabilities.canDownload = descarga;
    }
    return meta;
  };
  const p = await m.entrar(cuenta, { movil: true, ancho: 390, alto: 844 });
  p.setDefaultTimeout(14000);
  for (const host of ['docs', 'drive']) {
    await p.route('https://' + host + '.google.com/**', ruta => ruta.fulfill({ contentType: 'text/html', body: 'Vista remota' }));
  }
  await p.evaluate(() => {
    window.guardados = [];
    const pulsar = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download) guardados.push(this.download);
      else pulsar.call(this);
    };
  });
  const imagen = async color => Buffer.from(await p.evaluate(fondo => {
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    const ctx = c.getContext('2d');
    ctx.fillStyle = fondo;
    ctx.fillRect(0, 0, 16, 16);
    return c.toDataURL().split(',')[1];
  }, color), 'base64');
  if (foto) archivo.contenido = await imagen('red');
  await abrirArea(p, 'comu', 'Archivos');
  await p.locator('.fileRow').filter({ hasText: nombre }).first().locator('.fileOpen').click();
  await p.waitForSelector(nativo || !descarga ? '#media iframe' : foto ? '#media img' : '#media pre');
  const actualizar = async ({ contenido, titulo, permiso } = {}) => {
    if (contenido) { archivo.contenido = Buffer.from(contenido); version++; }
    if (titulo) archivo.name = titulo;
    if (permiso !== undefined) descarga = permiso;
    d.tocar(archivo);
    const lectura = p.waitForResponse(r => {
      const url = new URL(r.url());
      return url.pathname.endsWith('/' + id) && url.searchParams.get('fields')?.includes('canDownload');
    }, { timeout: 8000 });
    await p.evaluate(() => window.dispatchEvent(new Event('focus')));
    assert.ok((await lectura).ok());
    await p.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
  };
  return { p, actualizar, imagen };
}

for (const conRevision of [true, false]) {
  test('el visor muestra el texto nuevo ' + (conRevision ? 'aunque ocupe lo mismo' : 'si Drive solo da el tamaño'), { skip: !hayFuente }, async t => {
    const { p, actualizar } = await abrir(t, { conRevision });
    const nuevo = conRevision ? 'Puerta oeste' : 'Entrada por la puerta oeste';
    await actualizar({ contenido: nuevo });
    await p.waitForFunction(texto => document.querySelector('#media pre')?.textContent === texto, nuevo, { timeout: 5000 });
    assert.ok(await p.isVisible('#fileViewer'));
    sinErrores(p);
  });
}

for (const nativo of [true, false]) {
  test('renombrar mantiene la vista abierta y cambia el nombre ' + (nativo ? 'del marco' : 'de descarga'), { skip: !hayFuente }, async t => {
    const { p, actualizar } = await abrir(t, { nativo });
    const elemento = await p.locator(nativo ? '#media iframe' : '#media pre').elementHandle();
    const titulo = nativo ? 'Programa nuevo' : 'Programa nuevo.txt';
    await actualizar({ titulo });
    assert.equal(await p.textContent('#fileTitle'), titulo);
    assert.ok(await elemento.evaluate(e => e.isConnected));
    if (nativo) {
      assert.equal(await p.getAttribute('#media iframe', 'title'), titulo);
      assert.ok(await p.isHidden('#saveFile'));
    } else {
      await p.click('#saveFile');
      await p.waitForFunction(() => guardados.length);
      assert.deepEqual(await p.evaluate(() => guardados), [titulo]);
    }
    sinErrores(p);
  });
}

test('la versión nueva de una imagen suelta la URL anterior y conserva el foco del botón', { skip: !hayFuente }, async t => {
  const { p, actualizar, imagen } = await abrir(t, { foto: true });
  const url = await p.getAttribute('#media img', 'src');
  await p.evaluate(() => {
    window.liberadas = [];
    const soltar = URL.revokeObjectURL;
    URL.revokeObjectURL = valor => { liberadas.push(valor); soltar.call(URL, valor); };
  });
  await p.focus('#saveFile');
  await actualizar({ contenido: await imagen('blue') });
  await p.waitForFunction(vieja => {
    const img = document.querySelector('#media img');
    return img?.naturalWidth && img.src !== vieja;
  }, url, { timeout: 5000 });
  assert.ok(await p.evaluate(anterior => liberadas.includes(anterior), url));
  assert.equal(await p.evaluate(() => document.activeElement.id), 'saveFile');
  sinErrores(p);
});

test('la descarga concedida con el visor abierto se puede usar y se retira al perderla', { skip: !hayFuente }, async t => {
  const { p, actualizar } = await abrir(t, { descarga: false });
  assert.ok(await p.isHidden('#saveFile'));
  const marco = await p.locator('#media iframe').elementHandle();
  await actualizar({ permiso: true });
  assert.ok(await p.isVisible('#saveFile'));
  assert.ok(await marco.evaluate(e => e.isConnected));
  await p.click('#saveFile');
  await p.waitForFunction(() => guardados.length);
  await actualizar({ permiso: false });
  assert.ok(await p.isHidden('#fileViewer'));
  assert.deepEqual(await p.evaluate(() => guardados), ['Programa.txt']);
  sinErrores(p);
});

test('los cambios de permisos sin cambiar el contenido no interrumpen la lectura', { skip: !hayFuente }, async t => {
  const { p, actualizar } = await abrir(t);
  const elemento = await p.locator('#media pre').elementHandle();
  await actualizar();
  assert.ok(await elemento.evaluate(e => e.isConnected));
  await actualizar({ contenido: 'Texto reservado', permiso: false });
  assert.ok(await p.isHidden('#fileViewer'));
  assert.equal(await p.locator('#media').textContent(), '');
  sinErrores(p);
});

for (const descarga of [true, false]) {
  test('descartar una ' + (descarga ? 'descarga' : 'lectura') + ' anterior que llega después de la nueva versión', { skip: !hayFuente }, async t => {
    const { p, actualizar } = await abrir(t);
    await p.evaluate(() => {
      const leer = Response.prototype.blob;
      Response.prototype.blob = async function () {
        const datos = await leer.call(this);
        if (this.url.includes('alt=media')) {
          Response.prototype.blob = leer;
          await new Promise(ok => { window.seguir = ok; });
          window.devuelta = true;
        }
        return datos;
      };
    });
    if (descarga) await p.click('#saveFile');
    else await actualizar({ contenido: 'Versión intermedia' });
    await p.waitForFunction(() => !!window.seguir, null, { timeout: 5000 });
    await actualizar({ contenido: 'Revisión nueva', titulo: 'Cartel.txt' });
    await p.waitForSelector('#media pre:has-text("Revisión nueva")', { timeout: 5000 });
    await p.evaluate(() => window.seguir());
    await p.waitForFunction(() => window.devuelta);
    await p.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
    assert.deepEqual(await p.evaluate(() => guardados), []);
    assert.equal(await p.textContent('#media pre'), 'Revisión nueva');
    await p.click('#saveFile');
    await p.waitForFunction(() => guardados.length);
    assert.deepEqual(await p.evaluate(() => guardados), ['Cartel.txt']);
    sinErrores(p);
  });
}
