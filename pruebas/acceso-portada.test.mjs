// La copia local del fondo solo cambia si se modifica la portada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { sinErrores } from './ayuda.mjs';

async function contarPortadas(p) {
  await p.waitForFunction(async () => !!(await caches.match('/.login-appearance')));
  await p.evaluate(() => {
    const put = Cache.prototype.put;
    window.portadas = [];
    Cache.prototype.put = function (url, respuesta) {
      if (new URL(url, location.href).pathname === '/.login-appearance') {
        window.portadas.push(respuesta.clone().formData().then(async datos => ({
          nombre: JSON.parse(datos.get('brand')).name, fondo: await datos.get('media')?.text()
        })));
      }
      return put.call(this, url, respuesta);
    };
  });
}
async function guardar(p) {
  await p.click('#saveSettings:enabled');
  await p.waitForSelector('#settingsStatus:has-text("Cambios guardados")');
  // La lectura de la portada al refrescar las áreas termina en segundo plano.
  await p.click('#home');
  await p.waitForSelector('main:not(.loading) .tile[data-area=comu]');
  await p.waitForResponse(r => new URL(r.url()).searchParams.get('q')?.includes('deleItem'));
  return p.evaluate(() => Promise.all(window.portadas));
}

test('al guardar el fondo o cambiar el nombre se escribe una sola copia de la portada', { skip: !hayFuente }, async t => {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, p = await m.entrar(d.archivos.get(d.ids.raiz).permisos.find(x => x.role === 'owner').email);
  await contarPortadas(p);
  const descargados = new Set();
  p.on('request', req => {
    const url = new URL(req.url());
    if (url.searchParams.get('alt') === 'media') descargados.add(url.pathname.split('/').pop());
  });
  const fondo = '<svg xmlns="http://www.w3.org/2000/svg" width="72" height="48"><rect width="72" height="48" fill="#446688"/></svg>';
  await p.click('#account');
  await p.fill('#brandName', 'Organización');
  await p.setInputFiles('#coverFile', { name: 'Fondo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(fondo) });
  const primera = { nombre: 'Organización', fondo };
  assert.deepEqual(await guardar(p), [primera]);
  await p.click('#account');
  await p.fill('#brandName', 'Organización de prueba');
  const segunda = { nombre: 'Organización de prueba', fondo };
  assert.deepEqual(await guardar(p), [primera, segunda]);
  const archivo = [...d.archivos.values()].find(x => x.name.startsWith('fondo-'));
  assert.ok(archivo);
  assert.ok(!descargados.has(archivo.id), 'se vuelve a descargar el fondo que se acaba de subir');
  await p.reload();
  await p.waitForSelector('main:not(.loading) .tile[data-area=comu]');
  assert.equal(await p.locator('#context').innerText(), segunda.nombre);
  // Si el navegador vacía el almacenamiento de la pestaña, la lectura de Drive lo repone.
  await p.waitForFunction(async esperado => {
    const guardado = await caches.match('/.login-appearance');
    if (!guardado) return false;
    const datos = await guardado.formData();
    return JSON.parse(datos.get('brand')).name === esperado.nombre && await datos.get('media')?.text() === esperado.fondo;
  }, segunda);
  sinErrores(p);
});
