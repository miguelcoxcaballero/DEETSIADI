// Quién puede entrar en cada carpeta después de cada cambio. Cada caso usa su propio Drive simulado.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { seguro, abrirArea, nuevaTarea, abrirTarea, aviso, crear, personales, sinErrores } from './ayuda.mjs';
const [J, C, A, L, X, F] = ['direccion', 'coordina', 'ana', 'luis', 'carla', 'fuera'].map(x => x + '@example.com');
const scopes = ['openid', 'email', ...['drive.readonly', 'drive.file', 'drive'].map(x => 'https://www.googleapis.com/auth/' + x)];
const espera = ms => new Promise(k => setTimeout(k, ms));
const caso = (nombre, run, opciones) => test(nombre, { skip: !hayFuente }, async () => {
  const m = await montar(opciones);
  try { await run(m); } finally { await m.cerrar(); }
});
const abrir = async (m, quien, area, pestania) => {
  const p = await seguro(await m.entrar(quien, { scopes }));
  if (area) await abrirArea(p, area, pestania);
  return p;
};
const hasta = async (mira, que, ms = 12000) => { for (const fin = Date.now() + ms; !await mira();) { if (Date.now() > fin) assert.fail(que); await espera(150); } };
const de = (m, titulo, email) => personales(m.drive, titulo).carpetas.find(f => f.appProperties.persona === email);
const accesos = (m, email) => [...m.drive.archivos.values()].filter(f => m.drive.rol(f, email)).map(f => f.name + ':' + m.drive.rol(f, email));
const lista = (m, area) => {
  const f = [...m.drive.archivos.values()].filter(f => f.appProperties.deleTipo === 'personas' && f.appProperties.area === area).at(-1);
  return f && JSON.parse(f.contenido).members.map(p => p.email).sort();
};
async function menu(p, email, texto, coordina = '') {
  await p.click(`:is(#members,#people):visible [data-person="${email}"][data-leader="${coordina}"]`);
  await p.click(`#popMenu button:has-text("${texto}")`);
  await p.click('#ask .primary');
}
async function expulsar(p, email, nombre) {
  if (!await p.locator('#members').isVisible()) await p.click('#membersLink');
  await menu(p, email, 'Quitar de la intranet');
  await aviso(p, nombre + ' ya no está en la intranet');
}
async function invitar(p, email) {
  await p.click('[data-people=invite]:not([data-leader="1"])');
  await p.fill('#invitePanel .chips input', email);
  await p.press('#invitePanel .chips input', 'Enter');
  await p.click('#invitePanel [type=submit]');
}
async function editar(p, cambio) {
  await p.click('#task [data-options]');
  await p.click('#commands [data-edit]');
  await cambio();
  await p.click('#entry [type=submit]');
}
const marcar = async (p, si, no) => {
  await p.click('#assignOpen');
  await p.waitForSelector('.pickList input');
  for (const e of no) await p.uncheck(`.pickList input[value="${e}"]`);
  for (const e of si) await p.check(`.pickList input[value="${e}"]`);
  await p.click('#assignPanel .primary');
};
const cursoViejo = d => {
  const v = d.ids.viejo = d.crear(J, '2020-2021', d.ids.raiz), a = d.crear(J, 'Comunicación', v, { appProperties: { areaId: 'comu' } });
  for (const s of ['Publicaciones', 'Tareas', 'Calendario']) d.crear(J, s, a);
};

describe('accesos', { concurrency: 3 }, () => {
  caso('quitar de la intranet retira todo, también lo de otros cursos', async m => {
    const j = await abrir(m, J, 'comu', 'Tareas');
    await nuevaTarea(j, { titulo: 'Actual', gente: [A] });
    await aviso(j, 'Tarea asignada');
    await j.click('#home');
    await j.selectOption('#course', m.drive.ids.viejo);
    await j.waitForSelector('main:not(.loading) .tile[data-area=comu]');
    await expulsar(j, A, 'Ana Navarro');
    await expulsar(j, L, 'Luis Ortega');
    assert.deepEqual(accesos(m, A), []);
    // Lo que no es de la intranet no se toca.
    assert.deepEqual(accesos(m, L), ['Carpeta ajena:writer']);
    sinErrores(j);
  }, { preparar(d) { cursoViejo(d); d.dar(d.ids.depo, L, 'writer'); d.ids.ajena = d.crear(J, 'Carpeta ajena', null); d.dar(d.ids.ajena, L, 'writer'); } });

  caso('quien deja de coordinar no conserva carpetas retiradas ni visibles', async m => {
    m.drive.dar(m.drive.ids.comu, L, 'writer');
    const j = await abrir(m, J, 'comu', 'Tareas');
    await nuevaTarea(j, { titulo: 'Con retirada', gente: [A, X] });
    await aviso(j, 'Tarea asignada');
    await editar(j, () => marcar(j, [], [X]));
    await aviso(j, 'asignada a Ana Navarro.');
    await j.click('#classHead [data-tab=Tareas]');
    await nuevaTarea(j, { titulo: 'Ida y vuelta', gente: [A] });
    await aviso(j, 'Tarea asignada');
    await editar(j, () => j.uncheck('[name=private]'));
    await hasta(() => !de(m, 'Ida y vuelta', A).limitada, 'la carpeta no se ha hecho visible');
    await j.click('#classHead [data-tab=Personas]');
    await menu(j, L, 'Pasar a miembro', '1');
    await aviso(j, 'ya es miembro');
    assert.equal(m.drive.rol(de(m, 'Con retirada', X), L), undefined);
    assert.equal(m.drive.rol(de(m, 'Ida y vuelta', A), L), 'reader');
    await j.click('#classHead [data-tab=Tareas]');
    await abrirTarea(j, 'Ida y vuelta');
    await editar(j, () => j.check('[name=private]'));
    await hasta(() => de(m, 'Ida y vuelta', A).limitada && !m.drive.rol(de(m, 'Ida y vuelta', A), L), 'Luis sigue entrando en la carpeta de Ana');
    sinErrores(j);
  });

  caso('editar una tarea no devuelve el acceso a quien se ha quitado, y volver a invitar sí', async m => {
    const j = await abrir(m, J, 'comu', 'Personas');
    await j.waitForSelector('#people .person');
    await menu(j, X, 'Quitar del área');
    await aviso(j, 'ya no está');
    await j.click('#classHead [data-tab=Tareas]');
    await nuevaTarea(j, { titulo: 'Folleto', gente: [A, L] });
    await aviso(j, 'Tarea asignada');
    await expulsar(j, A, 'Ana Navarro');
    assert.deepEqual(lista(m, 'comu'), [L]);
    await j.click('#home');
    await abrirArea(j, 'comu', 'Tareas');
    await abrirTarea(j, 'Folleto');
    await editar(j, () => j.fill('[name=text]', 'Cambio solo el texto'));
    await aviso(j, 'Ana Navarro ya no tiene acceso al área');
    assert.equal(m.drive.rol(de(m, 'Folleto', A), A), undefined);
    await j.click('#classHead [data-tab=Tareas]');
    await crear(j);
    await j.click('#composer [data-new=Tarea]');
    await j.click('#assignOpen');
    await j.waitForSelector('.pickList input');
    assert.equal(await j.locator(`.pickList input[value="${A}"]`).count(), 0);
    await j.click('#assignPanel .primary');
    await j.click('#editor .close');
    await j.click('#classHead [data-tab=Personas]');
    await j.waitForSelector('#people .person');
    await invitar(j, A);
    await aviso(j, 'ya está dentro');
    const a = await abrir(m, A, 'comu', 'Tareas');
    await abrirTarea(a, 'Folleto');
    await a.click('[data-deliver=entregada]');
    await a.click('#ask .primary');
    await aviso(a, 'Entregada');
    sinErrores(j, a);
  });

  caso('quien coordinaba y tenía una tarea visible puede seguir entregándola', async m => {
    m.drive.dar(m.drive.ids.comu, L, 'writer');
    const j = await abrir(m, J, 'comu', 'Tareas');
    await nuevaTarea(j, { titulo: 'Visible', gente: [A, L], privada: false });
    await aviso(j, 'Tarea asignada');
    await j.click('#classHead [data-tab=Personas]');
    await menu(j, L, 'Pasar a miembro', '1');
    await aviso(j, 'ya es miembro');
    assert.equal(m.drive.rol(de(m, 'Visible', L), L), 'writer');
    assert.equal(m.drive.rol(de(m, 'Visible', A), L), 'reader');
    sinErrores(j);
  });

  caso('cambiar la tarea mientras se reparte aplica la última versión', async m => {
    const c = await abrir(m, C, 'comu', 'Tareas');
    m.drive.retraso = 250;
    await nuevaTarea(c, { titulo: 'Rápida', gente: [A, L] });
    await c.waitForSelector('#task .notice-bar');
    await editar(c, () => marcar(c, [X], [L]));
    await hasta(() => de(m, 'Rápida', X)?.appProperties.lista === '1' && de(m, 'Rápida', L)?.appProperties.deleTipo === 'retirada', 'no se aplicó el segundo cambio', 25000);
    m.drive.retraso = 0;
    assert.equal(m.drive.rol(de(m, 'Rápida', X), X), 'writer');
    assert.equal(m.drive.rol(de(m, 'Rápida', L), L), undefined);
    await aviso(c, 'Tarea asignada a Ana Navarro y Carla Ibáñez');
    sinErrores(c);
  });

  caso('un reparto interrumpido se avisa y se puede terminar', async m => {
    const c = await abrir(m, C, 'comu', 'Tareas');
    m.drive.fallos.push({ cuando: r => r.method === 'POST' && /permissions/.test(r.ruta) && r.body?.includes(L), status: 500, veces: 99 });
    await nuevaTarea(c, { titulo: 'A medias', gente: [A, L] });
    await aviso(c, 'Falta la carpeta de Luis', 25000);
    await c.close();
    m.drive.fallos = [];
    const otra = await abrir(m, C, 'comu', 'Tareas');
    await abrirTarea(otra, 'A medias');
    await otra.click('[data-task-tab=work]');
    await otra.click('[data-prepare]:has-text("Crear ahora")', { timeout: 14000 });
    await aviso(otra, 'Tarea asignada');
    assert.equal(m.drive.rol(de(m, 'A medias', L), L), 'writer');
    assert.equal(personales(m.drive, 'A medias').carpetas.length, 2);
    sinErrores(otra);
  });

  caso('si la sesión caduca a mitad de un reparto, sigue solo al volver a entrar', async m => {
    const c = await abrir(m, C, 'comu', 'Tareas');
    m.drive.retraso = 200;
    await nuevaTarea(c, { titulo: 'Corte', gente: [A, L, X] });
    await c.waitForSelector('#task .notice-bar');
    await espera(1000);
    m.drive.fichas.clear();
    m.drive.retraso = 0;
    await c.click('dialog[open]:has-text("Sesión caducada") .primary');
    await aviso(c, 'Tarea asignada', 25000);
    assert.equal(personales(m.drive, 'Corte').tareas.length, 1);
    assert.deepEqual(personales(m.drive, 'Corte').carpetas.map(f => f.appProperties.lista), ['1', '1', '1']);
    sinErrores(c);
  });

  caso('la tarea no dice que las carpetas son privadas si Drive no las ha cerrado', async m => {
    const c = await abrir(m, C, 'comu', 'Tareas');
    m.drive.fallos.push({ cuando: r => r.method === 'PATCH' && r.body?.includes('inheritedPermissionsDisabled'), status: 500, veces: 99 });
    await nuevaTarea(c, { titulo: 'Reservada', gente: [A, L] });
    await aviso(c, 'no ha permitido', 25000);
    m.drive.fallos = [];
    await c.click('[data-task-tab=info]');
    assert.match(await c.locator('.taskPeople').innerText(), /aún no son privadas/);
    assert.notEqual(m.drive.rol(de(m, 'Reservada', A), A), 'writer');
    await c.click('[data-task-tab=work]');
    await c.click('[data-prepare]:has-text("Reintentar")');
    await aviso(c, 'Tarea asignada');
    assert.ok(de(m, 'Reservada', A).limitada && de(m, 'Reservada', L).limitada);
    sinErrores(c);
  });

  caso('la lista del área aguanta fallos de lectura y dos personas invitando a la vez', async m => {
    const j = await abrir(m, J, 'comu', 'Personas');
    await j.waitForSelector('#people .person');
    for (const [e, n] of [[X, 'Carla Ibáñez'], [L, 'Luis Ortega']]) { await menu(j, e, 'Quitar del área'); await aviso(j, n + ' ya no está'); }
    const id = [...m.drive.archivos.values()].find(f => f.appProperties.deleTipo === 'personas').id;
    m.drive.fallos.push({ cuando: r => r.method === 'GET' && r.ruta === '/files/' + id, status: 503, veces: 4 });
    const c = await abrir(m, C, 'comu', 'Personas');
    await c.waitForSelector('#people :is(.person,[data-people=retry])', { timeout: 20000 });
    assert.deepEqual(lista(m, 'comu'), [A]);
    if (await c.locator('[data-people=retry]').count()) await c.click('[data-people=retry]');
    await c.waitForSelector('#people .person');
    m.drive.retraso = 150;
    await Promise.all([invitar(j, X), invitar(c, L)]);
    await Promise.all([j, c].map(p => aviso(p, 'ya está dentro', 25000)));
    m.drive.retraso = 0;
    assert.deepEqual(lista(m, 'comu'), [A, X, L].sort());
    sinErrores(j, c);
  });

  caso('no se cambia de curso a mitad de un cambio de acceso', async m => {
    m.drive.dar(m.drive.ids.comu, L, 'writer');
    const j = await abrir(m, J, 'comu', 'Personas');
    await j.waitForSelector('#people .person');
    m.drive.retraso = 200;
    await menu(j, L, 'Pasar a miembro', '1');
    await j.click('#home');
    await j.waitForSelector('#course:disabled');
    await aviso(j, 'ya es miembro', 25000);
    m.drive.retraso = 0;
    await j.waitForSelector('#course:enabled');
    assert.equal(m.drive.rol(m.drive.archivos.get(m.drive.ids.comu), L), 'reader');
    sinErrores(j);
  }, { preparar: cursoViejo });

  caso('quien solo edita la sección Tareas crea tareas comunes y las ve', async m => {
    const l = await abrir(m, L, 'depo', 'Tareas');
    await crear(l);
    await l.click('#composer [data-new=Tarea]');
    assert.ok(await l.locator('#assignOpen').isHidden());
    await l.fill('[name=title]', 'Reservar pistas');
    await l.click('#entry [type=submit]');
    await l.waitForSelector('.row-card:has-text("Reservar pistas")');
    sinErrores(l);
  }, { preparar(d) { d.dar(d.ids.depoTareas, L, 'writer'); } });

  caso('rechazar una solicitud retira también la lectura del área', async m => {
    const c = await abrir(m, C, 'comu', 'Personas');
    await c.waitForSelector('#people .person');
    await invitar(c, F);
    await aviso(c, 'administración acepte');
    const j = await abrir(m, J);
    await j.click('#membersLink');
    await j.click('[data-request][data-accept=""]');
    await j.click('#ask .primary');
    await aviso(j, 'rechazada');
    assert.deepEqual(accesos(m, F), []);
    assert.ok(!lista(m, 'comu')?.includes(F));
    sinErrores(c, j);
  });

  caso('reutilizar una tarea conserva las personas y un enlace restringido exige su carpeta', async m => {
    const j = await abrir(m, J, 'depo', 'Tareas');
    await nuevaTarea(j, { titulo: 'Plantilla de torneo', gente: [A, L] });
    await aviso(j, 'Tarea asignada');
    await j.click('#task [data-options]');
    await j.click('#commands [data-reuse]');
    await j.waitForSelector('#assignText:has-text("Ana Navarro y Luis Ortega")');
    await j.click('#editor .close');
    await j.click('#account');
    await j.click('#goLinks');
    await j.selectOption('#linksPanel [data-scope]', '1');
    await j.fill('#linksPanel [data-key=folder]', 'carpeta de dirección');
    await j.click('#saveSettings');
    await j.waitForFunction(() => /Falta la carpeta de Drive/.test(document.querySelector('#settingsStatus').textContent));
    sinErrores(j);
  });
});
