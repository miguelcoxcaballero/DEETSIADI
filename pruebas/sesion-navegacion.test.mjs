// La sesión puede caducar mientras se escribe, al abrir un adjunto o al consultar una tarea.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, abrirTarea, aviso, crear, nuevaTarea, seguro, sinErrores } from './ayuda.mjs';

const cuenta = 'coordina@example.com';
const borrador = 'Revisar el presupuesto';
const continuar = 'dialog[open]:has(#leave) .primary';
async function preparar(t, caso = 'borrador') {
  const m = await montar({ preparar(d) {
    if (caso === 'zip') d.crear('direccion@example.com', 'Curso.zip', d.ids.comu, {
      mimeType: 'application/zip', contenido: readFileSync(new URL('./muestras/Curso.zip', import.meta.url))
    });
  } });
  t.after(() => m.cerrar());
  const p = await seguro(await m.entrar(cuenta, { ancho: 390, alto: 844, movil: true }));
  await abrirArea(p, 'comu', caso === 'zip' ? 'Archivos' : 'Tareas');
  if (caso === 'zip') {
    await p.click('.fileOpen:has-text("Curso.zip")');
    await p.click('#zip .fileOpen:has-text("Leeme.md")');
    await p.waitForSelector('#zip pre');
  } else if (caso === 'ficha') {
    await nuevaTarea(p, { titulo: borrador });
    await aviso(p, 'Tarea creada');
    if (!await p.locator('#task').count()) await abrirTarea(p, borrador);
    await p.waitForFunction(() => location.hash.startsWith('#tarea='));
  } else {
    await crear(p);
    await p.click('#composer [data-new=Tarea]');
    await p.fill('#entry [name=title]', borrador);
  }
  m.drive.fallos.push({ cuando: r => r.method === 'GET' && r.ruta === '/files/' + m.drive.ids.raiz, status: 401, reason: 'authError', veces: 1 });
  await p.evaluate(() => window.dispatchEvent(new Event('focus')));
  await p.waitForSelector(continuar);
  return p;
}

test('Intro al caducar la sesión mientras se escribe conserva el borrador', { skip: !hayFuente }, async t => {
  const p = await preparar(t);
  await p.keyboard.press('Enter');
  await p.waitForSelector('#clave:visible, #editor[open] [name=title]:focus');
  assert.equal(await p.locator('#clave').count(), 0, 'Intro ha cerrado la sesión');
  assert.equal(await p.inputValue('#entry [name=title]'), borrador);
  assert.equal(await p.locator('#leave').count(), 0);
  sinErrores(p);
});

test('Salir sigue bloqueando la intranet y descarta la copia temporal', { skip: !hayFuente }, async t => {
  const p = await preparar(t);
  await p.click('#leave');
  await p.waitForSelector('#clave');
  assert.equal(await p.locator('#editor').count(), 0);
  assert.equal(await p.evaluate(() => sessionStorage.length), 0);
  sinErrores(p);
});

for (const caso of ['borrador', 'zip', 'ficha']) {
  test('atrás durante la renovación conserva la vista y su enlace al volver a ' + caso, { skip: !hayFuente }, async t => {
    const p = await preparar(t, caso);
    const posicion = () => p.evaluate(() => ({ vista: history.state?.dele, url: location.href }));
    const antes = await posicion();
    await p.goBack();
    await p.keyboard.press('Escape');
    assert.ok(await p.isVisible(continuar));
    p.estado.email = 'ana@example.com';
    await p.click(continuar);
    await p.waitForSelector('dialog[open]:has(#leave) [role=status]:has-text("misma cuenta")');
    p.estado.email = cuenta;
    await p.click(continuar);
    await p.waitForSelector('#leave', { state: 'detached' });
    assert.deepEqual(await posicion(), antes);
    if (caso === 'borrador') {
      assert.equal(await p.inputValue('#entry [name=title]'), borrador);
      assert.ok(await p.locator('#entry [name=title]:focus').count());
      await p.click('#entry [type=submit]');
      await aviso(p, 'Tarea creada');
    } else if (caso === 'zip') {
      assert.ok(await p.isVisible('#zip pre'));
      await p.goBack();
      await p.waitForSelector('#zip .fileOpen');
      await p.goBack();
      await p.waitForSelector('#zip', { state: 'hidden' });
      await p.waitForSelector('.fileOpen:has-text("Curso.zip")');
    } else {
      assert.ok(await p.isVisible('#task'));
      await p.goBack();
      await p.waitForSelector('#task', { state: 'hidden' });
      assert.equal(new URL(p.url()).hash, '');
    }
    sinErrores(p);
  });
}
