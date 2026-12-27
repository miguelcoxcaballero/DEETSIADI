// La papelera de cada área muestra las mismas tareas que podía ver cada persona en su tablón.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, nuevaTarea, aviso, sinErrores } from './ayuda.mjs';

test('la papelera de un área no muestra ni cuenta el encargo de otra persona', { skip: !hayFuente }, async t => {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, raiz = d.archivos.get(d.ids.raiz), area = d.archivos.get(d.ids.comu);
  const admin = raiz.permisos.find(r => r.role === 'owner').email;
  const [recibe, otra] = raiz.permisos.filter(r => r.role === 'reader' && d.rol(area, r.email) === 'reader').map(r => r.email);
  const p = await m.entrar(admin);
  await abrirArea(p, 'comu', 'Tareas');
  await nuevaTarea(p, { titulo: 'Corregir el cartel', texto: 'Borrador por revisar', gente: [recibe], avisar: false });
  await aviso(p, 'Tarea asignada');
  await p.click('#task [data-options]');
  await p.click('#commands [data-bin]');
  await aviso(p, 'En la papelera');
  const q = await m.entrar(otra, { movil: true, ancho: 390, alto: 820 });
  await abrirArea(q, 'comu');
  const papelera = '#content [data-tab=Papelera]';
  assert.equal(await q.locator(papelera).count(), 0, 'la tarea no asignada aparece en el contador');
  await p.click('#classHead [data-tab=Tablón]');
  await p.click('.announce');
  await p.fill('#entry [name=title]', 'Cambio de aula');
  await p.click('#entry [type=submit]');
  await aviso(p, 'Publicado');
  await p.click('.notice:has-text("Cambio de aula") [data-options]');
  await p.click('#commands [data-bin]');
  await aviso(p, 'En la papelera');
  await q.waitForSelector(papelera);
  assert.match(await q.innerText(papelera), /\(1\)/);
  await q.click(papelera);
  await q.waitForSelector('#content .notice:has-text("Cambio de aula")');
  assert.doesNotMatch(await q.innerText('#content'), /Corregir el cartel|Borrador por revisar/);
  const r = await m.entrar(recibe);
  await abrirArea(r, 'comu');
  for (const pagina of [p, r]) {
    assert.match(await pagina.innerText(papelera), /\(2\)/);
    await pagina.click(papelera);
    await pagina.waitForSelector('#content .notice:has-text("Cambio de aula")');
    assert.match(await pagina.innerText('#content'), /Borrador por revisar/);
  }
  assert.equal(await r.locator('[data-restore-post]').count(), 0);
  await p.click('#content article:has-text("Corregir el cartel") [data-restore-post]');
  await aviso(p, 'Restaurada');
  await r.waitForSelector('#content article:has-text("Corregir el cartel")', { state: 'detached' });
  await r.click('#content [data-tab=Tablón]');
  await r.waitForSelector('#content article:has-text("Corregir el cartel")');
  await q.click('#content [data-tab=Tablón]');
  assert.doesNotMatch(await q.innerText('#content'), /Corregir el cartel/);
  sinErrores(p, q, r);
});
