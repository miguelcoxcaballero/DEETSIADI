import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';

const portada = {
  datos: { name: 'Portada vigente', align: 'right', id: 'mismo-dibujo' },
  svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 10"><rect width="12" height="10"/></svg>'
};

async function verificar(t, fallo, esperado = portada.datos.name) {
  const m = await montar({ portada });
  t.after(() => m.cerrar());
  const p = await (await m.navegador.newContext({ reducedMotion: 'reduce' })).newPage();
  const errores = [];
  p.on('pageerror', e => errores.push(e.message));
  await p.addInitScript(modo => {
    if (modo === 'bloqueada') {
      Object.defineProperty(window, 'caches', { get() { throw new DOMException('Sin almacenamiento', 'SecurityError') } });
    } else if (modo === 'lenta') {
      Cache.prototype.put = () => new Promise(() => {});
    } else {
      Cache.prototype.match = async () => {
        const datos = new FormData();
        datos.append('brand', JSON.stringify({
          name: modo === 'personal' ? 'Mi equipo' : 'Portada anterior',
          built: modo === 'anterior', id: 'mismo-dibujo', align: 'right'
        }));
        return new Response(datos);
      };
    }
  }, fallo);
  await p.goto(m.web);
  const comprobar = async paso => {
    const portadaLista = await p.waitForFunction(nombre =>
      document.querySelector('h1')?.textContent === nombre &&
      (nombre === 'Mi equipo' || document.querySelector('#loginBackground img')?.naturalWidth > 0),
    esperado, { timeout: 3500 }).then(() => true, () => false);
    assert.ok(portadaLista, paso + ': se ve «' + await p.textContent('h1') + '» sin la portada esperada');
  };
  await comprobar('contraseña');
  await p.fill('#clave', 'prueba');
  await p.press('#clave', 'Enter');
  await p.waitForSelector('#googleLogin:not([disabled])');
  await comprobar('Google');
  assert.deepEqual(errores, []);
}

for (const [modo, nombre] of [
  ['bloqueada', 'sin permiso para usar la caché'],
  ['lenta', 'si la escritura local no termina'],
  ['anterior', 'cuando cambia el título sin cambiar de dibujo'],
  ['personal', 'con la personalización del equipo por delante de la portada pública']
]) {
  test('la portada se conserva en ambos pasos ' + nombre, { skip: !hayFuente },
    t => verificar(t, modo, modo === 'personal' ? 'Mi equipo' : portada.datos.name));
}
