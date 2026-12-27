import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { sinErrores } from './ayuda.mjs';

async function abrirFiltro(t, vista, movil) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, raiz = d.archivos.get(d.ids.raiz);
  const admin = raiz.permisos.find(r => r.role === 'owner').email;
  const lector = raiz.permisos.find(r => r.role === 'reader' &&
    d.rol(d.archivos.get(d.ids.comu), r.email) === 'reader').email;
  const p = await m.entrar(lector, { movil, ancho: movil ? 375 : 1366, alto: 812 });
  await p.click((movil ? '#dock' : '#sidebar') + ' [data-view="' + vista + '"]');
  const filtro = p.locator('#areaFilter');
  await filtro.locator('option[value=comu]').waitFor({ state: 'attached' });
  await filtro.focus();
  return { p, d, admin, filtro };
}

for (const [vista, movil] of [['Tareas', false], ['Calendario', true]]) {
  test('el filtro de ' + vista + ' conserva el foco al elegir un área', { skip: !hayFuente }, async t => {
    const { p, filtro } = await abrirFiltro(t, vista, movil);
    await filtro.selectOption('comu');
    assert.equal(await filtro.inputValue(), 'comu');
    assert.ok(await filtro.evaluate(s => s === document.activeElement));
    await filtro.selectOption('');
    assert.ok(await filtro.evaluate(s => s === document.activeElement));
    sinErrores(p);
  });

  test('una tarea nueva no interrumpe el filtro de ' + vista, { skip: !hayFuente }, async t => {
    const { p, d, admin, filtro } = await abrirFiltro(t, vista, movil);
    await filtro.selectOption('comu');
    await filtro.focus();
    const primera = await filtro.elementHandle();
    const fecha = vista === 'Calendario' ?
      await p.locator('.grid [aria-pressed=true]').getAttribute('data-day') : new Date().toISOString().slice(0, 10);
    d.crear(admin, 'Jornada.txt', d.ids.comuTareas, { mimeType: 'text/plain', appProperties: { deleItem: '1' },
      contenido: Buffer.from(['Tarea: Preparar la jornada', 'Creación: ' + fecha, 'Fecha: ' + fecha,
        'Hora: 10:00', 'Responsable: ', 'Enlace: ', '', ''].join('\n')) });
    await p.locator('#content .row-card').filter({ hasText: 'Preparar la jornada' }).waitFor({ timeout: 12000 });
    assert.equal(await filtro.inputValue(), 'comu');
    assert.ok(await primera.evaluate(s => s.isConnected && s === document.activeElement));
    sinErrores(p);
  });
}

test('si se retira el área se actualizan las opciones aunque el filtro tenga el foco', { skip: !hayFuente }, async t => {
  const { p, d, filtro } = await abrirFiltro(t, 'Tareas', false);
  await filtro.selectOption('comu');
  await filtro.focus();
  const area = d.archivos.get(d.ids.comu);
  area.trashed = true;
  d.tocar(area);
  await p.evaluate(() => dispatchEvent(new Event('focus')));
  await filtro.locator('option[value=comu]').waitFor({ state: 'detached', timeout: 12000 });
  assert.equal(await filtro.inputValue(), '');
  assert.ok(await filtro.evaluate(s => s === document.activeElement));
  assert.equal(await p.locator('#content .row-card').filter({ hasText: 'Cartel de la jornada' }).count(), 0);
  await p.click('#sidebar [data-view=Áreas]');
  assert.equal(await filtro.count(), 0);
  sinErrores(p);
});
