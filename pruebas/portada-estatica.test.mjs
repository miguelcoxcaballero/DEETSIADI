import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';

test('la portada con movimiento reducido conserva las partes que aparecen al final de la entrada SVG', { skip: !hayFuente }, async t => {
  const portada = {
    datos: { name: 'Portada de prueba', align: 'right' },
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100" viewBox="0 0 300 100">
      <g opacity="0">
        <animate attributeName="opacity" begin="0.5s" dur="1s" from="0" to="1" fill="freeze"/>
        <rect width="100" height="100" fill-opacity="0">
          <animate attributeName="fill-opacity" values="0;0.5;1;" dur="1s" fill="freeze"/>
        </rect>
      </g>
      <rect x="100" width="100" height="100" visibility="hidden">
        <set attributeName="visibility" begin="1.5s" to="visible" fill="freeze"/>
      </rect>
      <circle cx="250" cy="50" r="40">
        <animate attributeName="opacity" values="1;0.5;0" dur="2s" fill="freeze" repeatCount="indefinite"/>
        <set attributeName="visibility" to="hidden" fill="freeze" begin="indefinite"/>
      </circle>
    </svg>`
  };
  const m = await montar({ portada });
  t.after(() => m.cerrar());
  const p = await (await m.navegador.newContext({ reducedMotion: 'reduce' })).newPage();
  const comprobar = async () => {
    const dibujo = p.locator('#loginBackground img');
    await p.waitForFunction(() => document.querySelector('#loginBackground img')?.naturalWidth === 300);
    const opacidad = await dibujo.evaluate(async i => {
      await i.decode();
      const c = document.createElement('canvas'), ctx = c.getContext('2d');
      ctx.drawImage(i, 0, 0);
      return [50, 150, 250].map(x => ctx.getImageData(x, 50, 1, 1).data[3]);
    });
    assert.deepEqual(opacidad, [255, 255, 255]);
  };
  await p.goto(m.web);
  await comprobar();
  await p.fill('#clave', 'prueba');
  await p.press('#clave', 'Enter');
  await p.waitForSelector('#googleLogin:not([disabled])');
  await comprobar();
});
