import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';

for (const movil of [true, false]) {
  test('mostrar la contraseña conserva la selección y al enviar se oculta en ' + (movil ? 'móvil' : 'escritorio'), { skip: !hayFuente }, async t => {
    const m = await montar();
    t.after(() => m.cerrar());
    const contexto = await m.navegador.newContext({
      hasTouch: movil, isMobile: movil, viewport: movil ? { width: 390, height: 844 } : { width: 1280, height: 800 }
    });
    const p = await contexto.newPage();
    await p.goto(m.web);
    const campo = p.locator('#clave'), ojo = p.locator('#ver');
    await campo.fill('clave de ejemplo');
    await campo.evaluate(c => c.setSelectionRange(3, 8));
    if (movil) await ojo.tap(); else await ojo.click();
    assert.deepEqual(await campo.evaluate(c => [c.type, document.activeElement === c, c.selectionStart, c.selectionEnd]), ['text', true, 3, 8]);
    assert.equal(await ojo.getAttribute('aria-label'), 'Ocultar contraseña');
    await p.keyboard.press('Enter');
    await p.waitForSelector('#aviso:not(:empty)', { timeout: 5000 });
    assert.equal(await campo.getAttribute('type'), 'password');
    assert.equal(await campo.inputValue(), 'clave de ejemplo');
    assert.equal(await ojo.getAttribute('aria-label'), 'Mostrar contraseña');
  });
}

test('el botón funciona con teclado y la clave no queda a la vista al salir', { skip: !hayFuente }, async t => {
  const m = await montar();
  t.after(() => m.cerrar());
  const p = await (await m.navegador.newContext()).newPage();
  await p.goto(m.web);
  await p.fill('#clave', 'ejemplo');
  await p.focus('#ver');
  await p.keyboard.press('Space');
  assert.equal(await p.getAttribute('#clave', 'type'), 'text');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'ver');
  await p.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
  assert.equal(await p.getAttribute('#clave', 'type'), 'password');
  await p.keyboard.press('Enter');
  assert.equal(await p.getAttribute('#clave', 'type'), 'text');
  await p.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  assert.equal(await p.getAttribute('#clave', 'type'), 'password');
  assert.equal(await p.inputValue('#clave'), 'ejemplo');
});
