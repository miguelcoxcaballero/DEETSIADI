// Se mantiene el borrador mientras Drive retira o devuelve la edición.
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, sinErrores } from './ayuda.mjs';

async function comprobar(p, d) {
  const ficha = p.waitForResponse(r => r.ok() && new URL(r.url()).pathname.endsWith('/' + d.ids.raiz));
  await p.evaluate(() => window.dispatchEvent(new Event('focus')));
  await (await ficha).finished();
}

for (const zona of ['portada', 'área']) {
  test('el borrador de ' + zona + ' sigue abierto al perder y recuperar la edición', { skip: !hayFuente }, async t => {
    const m = await montar();
    t.after(() => m.cerrar());
    const d = m.drive, raiz = d.archivos.get(d.ids.raiz);
    const admin = raiz.permisos.find(r => r.role === 'reader').email;
    d.dar(raiz.id, admin, 'writer');
    const p = await m.entrar(admin);
    if (zona === 'portada') await p.click('#account');
    else {
      await p.click('.tile[data-area=comu]');
      await p.click('#editGroup');
    }
    const nombre = zona === 'portada' ? '#brandName' : '#groupName';
    await p.fill(nombre, 'Propuesta');
    await p.waitForSelector('#saveSettings:enabled');
    d.dar(raiz.id, admin, 'reader');
    await comprobar(p, d);
    await p.waitForSelector('#saveSettings:disabled', { timeout: 3000 });
    assert.match(await p.innerText('#settingsStatus'), /permiso.*carpeta principal/i);
    assert.equal(await p.inputValue(nombre), 'Propuesta');
    await p.fill(nombre, 'Propuesta nueva');
    assert.ok(await p.isDisabled('#saveSettings'));
    assert.match(await p.innerText('#settingsStatus'), /permiso/i);
    d.dar(raiz.id, admin, 'writer');
    await comprobar(p, d);
    await p.waitForSelector('#saveSettings:enabled', { timeout: 5000 });
    assert.equal(await p.innerText('#settingsStatus'), '');
    assert.equal(await p.inputValue(nombre), 'Propuesta nueva');
    assert.equal(await p.locator('#clave').count(), 0);
    sinErrores(p);
  });
}

test('quien edita solo su subgrupo conserva el cambio de color al volver a la pestaña', { skip: !hayFuente }, async t => {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, padre = d.archivos.get(d.ids.comu);
  const titular = padre.permisos.find(r => r.role === 'owner').email;
  const local = [...d.efectivos(padre)].find(([, r]) => r.role === 'reader')[0];
  const sub = d.crear(titular, 'Vídeo', padre.id, { appProperties: { subgroupId: 'sub-' + randomUUID() } });
  for (const nombre of ['Publicaciones', 'Tareas', 'Calendario']) d.crear(titular, nombre, sub);
  d.dar(sub, local, 'writer');
  assert.equal(d.rol(d.archivos.get(d.ids.raiz), local), 'reader');
  const p = await m.entrar(local);
  await abrirArea(p, 'comu', 'Subgrupos');
  await p.click('.tile:has-text("Vídeo")');
  await p.click('#editGroup');
  await p.fill('#groupColor', '#1b3655');
  await p.waitForSelector('#saveSettings:enabled');
  await comprobar(p, d);
  assert.ok(await p.isEnabled('#saveSettings'));
  await p.click('#saveSettings');
  await p.waitForSelector('#settings', { state: 'hidden' });
  await p.click('#editGroup');
  assert.equal(await p.inputValue('#groupColor'), '#1b3655');
  sinErrores(p);
});
