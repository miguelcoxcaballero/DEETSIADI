// La ilustración debe seguir en pantalla entre la contraseña y Google.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';

const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="72" height="48"><style>@keyframes ver{from{opacity:0}}rect{animation:ver 1s}</style><rect width="72" height="48"/></svg>';
const portada = { datos: { name: 'Mi equipo', align: 'right' }, svg };
const esperarImagen = p => p.waitForFunction(() => document.querySelector('#loginBackground img')?.naturalWidth > 0);

async function iniciar(t, modo) {
  const m = await montar({ portada });
  t.after(() => m.cerrar());
  const c = await m.navegador.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, reducedMotion: modo });
  await m.drive.conectar(c, () => ({ email: 'ana@example.com' }));
  const p = await c.newPage();
  const errores = [];
  p.on('pageerror', e => errores.push(e.message));
  await p.addInitScript(() => {
    window.portadas = { creadas: 0, retiradas: 0 };
    const urls = new Set();
    const crear = URL.createObjectURL.bind(URL), quitar = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = blob => {
      const url = crear(blob);
      if (blob.type === 'image/svg+xml') { urls.add(url); portadas.creadas++; }
      return url;
    };
    URL.revokeObjectURL = url => {
      if (urls.delete(url)) portadas.retiradas++;
      quitar(url);
    };
  });
  const abrir = async (titulo = portada.datos.name) => {
    await p.goto(m.web);
    await p.waitForFunction(texto => document.querySelector('form h1')?.textContent === texto, titulo);
    await esperarImagen(p);
    await p.evaluate(() => {
      window.imagenInicial = document.querySelector('#loginBackground img');
      // Aunque sea el mismo elemento, si se desconecta se para la reproducción del vídeo.
      const fondo = imagenInicial.parentElement;
      window.cortes = 0;
      const comprobar = new MutationObserver(cambios => {
        for (const cambio of cambios) {
          if ([...cambio.removedNodes].some(n => n === imagenInicial || n === fondo || n.contains(fondo))) cortes++;
        }
      });
      comprobar.observe(document.body, { childList: true, subtree: true });
    });
    await p.fill('#clave', 'prueba');
    await p.press('#clave', 'Enter');
    await p.waitForSelector('#googleLogin:not([disabled])');
    await esperarImagen(p);
    assert.equal(await p.evaluate(() => cortes), 0);
    assert.equal(await p.locator('#clave').count(), 0);
    assert.equal(await p.locator('#googleLogin').count(), 1);
  };
  return { p, abrir, errores };
}

for (const modo of ['no-preference', 'reduce']) {
  test('el dibujo no se carga dos veces y se libera al entrar (' + modo + ')', { skip: !hayFuente }, async t => {
    const { p, abrir, errores } = await iniciar(t, modo);
    await abrir();
    assert.equal(await p.evaluate(() => imagenInicial === document.querySelector('#loginBackground img')), true);
    assert.deepEqual(await p.evaluate(() => portadas), { creadas: 1, retiradas: 0 });
    await p.click('#googleLogin');
    await p.waitForSelector('.tile:not(.skeleton *)');
    assert.deepEqual(await p.evaluate(() => portadas), { creadas: 1, retiradas: 1 });
    assert.equal(await p.locator('#loginBackground').count(), 0);
    assert.deepEqual(errores, []);
  });
}

test('la portada personalizada sigue atendiendo a la reducción de movimiento tras el cambio', { skip: !hayFuente }, async t => {
  const { p, abrir, errores } = await iniciar(t, 'no-preference');
  await p.addInitScript(texto => {
    Cache.prototype.match = async () => {
      // La caché responde después de la imagen pública. Es un cambio de portada legítimo.
      while (!document.querySelector('#loginBackground img')?.naturalWidth) await new Promise(requestAnimationFrame);
      const datos = new FormData();
      datos.append('brand', JSON.stringify({ name: 'Otra portada', align: 'left' }));
      datos.append('media', new Blob([texto], { type: 'image/svg+xml' }), 'fondo.svg');
      return new Response(datos);
    };
  }, svg);
  await abrir('Otra portada');
  assert.deepEqual(await p.evaluate(() => portadas), { creadas: 2, retiradas: 1 });
  assert.equal(await p.getAttribute('main', 'data-align'), 'left');
  assert.equal(await p.evaluate(() => imagenInicial === document.querySelector('#loginBackground img')), true);
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.waitForFunction(() => portadas.creadas === 3);
  await esperarImagen(p);
  assert.deepEqual(await p.evaluate(() => portadas), { creadas: 3, retiradas: 2 });
  assert.equal(await p.locator('#loginBackground img').count(), 1);
  assert.deepEqual(errores, []);
});

test('un fondo que termina de leerse tras entrar no intenta sustituir la portada ya cerrada', { skip: !hayFuente }, async t => {
  const { p, abrir, errores } = await iniciar(t, 'reduce');
  await p.addInitScript(() => {
    Cache.prototype.match = async () => {
      const lienzo = document.createElement('canvas');
      lienzo.width = lienzo.height = 2;
      const imagen = await new Promise(resolve => lienzo.toBlob(resolve));
      const datos = new FormData();
      datos.append('brand', JSON.stringify({ name: 'Fondo local', align: 'right' }));
      datos.append('media', imagen, 'fondo.png');
      return new Response(datos);
    };
    const cortar = Blob.prototype.slice;
    Blob.prototype.slice = function (...args) {
      const datos = cortar.apply(this, args);
      if (this.type === 'image/png') datos.arrayBuffer = async () => {
        await new Promise(resolve => { window.soltarFondo = resolve; });
        throw new Error('La lectura local se interrumpió');
      };
      return datos;
    };
  });
  await abrir('Fondo local');
  await p.waitForFunction(() => window.soltarFondo);
  await p.click('#googleLogin');
  await p.waitForSelector('.tile:not(.skeleton *)');
  await p.evaluate(async () => {
    soltarFondo();
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
  assert.equal(await p.locator('#loginBackground').count(), 0);
  assert.deepEqual(errores, []);
});
