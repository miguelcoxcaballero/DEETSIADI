// La ficha de una tarea abierta respeta los mismos destinatarios que el tablón.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, abrirTarea, nuevaTarea, aviso, sinErrores } from './ayuda.mjs';

async function abrir(t, { coordina = false, movil = false } = {}) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, raiz = d.archivos.get(d.ids.raiz), area = d.archivos.get(d.ids.comu);
  const admin = raiz.permisos.find(r => r.role === 'owner').email;
  const [sale, sigue] = raiz.permisos.filter(r => r.role === 'reader' && d.rol(area, r.email) === 'reader').map(r => r.email);
  const cuenta = coordina ? area.permisos.find(r => r.role === 'writer').email : sale;
  const p = await m.entrar(admin);
  await abrirArea(p, 'comu', 'Tareas');
  await nuevaTarea(p, { titulo: 'Reparto de turnos', texto: 'Original', gente: coordina ? [sigue] : [sale, sigue], avisar: false });
  await aviso(p, 'Tarea asignada');
  const q = await m.entrar(cuenta, movil ? { movil, ancho: 390, alto: 820 } : {});
  await abrirArea(q, 'comu', 'Tareas');
  await abrirTarea(q, 'Reparto de turnos');
  await q.waitForSelector('#task .taskText:text("Original")');
  async function asignar(incluir = false) {
    await p.click('#task [data-options]');
    await p.click('#commands [data-edit]');
    await p.fill('#entry [name=text]', incluir ? 'Nueva convocatoria' : 'Solo para el otro turno');
    await p.click('#assignOpen');
    await p.setChecked('.pickList input[value="' + sale + '"]', incluir);
    await p.click('#assignPanel .primary');
    await p.waitForFunction(() => !document.querySelector('#toast').matches(':popover-open'));
    await p.click('#entry [type=submit]');
    await aviso(p, 'Tarea asignada');
  }
  return { p, q, d, cuenta, asignar };
}

async function cerrada(q) {
  await q.waitForFunction(() => {
    const texto = document.querySelector('#content')?.innerText || '';
    return /Esta tarea ya no está disponible|Solo para el otro turno/.test(texto);
  }, null, { timeout: 18000 });
  assert.equal(await q.locator('#task, #content [data-deliver]').count(), 0, 'la tarea sigue abierta');
  assert.doesNotMatch(await q.innerText('#content'), /Reparto de turnos|Original|Solo para el otro turno/);
}

test('quitar la asignación cierra la ficha abierta y volver a incluir a la persona la recupera', { skip: !hayFuente }, async t => {
  const { p, q, asignar } = await abrir(t);
  await asignar();
  await q.evaluate(() => dispatchEvent(new Event('focus')));
  await cerrada(q);
  await asignar(true);
  await q.evaluate(() => dispatchEvent(new Event('focus')));
  await q.waitForSelector('#task .taskText:text("Nueva convocatoria")');
  await q.waitForSelector('#task [data-deliver=entregada]:enabled');
  sinErrores(p, q);
});

test('la sesión y el botón atrás no recuperan una tarea que ya no te corresponde', { skip: !hayFuente }, async t => {
  const { p, q, asignar } = await abrir(t, { movil: true });
  await asignar();
  await q.reload();
  await cerrada(q);
  await q.click('#content [data-tab=Tareas]');
  await q.waitForSelector('#content [data-tab=Tareas]', { state: 'detached' });
  await q.waitForSelector('#classHead [data-tab=Tareas][aria-current=page]');
  assert.doesNotMatch(await q.innerText('#content'), /Reparto de turnos/);
  await q.goBack();
  await cerrada(q);
  sinErrores(p, q);
});

test('al perder la coordinación y recargar ya no se ve la tarea de otra persona', { skip: !hayFuente }, async t => {
  const { p, q, d, cuenta } = await abrir(t, { coordina: true });
  await q.click('#task [data-task-tab=work]');
  await q.waitForSelector('#task .works');
  d.dar(d.ids.comu, cuenta, 'reader');
  await q.reload();
  await q.waitForSelector('#task, #content :text("Esta tarea ya no está disponible")');
  assert.equal(await q.locator('#task').count(), 0);
  assert.doesNotMatch(await q.innerText('#content'), /Reparto de turnos|Original/);
  assert.equal(d.rol(d.archivos.get(d.ids.comu), cuenta), 'reader');
  sinErrores(p, q);
});
