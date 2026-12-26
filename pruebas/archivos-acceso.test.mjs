// La carpeta sigue abierta cuando su titular cambia los permisos desde otra cuenta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, crear, seguro, sinErrores } from './ayuda.mjs';

const titular = 'direccion@example.com', cuenta = 'coordina@example.com';
const carpeta = 'Preparación', nombre = 'Borrador interno.txt';
const enfocar = p => p.evaluate(() => window.dispatchEvent(new Event('focus')));

async function escenario(t, selector = false) {
  let id;
  const m = await montar({ preparar: d => {
    id = d.crear(titular, carpeta, d.ids.comu);
    d.crear(titular, nombre, id, { mimeType: 'text/plain', contenido: Buffer.from('Texto de prueba') });
  } });
  t.after(() => m.cerrar());
  const p = await seguro(await m.entrar(cuenta, selector ? { ancho: 390, alto: 844, movil: true } : {}));
  await abrirArea(p, 'comu', selector ? 'Tareas' : 'Archivos');
  if (selector) {
    await crear(p);
    await p.click('#composer [data-new=Tarea]');
    await p.fill('#entry [name=title]', 'Texto por terminar');
    await p.click('#material [data-add=intranet]');
  }
  const fila = selector ? '#entries button' : '.fileOpen';
  await p.locator(fila).filter({ hasText: carpeta }).click();
  const archivo = p.locator(fila).filter({ hasText: nombre });
  await archivo.waitFor();
  const dir = m.drive.archivos.get(id);
  const retirar = () => { dir.limitada = true; m.drive.tocar(dir); };
  return { p, d: m.drive, dir, archivo, retirar };
}

test('al perder acceso a una subcarpeta se retiran los archivos y vuelven al recuperar el permiso', { skip: !hayFuente }, async t => {
  const { p, d, dir, archivo, retirar } = await escenario(t);
  await p.fill('#findFile', 'interno');
  assert.ok(await p.isVisible('#uploadFile'));
  retirar();
  await enfocar(p);
  await archivo.waitFor({ state: 'detached', timeout: 5000 });
  assert.equal(await p.isVisible('#uploadFile'), false);
  assert.ok(await p.isDisabled('#findFile'));
  assert.ok((await p.textContent('#fileStatus')).trim());
  await p.click('[data-look=list]');
  assert.equal(await archivo.count(), 0);
  d.dar(dir.id, cuenta, 'reader');
  await enfocar(p);
  await archivo.waitFor({ timeout: 5000 });
  assert.equal(await p.isVisible('#uploadFile'), false);
  assert.equal(await p.isDisabled('#findFile'), false);
  sinErrores(p);
});

test('mover la carpeta fuera del área retira la lista sin perder el camino de vuelta', { skip: !hayFuente }, async t => {
  const { p, d, dir, archivo } = await escenario(t);
  dir.parents = [d.ids.raiz];
  d.tocar(dir);
  await enfocar(p);
  await archivo.waitFor({ state: 'detached', timeout: 5000 });
  await p.click('#trail button');
  await p.waitForSelector('.fileOpen:has-text("Tareas")');
  assert.equal(await archivo.count(), 0);
  sinErrores(p);
});

test('el selector de material no conserva archivos al perder acceso y respeta lo escrito', { skip: !hayFuente }, async t => {
  const { p, archivo, retirar } = await escenario(t, true);
  retirar();
  await enfocar(p);
  await archivo.waitFor({ state: 'detached', timeout: 5000 });
  assert.ok((await p.textContent('#entries')).trim());
  await p.click('#upFolder');
  await p.waitForFunction(() => document.querySelector('#directory').textContent !== 'Preparación');
  await p.keyboard.press('Escape');
  assert.equal(await p.inputValue('#entry [name=title]'), 'Texto por terminar');
  assert.equal(await p.locator('#materialList li').count(), 0);
  sinErrores(p);
});

test('el selector recupera la carpeta si se restablece el permiso sin cerrar el editor', { skip: !hayFuente }, async t => {
  const { p, d, dir, archivo, retirar } = await escenario(t, true);
  retirar();
  await enfocar(p);
  await archivo.waitFor({ state: 'detached', timeout: 5000 });
  d.dar(dir.id, cuenta, 'reader');
  await enfocar(p);
  await archivo.click({ timeout: 5000 });
  assert.equal(await p.inputValue('#entry [name=title]'), 'Texto por terminar');
  assert.equal(await p.locator('#materialList li').count(), 1);
  sinErrores(p);
});

test('la pérdida de edición conserva la lectura y retira las acciones de escritura', { skip: !hayFuente }, async t => {
  const { p, d, dir, archivo, retirar } = await escenario(t);
  retirar();
  d.dar(dir.id, cuenta, 'reader');
  await enfocar(p);
  await p.waitForSelector('#uploadFile', { state: 'hidden', timeout: 5000 });
  assert.ok(await archivo.isVisible());
  await p.click('.fileMore');
  assert.doesNotMatch((await p.locator('#popMenu button').allTextContents()).join(), /Eliminar|Cambiar nombre/);
  sinErrores(p);
});
