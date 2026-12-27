// El navegador no debe pedir un favicon al servidor ni usar un fichero que no es una imagen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';

async function iniciar(t) {
  const portada = { datos: { name: 'Mi equipo' }, svg: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>' };
  const m = await montar({ portada });
  t.after(() => m.cerrar());
  const p = await (await m.navegador.newContext()).newPage(), errores = [];
  p.on('pageerror', e => errores.push(e.message));
  p.on('request', r => { if (new URL(r.url()).pathname === '/favicon.ico') errores.push('favicon externo'); });
  await p.addInitScript(() => {
    window.bloqueadas = [];
    addEventListener('securitypolicyviolation', e => {
      if (e.effectiveDirective === 'img-src') bloqueadas.push(e.effectiveDirective);
    });
  });
  const abrir = async () => {
    await p.goto(m.web);
    await p.waitForSelector('#clave');
  };
  const avanzar = async () => {
    await p.fill('#clave', 'prueba');
    await p.press('#clave', 'Enter');
    await p.waitForSelector('#googleLogin:not([disabled])');
  };
  const verificar = async () => {
    assert.equal(await p.locator('link[rel=icon]').count(), 1);
    assert.deepEqual(await p.evaluate(() => bloqueadas), []);
    assert.deepEqual(errores, []);
    return p.locator('link[rel=icon]').getAttribute('href');
  };
  return { p, abrir, avanzar, verificar };
}

test('sin logo, los dos pasos evitan la petición automática de favicon', { skip: !hayFuente }, async t => {
  const { abrir, avanzar, verificar } = await iniciar(t);
  await abrir();
  assert.equal(await verificar(), 'data:,');
  await avanzar();
  assert.equal(await verificar(), 'data:,');
});

test('la pestaña utiliza el logo de la portada solo cuando ya se ha podido abrir', { skip: !hayFuente }, async t => {
  const { p, abrir, avanzar, verificar } = await iniciar(t);
  await p.addInitScript(() => {
    Cache.prototype.match = async () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 8;
      canvas.getContext('2d').fillRect(1, 1, 6, 6);
      const logo = sessionStorage.roto ? 'data:image/png;base64,QQ==' : canvas.toDataURL();
      const datos = new FormData();
      datos.append('brand', JSON.stringify({ name: 'Personalizada', logo }));
      return new Response(datos);
    };
  });
  await abrir();
  await p.waitForFunction(() => document.querySelector('.loginMark')?.naturalWidth === 8);
  const logo = await p.locator('.loginMark').getAttribute('src');
  assert.equal(await verificar(), logo);
  await avanzar();
  await p.waitForFunction(() => document.querySelector('.loginMark')?.naturalWidth === 8);
  assert.equal(await verificar(), logo);
  await p.evaluate(() => { sessionStorage.roto = '1'; });
  await abrir();
  await p.waitForFunction(() => document.querySelector('h1')?.textContent === 'Personalizada' && !document.querySelector('.loginMark'));
  assert.equal(await verificar(), 'data:,');
});
