// La carpeta sigue abierta cuando su titular cambia los permisos desde otra cuenta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, crear, seguro, sinErrores } from './ayuda.mjs';

const titular = 'direccion@example.com', cuenta = 'coordina@example.com';
const carpeta = 'Preparación', nombre = 'Borrador interno.txt';
const enfocar = p => p.evaluate(() => window.dispatchEvent(new Event('focus')));

async function escenario(t, selector = false, dosNiveles = false) {
  let id;
  const m = await montar({ preparar: d => {
    const padre = dosNiveles ? d.crear(titular, 'Grupo de diseño', d.ids.comu) : d.ids.comu;
    id = d.crear(titular, carpeta, padre);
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
  if (dosNiveles) await p.locator(fila).filter({ hasText: 'Grupo de diseño' }).click();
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

for (const selector of [false, true]) {
  const zona = selector ? 'el selector de material' : 'Archivos';
  for (const cambio of ['mover la carpeta', 'mover la carpeta superior', 'cambiar el nombre de la carpeta superior']) {
    test('ruta abierta en ' + zona + ' al ' + cambio + ' dentro del área', { skip: !hayFuente }, async t => {
      const { p, d, dir, archivo } = await escenario(t, selector, true);
      const otra = d.crear(titular, 'Otro equipo', d.ids.comu);
      const destino = cambio === 'mover la carpeta' ? dir : d.archivos.get(dir.parents[0]);
      const { name, parents } = destino;
      if (cambio.startsWith('mover')) destino.parents = [otra];
      else destino.name = 'Grupo de trabajo';
      d.tocar(destino);
      await enfocar(p);
      await archivo.waitFor({ state: 'detached', timeout: 6000 });
      if (selector) assert.ok(await p.isDisabled('#documents input'));
      else assert.equal(await p.isVisible('#uploadFile'), false);
      Object.assign(destino, { name, parents });
      d.tocar(destino);
      await enfocar(p);
      await archivo.waitFor({ timeout: 6000 });
      if (selector) {
        await p.keyboard.press('Escape');
        assert.equal(await p.inputValue('#entry [name=title]'), 'Texto por terminar');
      } else assert.ok(await p.isVisible('#uploadFile'));
      sinErrores(p);
    });
  }
}

for (const operacion of ['crear', 'subir']) {
  test('ruta abierta al ' + operacion + ' en una carpeta trasladada dentro del área', { skip: !hayFuente }, async t => {
    const { p, d, dir } = await escenario(t, false, true);
    const subir = operacion === 'subir', nuevo = subir ? 'Boceto.txt' : 'Bocetos';
    if (!subir) {
      await p.click('#uploadFile');
      await p.click('#popMenu button:has-text("Carpeta")');
      await p.fill('#askName input', nuevo);
    }
    const padre = d.archivos.get(dir.parents[0]);
    padre.parents = [d.crear(titular, 'Otro equipo', d.ids.comu)];
    d.tocar(padre);
    if (subir) await p.setInputFiles('#files input[type=file]', { name: nuevo, mimeType: 'text/plain', buffer: Buffer.from('Versión local') });
    else await p.click('#askName .primary');
    await p.waitForFunction(texto => document.querySelector('#toast:popover-open') ||
      [...document.querySelectorAll('.fileOpen')].some(b => b.textContent.includes(texto)), nuevo);
    assert.ok(![...d.archivos.values()].some(f => f.parents.includes(dir.id) && f.name === nuevo));
    assert.match(await p.textContent('#toast'), /carpeta|ruta/i);
    sinErrores(p);
  });
}

test('al recargar Archivos antes de que lleguen las publicaciones se protege Material', { skip: !hayFuente }, async t => {
  const m = await montar({ preparar: d => {
    d.crear(titular, 'Material', d.ids.comuTareas);
    d.crear(titular, 'Bocetos', d.ids.comuTareas);
  } });
  t.after(() => m.cerrar());
  const p = await seguro(await m.entrar(cuenta));
  await abrirArea(p, 'comu', 'Archivos');
  await p.click('.fileOpen:has(strong:text-is("Tareas"))');
  const menu = async nombre => {
    await p.locator('.fileRow').filter({ hasText: nombre }).locator('.fileMore').click();
    const texto = await p.textContent('#popMenu');
    await p.keyboard.press('Escape');
    return texto;
  };
  await p.waitForSelector('.fileOpen:has-text("Bocetos")');
  const pausa = Promise.withResolvers();
  let esperando = false;
  await p.route(url => url.searchParams.get('q')?.includes('deleItem') || false, async ruta => {
    esperando = true;
    await pausa.promise;
    await ruta.fallback();
  });
  try {
    await p.reload();
    await p.waitForSelector('.fileOpen:has-text("Bocetos")');
    assert.doesNotMatch(await menu('Material'), /Eliminar|Cambiar nombre/);
    assert.ok(esperando);
    assert.match(await menu('Bocetos'), /Cambiar nombre/);
  } finally { pausa.resolve(); }
  await p.waitForFunction(() => document.querySelector('#course:enabled') !== null);
  assert.doesNotMatch(await menu('Material'), /Eliminar|Cambiar nombre/);
  sinErrores(p);
});
