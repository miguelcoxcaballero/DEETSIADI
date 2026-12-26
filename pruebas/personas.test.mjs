import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { seguro, abrirArea, aceptarGestion, nuevaTarea, aviso, personales, sinErrores } from './ayuda.mjs';
const J = 'direccion@example.com', C = 'coordina@example.com', A = 'ana@example.com', L = 'luis@example.com', X = 'carla@example.com', F = 'fuera@example.com', N = 'nuria@example.com';
let m;
before(async () => { if (hayFuente) m = await montar(); });
after(() => m?.cerrar());
const invitar = async (p, correos, coordinar) => {
  await p.click(`[data-people=invite]${coordinar ? '[data-leader="1"]' : ':not([data-leader="1"])'}`);
  for (const e of correos) { await p.fill('#invitePanel .chips input', e); await p.press('#invitePanel .chips input', 'Enter'); }
  await p.click('#invitePanel [type=submit]');
};

test('la coordinación invita, la administración acepta y la persona entra', { skip: !hayFuente }, async () => {
  const c = await seguro(await m.entrar(C));
  await abrirArea(c, 'comu', 'Personas');
  await c.waitForSelector('#people .person');
  await invitar(c, [F]);
  await aceptarGestion(c);
  await aviso(c, 'cuando la administración acepte');
  assert.equal(m.drive.rol(m.drive.archivos.get(m.drive.ids.raiz), F), undefined);
  assert.equal(m.drive.rol(m.drive.archivos.get(m.drive.ids.comu), F), 'reader');

  const j = await seguro(await m.entrar(J));
  await j.waitForSelector('#membersLink .count');
  await j.click('#membersLink');
  await j.click(`[data-request="${F}"][data-accept="1"]`);
  await aceptarGestion(j);
  await aviso(j, 'Acceso concedido');
  assert.equal(m.drive.rol(m.drive.archivos.get(m.drive.ids.raiz), F), 'reader');
  await j.waitForSelector('.requests', { state: 'detached' });

  const f = await seguro(await m.entrar(F));
  await abrirArea(f, 'comu', 'Personas');
  await f.waitForSelector('#people .person');
  const nombres = await f.locator('#people .who strong').allTextContents();
  assert.ok(nombres.some(n => n.startsWith('Diego Ferrer')) && nombres.some(n => /Pablo|fuera/.test(n)), nombres.join());
  assert.equal(await f.locator('[data-people=invite],[data-person]').count(), 0, 'un miembro no puede gestionar');
  sinErrores(c, j, f);
});

test('dar y quitar la coordinación cambia el acceso a las carpetas privadas', { skip: !hayFuente }, async () => {
  const j = await seguro(await m.entrar(J, { scopes: undefined }));
  await abrirArea(j, 'comu', 'Tareas');
  await nuevaTarea(j, { titulo: 'Folleto', gente: [A] });
  await aviso(j, 'Tarea asignada');
  const carpeta = () => personales(m.drive, 'Folleto').carpetas[0];
  assert.equal(m.drive.rol(carpeta(), L), undefined);
  await j.click('#classHead [data-tab=Personas]');
  await j.click(`[data-person="${L}"]`);
  await j.click('#popMenu button:has-text("Hacer coordinador")');
  await j.click('#ask .primary');
  await aceptarGestion(j);
  await aviso(j, 'ya coordina');
  assert.equal(m.drive.rol(m.drive.archivos.get(m.drive.ids.comu), L), 'writer');
  assert.equal(m.drive.rol(carpeta(), L), 'writer');
  await j.click(`[data-person="${L}"][data-leader="1"]`);
  await j.click('#popMenu button:has-text("Pasar a miembro")');
  await j.click('#ask .primary');
  await aviso(j, 'ya es miembro');
  assert.equal(m.drive.rol(m.drive.archivos.get(m.drive.ids.comu), L), 'reader');
  assert.equal(m.drive.rol(carpeta(), L), undefined);
  // Sin seguir en la intranet no conserva ningún acceso.
  await j.click('#membersLink');
  await j.waitForSelector(`#members [data-person="${A}"]`);
  await j.click(`#members [data-person="${A}"]`);
  await j.click('#popMenu .danger');
  await j.click('#ask .primary');
  await aviso(j, 'ya no está en la intranet');
  for (const f of m.drive.archivos.values()) assert.ok(m.drive.rol(f, A) === undefined || m.drive.rol(f, A) === 'owner', f.name);
  sinErrores(j);
});

test('cancelar el permiso de Google no cambia nada y quitar a varias personas a la vez', { skip: !hayFuente }, async () => {
  const j = await seguro(await m.entrar(J));
  await abrirArea(j, 'depo', 'Personas');
  await j.waitForSelector('[data-pick-all]');
  await invitar(j, [N]);
  await j.click('#manageAccess [data-cancel]');
  await aviso(j, 'Sin ese permiso');
  assert.equal(m.drive.rol(m.drive.archivos.get(m.drive.ids.raiz), N), undefined);
  await j.check(`[data-pick="${X}"]`);
  await j.check(`[data-pick="${C}"]`);
  await j.click('[data-people=actions]');
  await j.click('#popMenu .danger');
  await j.click('#ask .primary');
  await aceptarGestion(j);
  await aviso(j, 'Ya no están en el área');
  assert.equal(await j.locator(`[data-pick="${X}"]`).count(), 0);
  assert.equal(m.drive.rol(m.drive.archivos.get(m.drive.ids.raiz), X), 'reader', 'sigue en la intranet');
  sinErrores(j);
});
