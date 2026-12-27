// Un aviso dura unos segundos: mientras tanto se tiene que poder pulsar el menú.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, aviso, nuevaTarea, sinErrores } from './ayuda.mjs';

test('un aviso no tapa ningún acceso del menú, plegado o desplegado', { skip: !hayFuente }, async t => {
  const m = await montar();
  t.after(() => m.cerrar());
  const raiz = m.drive.archivos.get(m.drive.ids.raiz);
  const p = await m.entrar(raiz.permisos.find(r => r.role === 'owner').email);
  await abrirArea(p, 'comu', 'Tareas');
  await nuevaTarea(p, { titulo: 'Informe', gente: [raiz.permisos.find(r => r.role === 'reader').email], avisar: false });
  await aviso(p, 'Tarea asignada');
  const tapados = () => p.evaluate(() => {
    const a = document.querySelector('#toast').getBoundingClientRect();
    if (!a.width) return ['sin aviso'];
    return [...document.querySelectorAll('nav button, nav a')].filter(n => {
      const r = n.getBoundingClientRect();
      return r.width && r.right > a.left && r.left < a.right && r.bottom > a.top && r.top < a.bottom;
    }).map(n => n.id || n.textContent);
  });
  for (const [width, height] of [[1280, 800], [1024, 560], [800, 600]]) {
    await p.setViewportSize({ width, height });
    assert.deepEqual(await tapados(), [], width + ' px');
  }
  await p.setViewportSize({ width: 1280, height: 800 });
  await p.click('#menu');
  await p.waitForFunction(() => document.querySelector('nav').getBoundingClientRect().width > 260);
  assert.deepEqual(await tapados(), [], 'desplegado');
  sinErrores(p);
});
