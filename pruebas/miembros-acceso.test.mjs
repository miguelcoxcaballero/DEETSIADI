// Se mantiene la lectura de la intranet al dejar de administrar la carpeta principal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { sinErrores } from './ayuda.mjs';

async function abrir(t) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, raiz = d.archivos.get(d.ids.raiz);
  const admin = raiz.permisos.find(r => r.role === 'reader').email;
  d.dar(raiz.id, admin, 'writer');
  const p = await m.entrar(admin);
  await p.click('#membersLink');
  await p.waitForSelector('#members [data-people=invite]');
  const cambiar = async role => {
    d.dar(raiz.id, admin, role);
    d.tocar(raiz);
    await p.evaluate(() => window.dispatchEvent(new Event('focus')));
  };
  return { p, d, cambiar };
}

for (const paso of ['lista', 'invitar', 'menú', 'confirmar']) {
  test('al dejar de administrar se cierra Miembros sin perder la sesión desde ' + paso, { skip: !hayFuente }, async t => {
    const { p, d, cambiar } = await abrir(t);
    if (paso === 'invitar') {
      await p.click('#members [data-people=invite]');
      await p.waitForSelector('#invitePanel[open]');
    } else if (paso === 'menú' || paso === 'confirmar') {
      await p.click('#members [data-person][data-leader=""]');
      await p.waitForSelector('#popMenu:visible');
      if (paso === 'confirmar') {
        await p.click('#popMenu button:has-text("Hacer administrador")');
        await p.waitForSelector('#ask[open]');
      }
    }
    const antes = d.correos.length;
    await cambiar('reader');
    await p.waitForFunction(() => !document.body.dataset.section && document.querySelector('#membersLink')?.hidden,
      null, { timeout: 8000 });
    await p.waitForSelector('main:not(.loading) .tile[data-area]');
    assert.equal(await p.locator('#members .person, #popMenu:visible, dialog[open]').count(), 0);
    assert.ok(await p.isHidden('#account'));
    assert.equal(await p.locator('#clave').count(), 0);
    assert.equal(d.correos.length, antes);
    if (paso === 'lista') {
      await cambiar('writer');
      await p.waitForSelector('#membersLink', { timeout: 9000 });
      await p.click('#membersLink');
      await p.waitForSelector('#members [data-people=invite]');
    }
    sinErrores(p);
  });
}
