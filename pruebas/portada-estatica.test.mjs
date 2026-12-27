import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';

test('la portada con movimiento reducido conserva las partes que aparecen al final de la entrada SVG', { skip: !hayFuente }, async t => {
  const portada = {
    datos: { name: 'Portada de prueba', align: 'right' },
    svg: `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
        width="600" height="100" viewBox="0 0 600 100">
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
      <rect id="letras" x="300" width="100" height="100" opacity="0"/>
      <rect id="sello" x="400" width="100" height="100" display="none"/>
      <rect id="ajeno" x="500" width="100" height="100" visibility="hidden"/>
      <animate href="#letras" attributeName="opacity" values="0;1" dur="1s" fill="freeze"/>
      <set xlink:href="#sello" attributeName="display" to="inline" begin="1s" fill="freeze"/>
      <set href="otro.svg#ajeno" attributeName="visibility" to="visible" fill="freeze"/>
      <set href="#ausente" attributeName="opacity" to="0" fill="freeze"/>
    </svg>`
  };
  const m = await montar({ portada });
  t.after(() => m.cerrar());
  const p = await (await m.navegador.newContext({ reducedMotion: 'reduce' })).newPage();
  const comprobar = async () => {
    const dibujo = p.locator('#loginBackground img');
    await p.waitForFunction(() => document.querySelector('#loginBackground img')?.naturalWidth === 600);
    const opacidad = await dibujo.evaluate(async i => {
      await i.decode();
      const c = document.createElement('canvas'), ctx = c.getContext('2d');
      c.width = i.naturalWidth;
      ctx.drawImage(i, 0, 0, i.naturalWidth, i.naturalHeight);
      return [50, 150, 250, 350, 450, 550].map(x => ctx.getImageData(x, 50, 1, 1).data[3]);
    });
    assert.deepEqual(opacidad, [255, 255, 255, 255, 255, 0]);
  };
  await p.goto(m.web);
  await comprobar();
  await p.fill('#clave', 'prueba');
  await p.press('#clave', 'Enter');
  await p.waitForSelector('#googleLogin:not([disabled])');
  await comprobar();
});
