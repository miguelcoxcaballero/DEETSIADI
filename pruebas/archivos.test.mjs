// Archivos del área como en Drive, presentaciones y material subido desde el propio editor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, abrirTarea, crear, seguro, aviso, sinErrores } from './ayuda.mjs';
const DIR = 'application/vnd.google-apps.folder', PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const J = 'direccion@example.com', C = 'coordina@example.com', A = 'ana@example.com';
const archivo = (name, texto = name, mimeType = 'application/pdf') => ({ name, mimeType, buffer: Buffer.from(texto) });
const buscar = (m, name) => [...m.drive.archivos.values()].filter(f => f.name === name && !f.trashed);
const presentacion = JSON.stringify({ origen: 'https://presentar.example', ruta: '/presentacion/', carpeta: 'carpetaPublica0001', enlaces: true });

test('un área nueva aprovecha la carpeta que ya hay en el curso', { skip: !hayFuente }, async t => {
  let previa;
  const m = await montar({ preparar: d => {
    const curso = [...d.archivos.values()].find(f => /^\d{4}-\d{4}$/.test(f.name));
    previa = d.crear(J, 'Documentación', curso.id);
    const normas = d.crear(J, 'Normativa', previa);
    d.crear(J, 'Reglamento.pdf', normas, { mimeType: 'application/pdf', contenido: Buffer.from('pdf') });
  } });
  t.after(() => m.cerrar());
  const p = await seguro(await m.entrar(J));
  assert.equal(await p.locator('nav button:has-text("Documentación")').count(), 0, 'no sale sola en el menú');
  await crear(p);
  if (await p.locator('#newGroup').isVisible()) await p.click('#newGroup');
  await p.fill('#groupName', 'Documentación');
  await p.click('[data-area-glyph=docs]');
  assert.match(await p.locator('#preview img').getAttribute('src'), /^data:image\/png/);
  await p.click('#saveSettings');
  await p.waitForSelector('.tile:has-text("Documentación")');
  assert.equal(buscar(m, 'Documentación').length, 1, 'no se crea otra carpeta');
  assert.equal([...m.drive.archivos.values()].filter(f => f.parents.includes(previa) && f.name === 'Tareas').length, 1);
  await p.click('.tile:has-text("Documentación")');
  await p.click('#classHead [data-tab=Archivos]');
  await p.click('.fileOpen:has-text("Normativa")');
  await p.waitForSelector('.fileRow:has-text("Reglamento.pdf")');
  assert.equal(await p.locator('#trail h2').textContent(), 'Normativa');
  await p.goBack();
  await p.waitForSelector('.fileRow:has-text("Normativa")');
  sinErrores(p);
});

test('en Archivos se crean carpetas, se suben varios archivos, se ordena y se busca', { skip: !hayFuente }, async t => {
  const m = await montar();
  t.after(() => m.cerrar());
  const p = await seguro(await m.entrar(C));
  await abrirArea(p, 'comu', 'Archivos');
  await p.click('#uploadFile');
  await p.click('#popMenu button:has-text("Carpeta")');
  await p.fill('#askName input', 'Fotos');
  await p.click('#askName .primary');
  await p.click('.fileOpen:has-text("Fotos")');
  await p.waitForFunction(() => document.querySelector('#trail h2')?.textContent === 'Fotos');
  await p.click('#uploadFile');
  const elegir = p.waitForEvent('filechooser');
  await p.click('#popMenu button:has-text("Subir")');
  await (await elegir).setFiles([archivo('b.pdf', 'uno'), archivo('a.pdf', 'dos dos'), archivo('c.txt', '', 'text/plain')]);
  await p.waitForFunction(() => document.querySelectorAll('.fileRow').length === 3);
  const nombres = () => p.locator('.fileRow strong').allTextContents();
  assert.deepEqual(await nombres(), ['a.pdf', 'b.pdf', 'c.txt']);
  await p.click('.lookToggle button:has-text("Lista"), .lookToggle [aria-label*=ista]');
  await p.click('.fileHeadings [data-sort=name]');
  assert.deepEqual(await nombres(), ['c.txt', 'b.pdf', 'a.pdf']);
  await p.fill('#findFile', 'b.p');
  await p.waitForFunction(() => document.querySelectorAll('.fileRow').length === 1);
  await p.click('.fileRow .fileMore');
  await p.click('#popMenu button:has-text("Cambiar nombre")');
  await p.fill('#askName input', 'B final.pdf');
  await p.click('#askName .primary');
  await p.waitForSelector('#fileRows .empty');
  await p.fill('#findFile', '');
  await p.waitForFunction(() => document.querySelectorAll('.fileRow').length === 3);
  assert.equal(buscar(m, 'B final.pdf').length, 1);
  await p.click('.fileRow:has-text("c.txt") .fileMore');
  await p.click('#popMenu button:has-text("Eliminar")');
  await p.waitForFunction(() => document.querySelectorAll('.fileRow').length === 2);
  await p.click('#toast button');
  await p.waitForSelector('.fileRow:has-text("c.txt")');
  const bajada = p.waitForEvent('download');
  await p.click('.fileRow:has-text("a.pdf") .fileMore');
  await p.click('#popMenu button:has-text("Descargar")');
  assert.equal((await bajada).suggestedFilename(), 'a.pdf');
  // Las carpetas de la propia intranet no se tocan desde aquí.
  await p.click('#trail button');
  await p.click('.fileRow:has-text("Tareas") .fileMore');
  assert.doesNotMatch((await p.locator('#popMenu button').allTextContents()).join(), /Eliminar|Cambiar nombre/);
  await p.keyboard.press('Escape');
  const carpeta = buscar(m, 'Fotos')[0];
  assert.equal([...m.drive.archivos.values()].filter(f => f.parents.includes(carpeta.id)).length, 3);
  sinErrores(p);
});

test('una presentación se proyecta y su enlace solo sale en la carpeta pública', { skip: !hayFuente }, async t => {
  const m = await montar({ instancia: { presentacion: JSON.parse(presentacion) }, preparar: d => {
    const comu = [...d.archivos.values()].find(f => f.name === 'Comunicación');
    const publica = d.crear(J, 'Presentación', comu.id, { id: 'carpetaPublica0001' });
    d.crear(J, 'Pantalla.pptx', publica, { mimeType: PPTX, contenido: Buffer.from('pptx') });
    d.crear(J, 'Interna.pptx', comu.id, { mimeType: PPTX, contenido: Buffer.from('pptx') });
  } });
  t.after(() => m.cerrar());
  const p = await seguro(await m.entrar(C));
  await p.context().route('https://presentar.example/**', r => r.fulfill({ contentType: 'text/html', body: `<script>const c=new MessageChannel();c.port1.onmessage=e=>{if(e.data.pptx)document.title='recibido '+e.data.pptx.byteLength};opener.postMessage('presentacion-lista','*',[c.port2])</script>` }));
  await abrirArea(p, 'comu', 'Archivos');
  const menu = async nombre => { await p.click(`.fileRow:has-text("${nombre}") .fileMore`); const x = await p.locator('#popMenu button').allTextContents(); await p.keyboard.press('Escape'); return x.join('|'); };
  assert.match(await menu('Interna.pptx'), /Presentar/);
  assert.doesNotMatch(await menu('Interna.pptx'), /enlace para presentar/);
  await p.click('.fileOpen:has-text("Presentación")');
  await p.waitForSelector('.fileRow:has-text("Pantalla.pptx")');
  assert.match(await menu('Pantalla.pptx'), /enlace para presentar/);
  const otra = p.waitForEvent('popup');
  await p.click('.fileRow:has-text("Pantalla.pptx") .filePlay');
  const v = await otra;
  await v.waitForFunction(() => document.title === 'recibido 4');
  assert.match(v.url(), /\/presentacion\/\?p=[\w-]+#intranet$/);
  sinErrores(p);
});

test('el material se sube al crear la tarea, se ve dentro de la intranet y se puede quitar', { skip: !hayFuente }, async t => {
  const m = await montar();
  t.after(() => m.cerrar());
  const p = await seguro(await m.entrar(C));
  await abrirArea(p, 'comu', 'Tareas');
  await crear(p);
  await p.click('#composer [data-new=Tarea]');
  await p.fill('[name=title]', 'Cartel nuevo');
  await p.setInputFiles('#materialInput', [archivo('bases.pdf'), archivo('logo.png', 'png', 'image/png'), archivo('sobra.pdf')]);
  await p.click('#materialList [data-drop]:right-of(:text("sobra.pdf"))');
  assert.equal(await p.locator('#materialList li').count(), 2);
  await p.click('#entry [type=submit]');
  await aviso(p, 'Tarea creada');
  assert.equal(buscar(m, 'sobra.pdf').length, 0);
  const material = buscar(m, 'Material').filter(f => f.mimeType === DIR);
  assert.equal(material.length, 1);
  assert.deepEqual(buscar(m, 'bases.pdf').map(f => f.parents), [[material[0].id]]);
  const a = await seguro(await m.entrar(A, { ancho: 390, alto: 844, movil: true }));
  await abrirArea(a, 'comu', 'Tareas');
  await abrirTarea(a, 'Cartel nuevo');
  assert.deepEqual(await a.locator('#task [data-material] strong').allTextContents(), ['bases.pdf', 'logo.png']);
  await a.click('#task [data-material]:has-text("bases.pdf")');
  await a.waitForSelector('#fileViewer[open]:has-text("bases.pdf")');
  // Editar: conserva lo que había, quita uno y añade otro en la misma carpeta.
  await abrirTarea(p, 'Cartel nuevo');
  await p.click('#task [data-options]');
  await p.click('#commands [data-edit]');
  assert.equal(await p.locator('#materialList li').count(), 2);
  await p.locator('#materialList [data-drop]').first().click();
  await p.setInputFiles('#materialInput', archivo('medidas.pdf'));
  await p.click('#entry [type=submit]');
  await p.waitForFunction(() => [...document.querySelectorAll('#task [data-material] strong')].map(x => x.textContent).join() === 'logo.png,medidas.pdf');
  assert.equal(buscar(m, 'Material').length, 1);
  await a.keyboard.press('Escape');
  await a.waitForFunction(() => [...document.querySelectorAll('#task [data-material] strong')].map(x => x.textContent).join() === 'logo.png,medidas.pdf', null, { timeout: 25000 });
  sinErrores(p, a);
});

test('si una subida falla, no se publica a medias ni se repite lo ya subido', { skip: !hayFuente }, async t => {
  const m = await montar();
  t.after(() => m.cerrar());
  const p = await seguro(await m.entrar(C));
  await abrirArea(p, 'comu');
  await p.click('.announce');
  await p.fill('[name=title]', 'Acta de la reunión');
  let falla = true;
  await p.route(/\/upload\/drive\/v3\/files/, async r => (falla && (r.request().postData() || '').includes('mala.pdf')) ? r.fulfill({ status: 403, contentType: 'application/json', body: '{"error":{"message":"x","errors":[{"reason":"storageQuotaExceeded"}]}}' }) : r.fallback());
  await p.setInputFiles('#materialInput', [archivo('buena.pdf'), archivo('mala.pdf')]);
  await p.click('#entry [type=submit]');
  await p.waitForSelector('#materialList .failed:has-text("mala.pdf")');
  assert.equal(buscar(m, 'Acta de la reunión.txt').length, 0);
  falla = false;
  await p.click('#entry [type=submit]');
  await p.waitForSelector('.notice:has-text("Acta de la reunión") [data-material] >> nth=1');
  assert.equal(buscar(m, 'buena.pdf').length, 1);
  assert.equal(buscar(m, 'mala.pdf').length, 1);
  assert.equal(p.estado.errores.filter(e => !/403|Failed/.test(e)).length, 0);
});

test('un documento de Drive enlazado se abre dentro de la intranet', { skip: !hayFuente }, async t => {
  let doc;
  const m = await montar({ preparar: d => { doc = d.crear(J, 'Presupuesto.pdf', d.ids.comu, { mimeType: 'application/pdf', contenido: Buffer.from('%PDF-1.4') }); } });
  t.after(() => m.cerrar());
  const p = await seguro(await m.entrar(J));
  await abrirArea(p, 'comu');
  await p.click('.announce');
  await p.fill('[name=title]', 'Presupuesto');
  await p.click('[data-add=link]');
  await p.fill('[name=link]', 'https://drive.google.com/file/d/' + doc + '/view?usp=sharing');
  await p.click('#entry [type=submit]');
  await p.click('.notice:has-text("Presupuesto") [data-material]');
  await p.waitForSelector('dialog[open] h2:has-text("Presupuesto.pdf")');
  // Sin ventana, Chromium baja también el PDF de la vista previa, con nombre propio.
  const [bajada] = await Promise.all([p.waitForEvent('download', d => d.suggestedFilename() === 'Presupuesto.pdf'), p.click('#saveFile')]);
  assert.equal(bajada.suggestedFilename(), 'Presupuesto.pdf');
  assert.equal(p.context().pages().length, 1);
  sinErrores(p);
});

test('dentro de un subgrupo, sus secciones y su material no se pueden borrar', { skip: !hayFuente }, async t => {
  const m = await montar({ preparar: d => {
    const sub = d.crear(J, 'Vídeo', d.ids.comu, { appProperties: { subgroupId: 'sub-11111111-1111-4111-8111-111111111111' } });
    for (const s of ['Publicaciones', 'Tareas', 'Calendario']) d['sub' + s] = d.crear(C, s, sub);
    d.crear(C, 'Material', d.subTareas);
    d.crear(C, 'Guion', d.subTareas);
  } });
  t.after(() => m.cerrar());
  const p = await seguro(await m.entrar(C));
  await abrirArea(p, 'comu', 'Archivos');
  const entrar = async n => { await p.click(`.fileOpen:has(strong:text-is("${n}"))`); await p.waitForFunction(n => document.querySelector('#trail h2')?.textContent === n && document.querySelector('#fileRows').getAttribute('aria-busy') === 'false', n); };
  const menu = async n => { await p.click(`.fileRow:has(strong:text-is("${n}")) .fileMore`); const textos = await p.locator('#popMenu button').allTextContents(); await p.keyboard.press('Escape'); return textos; };
  await entrar('Vídeo');
  assert.equal(await p.evaluate(() => document.activeElement.textContent), 'Vídeo', 'el teclado sigue en la carpeta abierta');
  assert.ok(!(await menu('Tareas')).includes('Eliminar'));
  await entrar('Tareas');
  assert.ok(!(await menu('Material')).includes('Eliminar'));
  assert.ok((await menu('Guion')).includes('Eliminar'), 'lo demás se puede quitar');
  await p.reload();
  await p.waitForSelector('.fileRow:has-text("Guion")');
  assert.equal(await p.locator('#trail').innerText().then(x => x.split('\n').filter(Boolean).at(-1)), 'Tareas', 'al recargar sigue la misma carpeta');
  m.drive.archivos.get(m.drive.subTareas).trashed = true;
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await aviso(p, 'está en la papelera');
  await p.waitForFunction(() => document.querySelector('#trail h2').textContent === 'Vídeo');
  sinErrores(p);
});

test('lo que se escribe durante la subida no se pierde y el material de dos personas se junta', { skip: !hayFuente }, async t => {
  const m = await montar();
  t.after(() => m.cerrar());
  const [c, j] = await Promise.all([C, J].map(async e => seguro(await m.entrar(e))));
  await abrirArea(c, 'comu');
  await c.click('.announce');
  await c.fill('[name=title]', 'Acta');
  await c.fill('[name=text]', 'borrador');
  await c.setInputFiles('#materialInput', archivo('base.pdf'));
  let soltar;
  const subida = new Promise(r => { soltar = r; });
  await c.route(/\/upload\/drive\/v3\/files/, async r => { if ((r.request().postData() || '').includes('base.pdf')) await subida; await r.fallback(); });
  await c.focus('[name=text]');
  await c.keyboard.press('End');
  await c.click('#entry [type=submit]');
  await c.waitForSelector('#entry[inert]');
  await c.keyboard.type(' tardío');
  assert.equal(await c.inputValue('[name=text]'), 'borrador', 'mientras se publica no se puede escribir');
  soltar();
  await c.waitForSelector('.notice:has-text("Acta")');
  await abrirArea(j, 'comu');
  await j.waitForSelector('.notice:has-text("Acta")');
  for (const [p, n] of [[c, 'de-diego.pdf'], [j, 'de-marta.pdf']]) {
    await p.click('.notice:has-text("Acta") [data-options]');
    await p.click('#commands [data-edit]');
    await p.setInputFiles('#materialInput', archivo(n));
  }
  await c.click('#entry [type=submit]');
  await c.waitForSelector('#editor', { state: 'hidden' });
  await j.click('#entry [type=submit]');
  await aviso(j, 'Se conserva también');
  assert.deepEqual((await j.locator('.notice:has-text("Acta") [data-material] strong').allTextContents()).sort(), ['base.pdf', 'de-diego.pdf', 'de-marta.pdf']);
  sinErrores(c, j);
});

test('un alta de área cortada a medias se puede repetir y una sección repetida no bloquea el área', { skip: !hayFuente }, async t => {
  const m = await montar({ preparar: d => {
    const prensa = d.crear(J, 'Prensa', d.ids.curso, { appProperties: { areaId: 'alta-cortada' } });
    d.crear(J, 'Tareas', prensa);
    d.crear(J, 'Publicaciones', d.ids.comu);
  } });
  t.after(() => m.cerrar());
  const p = await seguro(await m.entrar(J));
  await crear(p);
  if (await p.locator('#newGroup').isVisible()) await p.click('#newGroup');
  await p.fill('#groupName', 'Prensa');
  await p.click('#saveSettings');
  await p.waitForSelector('.tile:has-text("Prensa")');
  const [prensa, ...otras] = buscar(m, 'Prensa');
  assert.equal(otras.length, 0);
  assert.equal([...m.drive.archivos.values()].filter(f => f.parents.includes(prensa.id) && !f.trashed).length, 3);
  await p.reload();
  await abrirArea(p, 'comu');
  await p.click('.announce');
  await p.fill('[name=title]', 'Sigue funcionando');
  await p.click('#entry [type=submit]');
  await p.waitForSelector('.notice:has-text("Sigue funcionando")');
  sinErrores(p);
});

test('al reutilizar un aviso en otra área, su material se copia allí', { skip: !hayFuente }, async t => {
  const m = await montar({ preparar: d => { d.ajeno = d.crear(C, 'Cartel.pdf', d.ids.comu, { mimeType: 'application/pdf', contenido: Buffer.from('cartel') }); d.nativo = d.crear(C, 'Guion', d.ids.comu, { mimeType: 'application/vnd.google-apps.document' }); } });
  t.after(() => m.cerrar());
  const p = await seguro(await m.entrar(J));
  await abrirArea(p, 'comu');
  await p.click('.announce');
  await p.fill('[name=title]', 'Material');
  await p.setInputFiles('#materialInput', archivo('propio.pdf'));
  for (const n of ['Cartel.pdf', 'Guion']) { await p.click('[data-add=intranet]'); await p.click(`#entries button:has-text("${n}")`); }
  await p.click('#entry [type=submit]');
  await p.waitForSelector('.notice:has-text("propio.pdf")');
  await p.click('.notice:has-text("propio.pdf") [data-options]');
  await p.click('#commands button:has-text("Reutilizar")');
  await p.selectOption('[name=area]', 'depo');
  await p.click('#entry [type=submit]');
  await aviso(p, 'No se ha podido copiar «Guion»');
  for (const n of ['propio.pdf', 'Cartel.pdf']) {
    const copias = buscar(m, n);
    assert.equal(copias.length, 2, n);
    const carpeta = m.drive.archivos.get(copias[1].parents[0]);
    assert.equal(carpeta.name, 'Material');
    assert.equal(m.drive.archivos.get(m.drive.archivos.get(carpeta.parents[0]).parents[0]).id, m.drive.ids.depo);
    assert.equal(copias[1].contenido.toString(), n === 'propio.pdf' ? 'propio.pdf' : 'cartel');
  }
  assert.equal(buscar(m, 'Guion').length, 1);
  sinErrores(p);
});

// El botón tiene que ocupar de verdad todo el recuadro: fuera de su caja, algunos navegadores pierden el toque.
test('un archivo se abre pulsando en cualquier punto de su recuadro y los tres puntos van aparte', { skip: !hayFuente }, async t => {
  const m = await montar({ preparar: d => {
    d.crear(J, 'Una carpeta', d.ids.comu);
    d.crear(J, 'Notas.txt', d.ids.comu, { mimeType: 'text/plain', contenido: Buffer.from('hola') });
  } });
  t.after(() => m.cerrar());
  for (const medidas of [{}, { ancho: 390, alto: 844, movil: true }]) {
    const p = await seguro(await m.entrar(C, medidas));
    await abrirArea(p, 'comu', 'Archivos');
    for (const vista of ['list', 'grid']) {
      await p.click(`[data-look=${vista}]`);
      for (const nombre of ['Una carpeta', 'Notas.txt'])
        assert.equal(await p.locator('.fileRow', { hasText: nombre }).evaluate(r => { const b = r.getBoundingClientRect(); let fuera = 0; for (let i = 0; i < 12; i++) for (let j = 0; j < 9; j++) { const x = b.x + 5 + (b.width - 10) * i / 11, y = b.y + 5 + (b.height - 10) * j / 8, c = document.elementFromPoint(x, y)?.closest('button,a'), o = c && r.contains(c) && c.getBoundingClientRect(); if (!o || x < o.x || x > o.right || y < o.y || y > o.bottom) fuera++; } return fuera; }), 0, vista + ' ' + nombre);
    }
    const foto = await p.locator('.fileRow:has-text("Notas.txt") .thumb').boundingBox();
    await p.mouse.click(foto.x + foto.width - 6, foto.y + foto.height - 6);
    await p.waitForSelector('#media pre:text-is("hola")');
    await p.click('#fileViewer .close');
    await p.click('.fileRow:has-text("Notas.txt") .fileMore');
    await p.waitForSelector('#popMenu:popover-open');
    sinErrores(p);
  }
});
