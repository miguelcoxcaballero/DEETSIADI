import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, sinErrores } from './ayuda.mjs';

test('la marca de la pestaña activa no tapa el nombre al girar el móvil', { skip: !hayFuente }, async t => {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive;
  const admin = d.archivos.get(d.ids.raiz).permisos.find(r => r.role === 'owner').email;
  const p = await m.entrar(admin, { movil: true, ancho: 375, alto: 812 });
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await abrirArea(p, 'comu');
  const botones = p.locator('#classHead [data-tab]');
  await botones.first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  for (const [width, height, tab] of [[375, 812, 'Tablón'], [568, 320, 'Tablón'], [320, 520, 'Subgrupos'],
    [760, 540, 'Calendario'], [760, 541, 'Tareas'], [761, 540, 'Personas'], [390, 844, 'Archivos']]) {
    await p.setViewportSize({ width, height });
    const enlace = p.locator('#classHead [data-tab="' + tab + '"]');
    await enlace.click();
    await p.locator('#classHead [data-tab="' + tab + '"][aria-current="page"]').waitFor();
    const problemas = await botones.evaluateAll(enlaces => {
      const mal = [];
      for (const b of enlaces) {
        const r = b.getBoundingClientRect();
        if (!b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))
          mal.push(b.dataset.tab + ' no se puede pulsar');
        const marca = b.querySelector('.indicator');
        if (!marca) continue;
        const rango = document.createRange();
        rango.selectNodeContents([...b.childNodes].find(n => n.nodeType === 3 && n.textContent.trim()));
        const texto = rango.getBoundingClientRect(), fondo = marca.getBoundingClientRect();
        if (texto.bottom > fondo.top && texto.top < fondo.bottom && texto.left < fondo.right &&
          texto.right > fondo.left && !(parseFloat(getComputedStyle(marca).zIndex) < 0))
          mal.push(b.dataset.tab + ' tapada');
      }
      return mal;
    });
    assert.deepEqual(problemas, [], width + ' × ' + height);
  }
  sinErrores(p);
});
