import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { seguro, abrirArea, aceptarGestion, nuevaTarea, abrirTarea, aviso, personales, sinErrores } from './ayuda.mjs';
const J = 'direccion@example.com', C = 'coordina@example.com', A = 'ana@example.com', L = 'luis@example.com', X = 'carla@example.com';
let m;
before(async () => { if (hayFuente) m = await montar(); });
after(() => m?.cerrar());

test('una tarea privada recorre asignar, entregar, devolver y volver a entregar', { skip: !hayFuente }, async () => {
  const c = await seguro(await m.entrar(C));
  await abrirArea(c, 'comu', 'Tareas');
  await nuevaTarea(c, { titulo: 'Fotos de la jornada', gente: [A, L], texto: 'Diez fotos.', tema: 'Jornadas' });
  // La coordinación no es dueña de la carpeta Tareas, pero sí de lo que crea: no necesita permiso extra.
  await aviso(c, 'Tarea asignada');
  const { tareas, carpetas } = personales(m.drive, 'Fotos de la jornada');
  assert.equal(tareas.length, 1);
  assert.equal(carpetas.length, 2);
  const [ana, luis] = [A, L].map(e => carpetas.find(f => f.appProperties.persona === e));
  assert.equal(m.drive.rol(ana, A), 'writer');
  assert.equal(m.drive.rol(ana, L), undefined, 'una persona no ve la carpeta de otra');
  assert.equal(m.drive.rol(ana, X), undefined);
  assert.equal(m.drive.rol(ana, J), 'writer', 'la dirección conserva el acceso');
  assert.equal(m.drive.rol(luis, L), 'writer');
  assert.equal(m.drive.rol(tareas[0], A), 'reader', 'fuera de su carpeta solo puede leer');
  assert.equal(m.drive.correos.length, 2);
  assert.match(m.drive.correos[0].mensaje, /#tarea=/);

  const enlace = m.drive.correos.find(x => x.para === A).mensaje.match(/#tarea=[\w-]+/)[0];
  const a = await seguro(await m.entrar(A, { hash: enlace }));
  await a.waitForSelector('#task .panel [data-attach]');
  assert.equal(await a.locator('#task h1').textContent(), 'Fotos de la jornada');
  await a.setInputFiles('#taskUpload', [{ name: 'foto 1.txt', mimeType: 'text/plain', buffer: Buffer.from('una') }, { name: 'foto 2.txt', mimeType: 'text/plain', buffer: Buffer.from('dos') }]);
  await a.waitForFunction(() => document.querySelectorAll('.panel [data-file]').length === 2);
  await a.click('[data-deliver=entregada]');
  await a.click('#ask .primary');
  await a.waitForSelector('.panel .state.done');

  await c.waitForSelector('.work .state.done', { timeout: 6000 });
  assert.match(await c.locator('.counts').textContent(), /1 entregada de 2/);
  assert.equal(await c.locator('.work [data-file]').count(), 2);
  await c.click(`[data-return="${A}"]`);
  await c.fill('#askNote textarea', 'Falta la foto del grupo.');
  await c.click('#ask .primary');
  await a.waitForSelector('.panel .state.back', { timeout: 6000 });
  await a.click('.panel [data-note]');
  await a.waitForSelector('#ask[open]');
  assert.equal(await a.locator('#askText').textContent(), 'Falta la foto del grupo.');
  await a.click('#ask .primary');
  await a.click('[data-deliver=entregada]');
  await a.click('#ask .primary');
  await c.waitForSelector('.work .state.done', { timeout: 6000 });
  // Archivos no enseña los ficheros internos.
  assert.equal(await a.locator('.panel [data-file]').count(), 2);

  const x = await seguro(await m.entrar(X));
  await abrirArea(x, 'comu', 'Tareas');
  await x.waitForSelector('.row-card');
  assert.equal(await x.getByText('Fotos de la jornada').count(), 0, 'quien no está asignado no la ve');
  sinErrores(a, c, x);
});

test('quitar a alguien de la tarea cierra su carpeta y conserva los archivos', { skip: !hayFuente }, async () => {
  const c = await seguro(await m.entrar(C));
  await abrirArea(c, 'comu', 'Tareas');
  await nuevaTarea(c, { titulo: 'Guion del vídeo', gente: [A, L], avisar: false });
  await aviso(c, 'Tarea asignada');
  const antes = m.drive.correos.length;
  const editar = async cambio => {
    await c.click('#task [data-options]');
    await c.click('#commands [data-edit]');
    await c.click('#assignOpen');
    await cambio();
    await c.click('#assignPanel .primary');
    await c.click('#entry [type=submit]');
  };
  await editar(() => c.uncheck(`.pickList input[value="${L}"]`));
  await aviso(c, 'Tarea asignada a Ana Navarro.');
  let luis = personales(m.drive, 'Guion del vídeo').carpetas.find(f => f.appProperties.persona === L);
  assert.equal(m.drive.rol(luis, L), undefined);
  assert.equal(luis.trashed, false);
  assert.equal(luis.appProperties.deleTipo, 'retirada');
  await editar(() => c.check(`.pickList input[value="${L}"]`));
  await aviso(c, 'Luis Ortega.');
  const todas = personales(m.drive, 'Guion del vídeo').carpetas;
  assert.equal(todas.length, 2, 'reutiliza la carpeta anterior');
  luis = todas.find(f => f.appProperties.persona === L);
  assert.equal(m.drive.rol(luis, L), 'writer');
  assert.equal(luis.appProperties.deleTipo, 'persona');
  assert.equal(m.drive.correos.length, antes, 'sin avisos si se desmarca el correo');
  sinErrores(c);
});

test('los fallos temporales de Drive no duplican carpetas ni pierden asignaciones', { skip: !hayFuente }, async () => {
  const c = await seguro(await m.entrar(C));
  await abrirArea(c, 'comu', 'Tareas');
  m.drive.fallos.push({ cuando: r => r.method === 'POST' && /permissions/.test(r.ruta), status: 403, reason: 'userRateLimitExceeded', veces: 2 },
    { cuando: r => r.method === 'GET' && /permissions/.test(r.ruta), status: 503, veces: 1 });
  await nuevaTarea(c, { titulo: 'Con cortes', gente: [A, L] });
  await aviso(c, 'Tarea asignada', 20000);
  let { tareas, carpetas } = personales(m.drive, 'Con cortes');
  assert.deepEqual([tareas.length, carpetas.length], [1, 2]);
  for (const f of carpetas) assert.equal(m.drive.rol(f, f.appProperties.persona), 'writer');
  // Un fallo que no se resuelve solo ofrece reintentar y completa lo que falta.
  await c.click('[data-tab="Tareas"]');
  m.drive.fallos.push({ cuando: r => r.method === 'POST' && /permissions/.test(r.ruta) && r.body?.includes(L), status: 400, reason: 'invalidSharingRequest', veces: 1 });
  await nuevaTarea(c, { titulo: 'A medias', gente: [A, L] });
  await aviso(c, 'Falta la carpeta de Luis Ortega');
  await c.click('#toast button');
  await aviso(c, 'Tarea asignada');
  ({ tareas, carpetas } = personales(m.drive, 'A medias'));
  assert.deepEqual([tareas.length, carpetas.length], [1, 2]);
  for (const f of carpetas) assert.equal(m.drive.rol(f, f.appProperties.persona), 'writer');
  sinErrores(c);
});

test('si la entrega no llega a Drive, la pantalla vuelve al estado real', { skip: !hayFuente }, async () => {
  const c = await seguro(await m.entrar(C));
  await abrirArea(c, 'comu', 'Tareas');
  await nuevaTarea(c, { titulo: 'Entrega con corte', gente: [A] });
  await aviso(c, 'Tarea asignada');
  const a = await seguro(await m.entrar(A));
  await abrirArea(a, 'comu', 'Tareas');
  await abrirTarea(a, 'Entrega con corte');
  await a.waitForSelector('[data-deliver=entregada]');
  m.drive.fallos.push({ cuando: r => r.method === 'POST' && r.email === A, status: 500, veces: 1 });
  await a.click('[data-deliver=entregada]');
  await a.click('#ask .primary');
  await aviso(a, 'Reintentar');
  await a.waitForSelector('.panel .state.todo');
  await a.click('#toast button');
  await a.click('#ask .primary');
  await a.waitForSelector('.panel .state.done');
  sinErrores(a, c);
});
