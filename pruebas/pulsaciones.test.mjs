// Una edición ajena llega justo entre apoyar el dedo y levantarlo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, abrirTarea, seguro, sinErrores } from './ayuda.mjs';

const titulo = 'Cartel de la jornada';
const cambio = 'Versión revisada para la imprenta.';

async function escenario(t, ficha, movil = false, tablon = false) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, original = d.archivos.get(d.ids.tareaVieja);
  const coordina = d.archivos.get(d.ids.comu).permisos.find(x => x.role === 'writer').email;
  const p = await seguro(await m.entrar(coordina, movil ? { movil, ancho: 390, alto: 844 } : {}));
  await abrirArea(p, 'comu', tablon ? '' : 'Tareas');
  if (ficha) await abrirTarea(p, titulo);
  else await p.locator('.row-card').filter({ hasText: titulo }).waitFor({ state: 'visible' });
  const boton = p.locator(tablon ? '#soon [data-task]' : ficha ? '#task [data-options]' : '.createPill:visible').first();
  await boton.waitFor({ state: 'visible' });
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
  }, original.id);
  original.contenido = Buffer.from(original.contenido.toString().replace('Versión para imprenta y para redes.', cambio));
  d.tocar(original);
  await p.evaluate(() => dispatchEvent(new Event('focus')));
  await p.waitForFunction(() => !!window.soltar);
  return { p, boton, d, coordina };
}

async function pulsar(p, boton) {
  // Cuando termina la primera lectura, la lista puede repintarse antes de apoyar el dedo.
  await boton.hover();
  await p.mouse.down();
}

for (const [accion, ficha, teclado, movil] of [
  ['crear en la lista', false], ['editar en la ficha', true],
  ['editar en una pantalla estrecha', true, false, true], ['abrir opciones con Espacio', true, true]
]) {
  test('una actualización durante la pulsación permite ' + accion, { skip: !hayFuente }, async t => {
    const { p, boton } = await escenario(t, ficha, movil);
    if (teclado) {
      await boton.focus();
      await p.keyboard.down('Space');
    } else {
      await pulsar(p, boton);
    }
    await p.evaluate(() => window.soltar());
    await p.waitForTimeout(140);
    if (teclado) await p.keyboard.up('Space');
    else await p.mouse.up();
    const modal = ficha ? '#options' : '#composer';
    assert.ok(await p.isVisible(modal), 'la pulsación no ha abierto ' + modal);
    assert.equal(await p.locator('dialog[open]').count(), 1);
    if (ficha) assert.equal(await p.textContent('#options h2'), titulo);
    await p.keyboard.press('Escape');
    if (!ficha) await abrirTarea(p, titulo);
    await p.waitForFunction(texto => document.querySelector('#task')?.textContent.includes(texto), cambio, { timeout: 5000 });
    sinErrores(p);
  });
}

test('soltar fuera del botón deja pasar el cambio sin simular un clic', { skip: !hayFuente }, async t => {
  const { p, boton } = await escenario(t, true);
  await pulsar(p, boton);
  await p.evaluate(() => window.soltar());
  await p.waitForTimeout(140);
  await p.mouse.move(8, 8);
  await p.mouse.up();
  await p.waitForFunction(texto => document.querySelector('#task')?.textContent.includes(texto), cambio, { timeout: 5000 });
  assert.equal(await p.locator('dialog[open]').count(), 0);
  sinErrores(p);
});

test('la retirada del acceso principal se comprueba incluso si se mantiene el botón pulsado', { skip: !hayFuente }, async t => {
  const { p, boton, d, coordina } = await escenario(t, true);
  await pulsar(p, boton);
  const raiz = d.archivos.get(d.ids.raiz);
  raiz.permisos = raiz.permisos.filter(persona => persona.email !== coordina);
  d.tocar(raiz);
  await p.evaluate(() => { window.soltar(); dispatchEvent(new Event('focus')); });
  await p.waitForSelector('#clave', { timeout: 5000 });
  await p.mouse.up();
  assert.equal(await p.locator('#sidebar').count(), 0);
  assert.equal(await p.evaluate(() => sessionStorage.length), 0);
  sinErrores(p);
});

test('una actualización durante la pulsación permite abrir una entrega desde el tablón', { skip: !hayFuente }, async t => {
  const { p, boton } = await escenario(t, false, false, true);
  await pulsar(p, boton);
  await p.evaluate(() => window.soltar());
  await p.waitForTimeout(140);
  await p.mouse.up();
  await p.waitForSelector('#task h1', { timeout: 5000 });
  assert.ok((await p.textContent('#task h1')).includes(titulo));
  await p.waitForFunction(texto => document.querySelector('#task')?.textContent.includes(texto), cambio, { timeout: 5000 });
  sinErrores(p);
});
