import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { seguro, abrirArea, nuevaTarea, abrirTarea, crear, aviso, sinErrores } from './ayuda.mjs';
const J = 'direccion@example.com', C = 'coordina@example.com', A = 'ana@example.com', L = 'luis@example.com';
let m;
before(async () => { if (hayFuente) m = await montar(); });
after(() => m?.cerrar());
// Nada debe salirse del ancho ni quedar fuera de la vista.
const cabe = async (p, donde) => {
  const fuera = await p.evaluate(() => {
    const raiz = [...document.querySelectorAll('dialog[open]')].at(-1) || document.body;
    return [...raiz.querySelectorAll('*')].filter(e => {
      if (e.closest('nav,.flight,.sr,svg,[hidden],#classHead,.skeleton,#toast,.art,.cover') || !e.getClientRects().length) return false;
      const b = e.getBoundingClientRect();
      return b.width > 1 && (b.right > innerWidth + 1 || b.left < -1);
    }).slice(0, 4).map(e => e.tagName + '#' + e.id + '.' + e.className);
  });
  assert.deepEqual(fuera, [], donde);
};
for (const [ancho, alto, movil] of [[360, 640, true], [390, 844, true], [820, 1180, true], [1280, 800, false]]) test(`todas las pantallas caben en ${ancho}×${alto}`, { skip: !hayFuente }, async () => {
  const p = await seguro(await m.entrar(J, { ancho, alto, movil }));
  await cabe(p, 'inicio');
  await abrirArea(p, 'comu');
  await cabe(p, 'tablón');
  for (const t of ['Tareas', 'Personas', 'Archivos', 'Subgrupos', 'Calendario']) {
    await p.click(`#classHead [data-tab="${t}"]`);
    if (t === 'Personas') { await p.waitForSelector('#people .person'); await p.click('[data-people=invite]'); await cabe(p, 'invitar'); await p.click('#invitePanel [data-cancel]'); }
    await p.waitForTimeout(250);
    await cabe(p, t);
  }
  await p.click('#classHead [data-tab=Tareas]');
  await crear(p);
  await p.click('#composer [data-new=Tarea]');
  await cabe(p, 'editor');
  await p.click('#assignOpen');
  await p.waitForSelector('.pickList input');
  await cabe(p, 'asignar');
  await p.click('#assignPanel .primary');
  await p.click('#editor .close');
  await nuevaTarea(p, { titulo: 'Tarea con un nombre bastante largo para comprobar el ancho ' + ancho, gente: [A, L] });
  await aviso(p, 'Tarea asignada');
  await cabe(p, 'trabajo');
  await p.click('[data-task-tab=info]');
  await cabe(p, 'instrucciones');
  if (await p.locator('#account').isVisible() === false) await p.click('#menu');
  await p.click('#account');
  for (const b of ['goBrand', 'goLinks']) { await p.click('#' + b); await p.waitForTimeout(150); await cabe(p, b); }
  sinErrores(p);
});
test('el botón atrás recorre las pantallas y cierra ventanas', { skip: !hayFuente }, async () => {
  const p = await seguro(await m.entrar(C));
  await abrirArea(p, 'comu', 'Tareas');
  await abrirTarea(p, '');
  await p.waitForSelector('#task');
  assert.match(p.url(), /#tarea=/);
  await p.goBack();
  await p.waitForSelector('.filter [data-filter]');
  await crear(p);
  await p.click('#composer [data-new=Aviso]');
  await p.goBack();
  await p.waitForSelector('#editor', { state: 'hidden' });
  assert.equal(await p.locator('body').getAttribute('data-view'), 'Tareas');
  await p.goBack();
  assert.equal(await p.locator('body').getAttribute('data-view'), 'Tablón');
  await p.goBack();
  await p.waitForSelector('.tile[data-area=depo]');
  await p.goForward();
  await p.waitForSelector('header.banner');
  sinErrores(p);
});
test('los enlaces se personalizan y respetan la carpeta que los limita', { skip: !hayFuente }, async () => {
  const reservada = m.drive.crear(J, 'Reservada', null);
  m.drive.dar(reservada, C, 'reader');
  const p = await seguro(await m.entrar(J));
  assert.equal(await p.locator('#links a').getAttribute('href'), 'https://paellas.net/');
  await p.click('#account');
  await p.click('#goLinks');
  await p.selectOption('#linksPanel [data-scope]', '1');
  await p.fill('#linksPanel [data-key=folder]', 'https://drive.google.com/drive/folders/' + reservada + '?usp=sharing');
  await p.click('#addLink');
  await p.fill('fieldset:last-of-type [data-key=name]', 'Calendario oficial');
  await p.fill('fieldset:last-of-type [data-key=url]', 'http://inseguro.example');
  await p.click('#saveSettings');
  await p.waitForFunction(() => /https/.test(document.querySelector('#settingsStatus').textContent + document.querySelector('#toast').textContent));
  await p.fill('fieldset:last-of-type [data-key=url]', 'https://example.com/calendario');
  await p.click('#saveSettings');
  await p.waitForFunction(() => document.querySelectorAll('#links a').length === 2);
  const c = await seguro(await m.entrar(C)), a = await seguro(await m.entrar(A));
  await c.waitForFunction(() => document.querySelectorAll('#links a').length === 2);
  await a.waitForTimeout(800);
  assert.deepEqual(await a.locator('#links a span').allTextContents(), ['Calendario oficial']);
  sinErrores(p, c, a);
});
test('un enlace directo a algo que no existe lo explica y deja seguir', { skip: !hayFuente }, async () => {
  const p = await seguro(await m.entrar(A, { hash: '#tarea=noexiste1234' }));
  await aviso(p, 'No se encuentra esa tarea');
  await abrirArea(p, 'depo');
  sinErrores(p);
});
