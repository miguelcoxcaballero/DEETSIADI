// La ilustración del acceso se ve sin haber entrado nunca.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 97 78" width="97" height="78"><title>a </script><script>window.malo=1</script></title><rect width="97" height="78" fill="#125994"/></svg>'.replace('<script>window.malo=1</script>', '').replace('</script>', '&lt;/script&gt;');
const datos = { name: 'Mi equipo', subtitle: 'Hola', accent: '#125994', align: 'right', logo: '', id: 'portada-uno', type: 'image/svg+xml' };

test('en un navegador nuevo se ve la portada antes de la contraseña y en el paso de Google', { skip: !hayFuente }, async t => {
  const m = await montar({ portada: { datos, svg } });
  t.after(() => m.cerrar());
  const p = await (await m.navegador.newContext({ locale: 'es-ES' })).newPage(), errores = [];
  p.on('pageerror', e => errores.push(e.message));
  await p.goto(m.web);
  const visible = () => p.waitForFunction(() => { const i = document.querySelector('#loginBackground img'); return i?.naturalWidth > 0 && i.getBoundingClientRect().width > 100; });
  await visible();
  assert.equal(await p.textContent('h1'), 'Mi equipo');
  await p.reload();
  await visible();
  await p.fill('#clave', 'prueba');
  await p.click('[type=submit]');
  await p.waitForSelector('#googleLogin:not([disabled])', { timeout: 20000 });
  await visible();
  assert.deepEqual(errores, []);
});
