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
  assert.equal(await p.locator('#links a').getAttribute('href'), 'https://example.com/');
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
// Muchas áreas, nombres al límite y muchas tareas: nada se corta ni se estrecha hasta ser ilegible.
test('con muchas áreas y textos largos todo se lee', { skip: !hayFuente }, async () => {
  const largo = 'Coordinación de Relaciones Institucionales';
  const preparar = d => {
    const { ids } = d, curso = ids.curso, areas = [['comu', 'Comunicación'], ['depo', 'Deportes'], ['acti', 'Actividades'], ['acad', 'Académicas']].map(([id, name]) => ({ id, name, folder: ids[id] }));
    [largo, 'Infraestructuras', 'Igualdad y Diversidad', 'Euskera', 'Sostenibilidad y Cooperación', 'Tesorería', 'Secretaría', 'Viajes'].forEach((name, i) => {
      const folder = d.crear(J, name, curso, { appProperties: { areaId: 'x' + i } });
      for (const s of ['Publicaciones', 'Tareas', 'Calendario']) ids['x' + i + s] = d.crear(J, s, folder);
      areas.push({ id: 'x' + i, name, folder });
    });
    [...d.archivos.values()].find(f => f.name.startsWith('subgrupos-')).contenido =
      d.cifrar({ kind: 'groups', groups: areas.map(a => ({ id: a.id, name: a.name, color: '#c8e6c9', photo: '', hidden: false, directories: { [curso]: a.folder } })) });
    // El navegador de las pruebas está en hora de España, sea cual sea la del ordenador.
    const hoy = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid' }).format(new Date());
    for (let i = 0; i < 40; i++) d.crear(J, 't' + i + '.txt', ids[(i % 2 ? 'comu' : 'x0') + 'Tareas'], { mimeType: 'text/plain', appProperties: { deleItem: '1' },
      contenido: Buffer.from(['Tarea: Redactar el informe completo de actividades del primer cuatrimestre ' + i, 'Creación: ' + hoy, 'Fecha: ' + hoy, 'Hora: 18:30', 'Estado: Pendiente', 'Responsable: ', 'Enlace: ', '', 'Texto.'].join('\n')) });
  };
  const n = await montar({ preparar });
  try {
    await Promise.all([[1280, 800, false], [820, 1180, true], [360, 640, true]].map(async ([ancho, alto, movil]) => {
      const p = await seguro(await n.entrar(J, { ancho, alto, movil }));
      await p.waitForFunction(() => document.querySelectorAll('.areaCard').length === 12);
      await cabe(p, 'inicio ' + ancho);
      for (const vista of ['Tareas', 'Calendario']) {
        const boton = p.locator(`[data-view="${vista}"]:visible`).first();
        if (!await boton.count()) await p.click('#menu');
        await boton.click();
        await p.waitForSelector('.row-card .line');
        await p.waitForTimeout(250);
        await cabe(p, vista + ' ' + ancho);
        const anchos = await p.$$eval('.row-card .line', e => e.map(x => x.getBoundingClientRect().width));
        assert.ok(Math.min(...anchos) >= 150, `${vista} ${ancho}: títulos de ${Math.min(...anchos)} px`);
        assert.deepEqual(await p.$$eval('.row-card .open', e => e.filter(x => {
          const l = x.querySelector('.line').getBoundingClientRect(), g = x.querySelector('.glyph').getBoundingClientRect();
          return [...x.querySelectorAll('.when,.where')].some(y => y.getBoundingClientRect().left < Math.min(l.left, g.right) - 1);
        }).length), 0, `${vista} ${ancho}: datos descolocados`);
      }
      sinErrores(p);
    }));
  } finally { await n.cerrar(); }
});
