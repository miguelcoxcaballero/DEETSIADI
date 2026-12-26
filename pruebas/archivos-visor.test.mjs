// Un visor abierto no debe seguir mostrando un archivo una vez retirado su acceso.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, seguro, sinErrores } from './ayuda.mjs';

const titular = 'direccion@example.com', cuenta = 'coordina@example.com';
const enfocar = p => p.evaluate(() => window.dispatchEvent(new Event('focus')));

async function escenario(t, nativo = false) {
  let carpeta, id;
  const nombre = nativo ? 'Programa' : 'Programa.txt';
  const m = await montar({ preparar: d => {
    carpeta = d.crear(titular, 'Actividad', d.ids.comu);
    d.crear(titular, 'Lista.txt', carpeta, { mimeType: 'text/plain', contenido: Buffer.from('Segundo documento') });
    id = d.crear(titular, nombre, carpeta, {
      mimeType: nativo ? 'application/vnd.google-apps.document' : 'text/plain',
      contenido: Buffer.from('Horario de montaje')
    });
  } });
  t.after(() => m.cerrar());
  const p = await seguro(await m.entrar(cuenta, { ancho: 390, alto: 844, movil: true }));
  await p.route('https://docs.google.com/**', ruta => ruta.fulfill({ contentType: 'text/html', body: 'Vista del documento' }));
  await abrirArea(p, 'comu', 'Archivos');
  await p.click('.fileOpen:has-text("Actividad")');
  await p.locator('.fileOpen').filter({ hasText: nombre }).tap();
  await p.waitForSelector(nativo ? '#media iframe' : '#media pre');
  const dir = m.drive.archivos.get(carpeta);
  const retirar = () => { dir.limitada = true; m.drive.tocar(dir); };
  return { p, d: m.drive, archivo: m.drive.archivos.get(id), retirar, dir };
}

async function cerrada(p) {
  await p.waitForSelector('#fileViewer', { state: 'hidden', timeout: 5000 });
  await p.waitForFunction(() => !document.querySelector('#media').childElementCount);
  assert.equal(await p.textContent('#fileViewer h2'), '');
  assert.equal(await p.getAttribute('#openFile', 'href'), null);
  assert.equal(await p.locator('#clave').count(), 0);
  sinErrores(p);
}

test('al perder la lectura con el archivo abierto se cierra el visor y se retira la vista previa', { skip: !hayFuente }, async t => {
  const { p, retirar } = await escenario(t);
  assert.equal(await p.textContent('#media pre'), 'Horario de montaje');
  retirar();
  await enfocar(p);
  await cerrada(p);
});

test('la papelera de Drive también se respeta con el visor abierto', { skip: !hayFuente }, async t => {
  const { p, d, archivo } = await escenario(t);
  archivo.trashed = true;
  d.tocar(archivo);
  await enfocar(p);
  await cerrada(p);
});

test('con un documento abierto el botón de edición sigue el permiso sin recargar la vista previa', { skip: !hayFuente }, async t => {
  const { p, d, dir, retirar } = await escenario(t, true);
  assert.ok(await p.isVisible('#editFile'));
  const marco = await p.locator('#media iframe').elementHandle();
  retirar();
  d.dar(dir.id, cuenta, 'reader');
  await enfocar(p);
  await p.waitForSelector('#editFile', { state: 'hidden', timeout: 5000 });
  assert.ok(await p.isVisible('#fileViewer'));
  d.dar(dir.id, cuenta, 'writer');
  await enfocar(p);
  await p.waitForSelector('#editFile', { state: 'visible', timeout: 5000 });
  assert.ok(await marco.evaluate(e => e.isConnected));
  sinErrores(p);
});

test('si deja de permitirse la descarga se descarta la copia local que se mostraba', { skip: !hayFuente }, async t => {
  const { p, d, archivo } = await escenario(t);
  const vista = d.vista.bind(d);
  d.vista = (f, email) => {
    const info = vista(f, email);
    if (f.id === archivo.id) info.capabilities.canDownload = false;
    return info;
  };
  await enfocar(p);
  await cerrada(p);
});

test('una interrupción de Drive no descarta la vista previa si la lectura se recupera', { skip: !hayFuente }, async t => {
  const { p, d, archivo } = await escenario(t);
  const fallo = { cuando: r => r.method === 'GET' && r.ruta === '/files/' + archivo.id, status: 503, veces: 1 };
  d.fallos.push(fallo);
  const buena = p.waitForResponse(r => r.status() === 200 && new URL(r.url()).pathname.endsWith('/' + archivo.id));
  await enfocar(p);
  await buena;
  assert.equal(fallo.veces, 0);
  assert.ok(await p.isVisible('#fileViewer'));
  assert.equal(await p.textContent('#media pre'), 'Horario de montaje');
  sinErrores(p);
});

test('la respuesta de un documento anterior no cierra el que acaba de abrirse', { skip: !hayFuente }, async t => {
  const { p, archivo } = await escenario(t);
  const salida = Promise.withResolvers();
  let retenida = false;
  await p.route('**/files/' + archivo.id + '?*', async ruta => {
    if (ruta.request().method() !== 'GET' || retenida) return ruta.fallback();
    retenida = true;
    await salida.promise;
    await ruta.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, body: '{}' });
  });
  const peticion = p.waitForRequest(r => r.method() === 'GET' && new URL(r.url()).pathname.endsWith('/' + archivo.id));
  await enfocar(p);
  await peticion;
  await p.click('#fileViewer .close');
  await p.locator('.fileOpen').filter({ hasText: 'Lista.txt' }).click();
  await p.waitForSelector('#media pre:has-text("Segundo documento")');
  const respuesta = p.waitForResponse(r => r.status() === 404 && new URL(r.url()).pathname.endsWith('/' + archivo.id));
  salida.resolve();
  await respuesta;
  await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.ok(await p.isVisible('#fileViewer'));
  assert.equal(await p.textContent('#media pre'), 'Segundo documento');
  sinErrores(p);
});
