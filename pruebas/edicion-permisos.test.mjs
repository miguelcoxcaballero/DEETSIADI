// Una edición guardada en Archivos internos tiene su propio permiso de descarga.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, abrirTarea, sinErrores } from './ayuda.mjs';

test('la ficha abierta respeta el permiso de lectura de la edición aunque no cambie la versión', { skip: !hayFuente }, async t => {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, original = d.archivos.get(d.ids.tareaVieja), area = d.archivos.get(d.ids.comu);
  const coordina = area.permisos.find(x => x.role === 'writer').email;
  const lee = d.archivos.get(d.ids.raiz).permisos.find(x => x.role === 'reader' && d.rol(area, x.email) === 'reader').email;
  const c = await m.entrar(coordina);
  await abrirArea(c, 'comu', 'Tareas');
  await abrirTarea(c, 'Cartel de la jornada');
  await c.click('#task [data-options]');
  await c.click('#commands [data-edit]');
  const titulo = 'Calendario de montaje';
  await c.fill('#entry [name=title]', titulo);
  await c.click('#entry [type=submit]');
  await c.waitForSelector('#task h1:has-text("' + titulo + '")');
  const edicion = [...d.archivos.values()].find(f => f.appProperties.deleEdit && f.appProperties.post === original.id);
  assert.ok(edicion);
  const p = await m.entrar(lee);
  await abrirArea(p, 'comu', 'Tareas');
  await abrirTarea(p, titulo);
  const ficha = p.locator('#task h1', { hasText: titulo });
  await ficha.waitFor();
  let puede = false, consultas = 0, descargas = 0;
  const atender = d.atender.bind(d);
  d.atender = pet => {
    const datos = atender(pet);
    if (pet.method === 'GET' && d.fichas.get(pet.token)?.email === lee) {
      if (!puede && pet.url.includes(edicion.id) && datos.media) descargas++;
      for (const f of datos.files || []) if (f.id === edicion.id) {
        f.capabilities.canDownload = puede;
        consultas++;
      }
    }
    return datos;
  };
  await ficha.waitFor({ state: 'hidden', timeout: 9500 });
  assert.ok(consultas > 0);
  assert.equal(descargas, 0);
  assert.ok(await c.locator('#task h1', { hasText: titulo }).isVisible());
  puede = true;
  await ficha.waitFor({ timeout: 9500 });
  sinErrores(c, p);
});
