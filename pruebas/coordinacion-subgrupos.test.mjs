// Todas las cuentas, los permisos y las carpetas están en el Drive simulado.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, aceptarGestion, aviso, nuevaTarea, personales, seguro, sinErrores } from './ayuda.mjs';

const nombre = 'Equipo de vídeo';
const sub = '.tile:has-text("' + nombre + '")';

async function escenario(t) {
  const m = await montar();
  t.after(() => m.cerrar());
  const { drive } = m;
  const padre = drive.archivos.get(drive.ids.comu);
  const coordinacion = padre.permisos.find(p => p.role === 'writer').email;
  const titular = padre.permisos.find(p => p.role === 'owner').email;
  const [local, miembro, otra] = [...drive.efectivos(padre)].filter(([, p]) => p.role === 'reader').map(([email]) => email);
  const admin = await seguro(await m.entrar(titular));
  await abrirArea(admin, 'comu', 'Subgrupos');
  await admin.click('#create');
  if (await admin.isVisible('#newSubgroup')) await admin.click('#newSubgroup');
  await admin.fill('#subgroupName', nombre);
  await admin.click('#subgroupSubmit');
  await admin.waitForSelector('header.banner h1:has-text("' + nombre + '"), ' + sub);
  if (await admin.isVisible(sub)) await admin.click(sub);
  const carpeta = [...drive.archivos.values()].find(f => f.parents.includes(padre.id) && f.name === nombre);
  assert.ok(carpeta);
  const personal = titulo => personales(drive, titulo).carpetas[0];
  return { m, drive, padre, carpeta, admin, titular, local, miembro, otra, coordinacion, personal };
}

test('quien solo coordina un subgrupo organiza sus tareas sin editar el área', { skip: !hayFuente }, async t => {
  const { m, drive, padre, carpeta, admin, local, miembro, otra, coordinacion, personal } = await escenario(t);
  drive.dar(carpeta.id, local, 'writer');
  assert.equal(drive.rol(padre, local), 'reader');
  const p = await seguro(await m.entrar(local, { ancho: 390, alto: 844, movil: true }));
  await abrirArea(p, 'comu', 'Tareas');
  assert.equal(await p.isVisible('#create'), false);
  assert.equal(await p.isVisible('.createPill'), false);
  await p.tap('#classHead [data-tab=Subgrupos]');
  assert.equal(await p.isVisible('#create'), false);
  await p.tap(sub);
  await p.tap('#classHead [data-tab=Tareas]');
  assert.equal(await p.isVisible('#classHead [data-tab=Subgrupos]'), false);
  const titulo = 'Preparar el vídeo';
  await nuevaTarea(p, { titulo, gente: [miembro] });
  await aviso(p, 'Tarea asignada');
  const entrega = personal(titulo);
  assert.equal(drive.rol(entrega, local), 'owner');
  assert.equal(drive.rol(entrega, coordinacion), 'writer');
  assert.equal(drive.rol(entrega, miembro), 'writer');
  assert.equal(drive.rol(entrega, otra), undefined);
  assert.equal(drive.rol(padre, local), 'reader');
  assert.equal(drive.rol(drive.archivos.get(drive.ids.comuTareas), local), 'reader');
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  sinErrores(p, admin);
});

test('dar y quitar coordinación del subgrupo conserva las carpetas privadas del área separadas', { skip: !hayFuente }, async t => {
  const { m, drive, padre, carpeta, admin, titular, local, miembro, personal } = await escenario(t);
  const j = await seguro(await m.entrar(titular));
  await abrirArea(j, 'comu', 'Tareas');
  await nuevaTarea(j, { titulo: 'Tarea de área', gente: [miembro] });
  await aviso(j, 'Tarea asignada');
  await admin.click('#classHead [data-tab=Tareas]');
  await nuevaTarea(admin, { titulo: 'Tarea de subgrupo', gente: [miembro] });
  await aviso(admin, 'Tarea asignada');
  const a = personal('Tarea de área'), b = personal('Tarea de subgrupo');
  assert.equal(drive.rol(a, local), undefined);
  assert.equal(drive.rol(b, local), undefined);
  await admin.click('#classHead [data-tab=Personas]');
  await admin.click('[data-person="' + local + '"]');
  await admin.click('#popMenu button:has-text("Hacer coordinador")');
  await admin.click('#ask .primary');
  await admin.waitForSelector('#manageAccess[open], #toast:popover-open:has-text("ya coordina")');
  if (await admin.isVisible('#manageAccess')) await aceptarGestion(admin);
  await aviso(admin, 'ya coordina');
  assert.equal(drive.rol(carpeta, local), 'writer');
  assert.equal(drive.rol(padre, local), 'reader');
  assert.equal(drive.rol(a, local), undefined);
  assert.equal(drive.rol(b, local), 'writer');
  await admin.click('[data-leader="1"][data-person="' + local + '"]');
  await admin.click('#popMenu button:has-text("Pasar a miembro")');
  await admin.click('#ask .primary');
  await aviso(admin, 'ya es miembro');
  assert.equal(drive.rol(carpeta, local), 'reader');
  assert.equal(drive.rol(b, local), undefined);
  assert.equal(drive.rol(b, miembro), 'writer');
  sinErrores(j, admin);
});
