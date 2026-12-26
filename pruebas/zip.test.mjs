// Un zip se recorre como una carpeta, a pantalla completa, y cada archivo se abre sin salir de la intranet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { crc32, deflateRawSync } from 'node:zlib';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, abrirTarea, aviso, crear, seguro, sinErrores } from './ayuda.mjs';

const T = 'direccion@example.com', C = 'coordina@example.com', J = 'ana@example.com';
const curso = readFileSync(new URL('./muestras/Curso.zip', import.meta.url));
const zipDe = (p, n) => p.click(`#zip .fileOpen:has(strong:text-is("${n}"))`);
const nombres = p => p.$$eval('#zip .fileRow strong', x => x.map(e => e.textContent));
const ruta = p => p.$$eval('#zip .trail :is(button,h2)', x => x.map(e => e.textContent).join('/'));

// Zip mínimo para los casos raros.
function empaquetar(entradas) {
  const trozos = [], indice = [];
  let sitio = 0;
  for (const { n, d = Buffer.alloc(0), marca = 0x800, metodo = 8, crc, crudo } of entradas) {
    const nombre = crudo || Buffer.from(n), datos = metodo === 8 ? deflateRawSync(d) : d;
    const comun = Buffer.alloc(26);
    comun.writeUInt16LE(20, 0); comun.writeUInt16LE(marca, 2); comun.writeUInt16LE(metodo, 4); comun.writeUInt16LE(0x5c64, 8);
    comun.writeUInt32LE(crc ?? crc32(d), 10); comun.writeUInt32LE(datos.length, 14); comun.writeUInt32LE(d.length, 18); comun.writeUInt16LE(nombre.length, 22);
    const local = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), comun, nombre, datos]);
    const fin = Buffer.alloc(14); fin.writeUInt32LE(sitio, 10);
    indice.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\x00', 'latin1'), comun, fin, nombre]));
    trozos.push(local); sitio += local.length;
  }
  const dir = Buffer.concat(indice), final = Buffer.alloc(22);
  final.write('PK\x05\x06', 'latin1'); final.writeUInt16LE(indice.length, 8); final.writeUInt16LE(indice.length, 10); final.writeUInt32LE(dir.length, 12); final.writeUInt32LE(sitio, 16);
  return Buffer.concat([...trozos, dir, final]);
}
async function conZip(t, contenido, opciones = {}, nombre = 'Curso.zip') {
  let id;
  const m = await montar({ preparar: d => { id = d.crear(T, nombre, d.ids.comu, { mimeType: 'application/zip', contenido }); } });
  t.after(() => m.cerrar());
  m.drive.trozos = [];
  m.drive.sinTrozos = opciones.sinTrozos;
  const p = await seguro(await m.entrar(C, opciones));
  await abrirArea(p, 'comu', 'Archivos');
  await p.click(`.fileOpen:has-text("${nombre}")`);
  return { m, p, archivo: m.drive.archivos.get(id) };
}
async function marco(p) {
  await p.waitForSelector('.zipStage iframe:not(.drawing)', { timeout: 20000 });
  return (await p.$('.zipStage iframe')).contentFrame();
}

test('un zip subido en un aviso o en una tarea se abre como una carpeta para quien lo recibe', { skip: !hayFuente }, async t => {
  const m = await montar();
  t.after(() => m.cerrar());
  const p = await seguro(await m.entrar(C)), adjunto = { name: 'Curso.zip', mimeType: 'application/zip', buffer: curso };
  await abrirArea(p, 'comu');
  await p.click('.announce');
  await p.fill('[name=title]', 'Apuntes');
  await p.setInputFiles('#materialInput', adjunto);
  await p.click('#entry [type=submit]');
  await p.waitForSelector('.notice:has-text("Apuntes") [data-material]');
  await p.click('#classHead [data-tab="Tareas"]');
  await crear(p);
  await p.click('#composer [data-new=Tarea]');
  await p.fill('[name=title]', 'Leer el material');
  await p.setInputFiles('#materialInput', adjunto);
  await p.click('#entry [type=submit]');
  await aviso(p, 'Tarea creada');
  const j = await seguro(await m.entrar(J, { ancho: 390, alto: 844, movil: true }));
  await abrirArea(j, 'comu');
  await j.click('.notice:has-text("Apuntes") [data-material]');
  await j.waitForSelector('#zip .fileRow');
  assert.deepEqual((await nombres(j)).slice(0, 3), ['Documentos', 'Medios', 'Vacía']);
  const caja = await j.locator('#zip').boundingBox();
  assert.deepEqual([caja.x, caja.y, caja.width, caja.height], [0, 0, 390, 844]);
  assert.ok(await j.evaluate(() => document.querySelector('.zipBody').scrollWidth <= innerWidth));
  await j.click('.zipBack');
  await j.waitForSelector('#zip', { state: 'hidden' });
  await j.click('#classHead [data-tab="Tareas"]');
  await abrirTarea(j, 'Leer el material');
  await j.click('#task [data-material]:has-text("Curso.zip")');
  await zipDe(j, 'Documentos');
  await zipDe(j, 'acta.pdf');
  const f = await marco(j);
  await f.waitForSelector('.pagina canvas');
  assert.match(await f.waitForSelector('.textLayer span').then(() => f.textContent('.textLayer')), /Acta de prueba/);
  sinErrores(p, j);
});

test('las carpetas, la ruta, la búsqueda, el orden y los pasos atrás funcionan como en Archivos', { skip: !hayFuente }, async t => {
  const { p } = await conZip(t, curso);
  await p.waitForSelector('#zip .fileRow');
  assert.equal(await ruta(p), 'Curso', 'la carpeta única que lo contiene todo no añade un paso');
  assert.ok(!(await nombres(p)).some(n => /MACOSX|DS_Store/.test(n)));
  await zipDe(p, 'Vacía');
  await p.waitForSelector('#zip .empty:has-text("Carpeta vacía")');
  await p.goBack();
  await zipDe(p, 'Documentos');
  await zipDe(p, 'Actas');
  assert.deepEqual(await nombres(p), ['Año 2024', 'Año 2025']);
  await zipDe(p, 'Año 2025');
  assert.equal(await ruta(p), 'Curso/Documentos/Actas/Año 2025');
  await zipDe(p, 'Reunión.txt');
  assert.equal(await p.textContent('.zipStage pre'), 'Hola, reunión.\nSegunda línea.');
  // Atrás del navegador, Escape y la flecha suben un nivel cada vez.
  await p.goBack();
  await p.waitForFunction(() => document.querySelector('#zipTitle')?.textContent === 'Año 2025');
  assert.equal(await p.evaluate(() => document.activeElement.textContent.includes('Reunión.txt')), true);
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => document.querySelector('#zipTitle')?.textContent === 'Actas');
  await p.click('#zip .trail button:text-is("Documentos")');
  await p.click('#zip [data-look=list]');
  await p.click('#zip [data-sort=length]');
  await p.click('#zip [data-sort=length]');
  assert.equal((await nombres(p))[1], 'charla.ppt');
  await p.click('#zip [data-sort=name]');
  await p.click('.zipBack');
  await p.fill('#zip .findFile', 'reunion');
  assert.deepEqual(await nombres(p), ['Reunión.txt']);
  await zipDe(p, 'Reunión.txt');
  await p.waitForSelector('.zipStage pre');
  await p.click('.zipBack');
  assert.equal(await p.inputValue('#zip .findFile'), 'reunion');
  await p.fill('#zip .findFile', 'nada de esto');
  await p.waitForSelector('#zip .empty:has-text("Sin coincidencias")');
  await p.fill('#zip .findFile', '');
  // Un zip dentro de otro es una carpeta más.
  await zipDe(p, 'interior.zip');
  await p.waitForFunction(() => document.querySelector('#zipTitle')?.textContent === 'interior');
  assert.equal(await ruta(p), 'Curso/interior');
  await zipDe(p, 'nota.txt');
  await p.waitForSelector('.zipStage pre:has-text("Texto del zip interior")');
  await p.click('.zipBack'); await p.click('.zipBack');
  const baja = p.waitForEvent('download');
  await p.click('#zip [aria-label="Descargar Leeme.md"]');
  assert.equal(readFileSync(await (await baja).path(), 'utf8'), '# Título\nTexto');
  await p.click('.zipBack');
  await p.waitForSelector('#zip', { state: 'hidden' });
  await p.waitForSelector('#fileRows .fileOpen:has-text("Curso.zip")');
  sinErrores(p);
});

test('cada tipo de documento se dibuja dentro, aislado de la intranet', { skip: !hayFuente }, async t => {
  const { p } = await conZip(t, curso);
  await zipDe(p, 'Documentos');
  const esperado = {
    'acta.docx': /Acta de prueba.*Celda 8.*Segunda página/s, 'acta.doc': /Acta de prueba.*áéíóú ñ.*Segunda página/s, 'acta.odt': /Acta de prueba.*Celda 8/s, 'acta.rtf': /áéíóú ñ.*Celda 8/s,
    'charla.pptx': /Orden del día.*•\s*Primer punto.*Comparación/s, 'charla.ppt': /Diapositiva 1.*Punto dos.*Diapositiva 3/s, 'charla.odp': /Diapositiva 1.*Punto dos/s,
    'cuentas.xlsx': /Gasto 10.*2026-01-11/s, 'cuentas.xls': /Gasto 10/, 'cuentas.ods': /Gasto 10/
  };
  for (const [n, patron] of Object.entries(esperado)) {
    await zipDe(p, n);
    const f = await marco(p);
    assert.match(await f.evaluate(() => document.body.innerText), patron, n);
    assert.equal(await f.evaluate(() => { try { return parent.document.title; } catch { return 'aislado'; } }), 'aislado');
    if (n === 'cuentas.xlsx') {
      await f.click('nav button:text-is("Otra")');
      assert.match(await f.textContent('.tabla'), /Segunda hoja/);
      await f.click('nav button:text-is("Cuentas")');
      await f.evaluate(() => { const c = document.querySelector('.tabla'); c.scrollTop = c.scrollHeight; });
      await f.waitForFunction(() => { const c = document.querySelector('.tabla'); c.scrollTop = c.scrollHeight; return c.innerText.includes('Gasto 599'); });
    }
    await p.click('.zipBack');
  }
  await p.click('.zipBack');
  await zipDe(p, 'Medios');
  await p.waitForSelector('#zip .fileRow:has-text("foto.png") .thumb img');
  await zipDe(p, 'foto.jpg');
  await p.waitForSelector('.zipStage img');
  assert.equal(await p.isDisabled('[data-step="-1"]'), true);
  await p.keyboard.press('ArrowRight');
  await p.waitForSelector('#zipTitle:text-is("foto.png")');
  await p.click('[data-step="1"]');
  await (await marco(p)).waitForSelector('canvas');
  await p.click('[data-step="1"]');
  await p.waitForSelector('.zipStage audio');
  await p.click('[data-step="1"]');
  await p.waitForSelector('.zipStage video');
  assert.equal(await p.isDisabled('[data-step="1"]'), true);
  await p.click('.zipBack'); await p.click('.zipBack');
  await zipDe(p, 'datos.csv');
  assert.match(await (await marco(p)).textContent('table'), /Ana20/);
  await p.click('.zipBack');
  const titulo = await p.title();
  await zipDe(p, 'pagina.html');
  await p.waitForSelector('.zipStage iframe[sandbox=""]');
  assert.equal(await p.title(), titulo);
  await p.click('.zipBack');
  for (const [n, texto] of [['programa.exe', 'Sin vista previa'], ['roto.docx', 'No se pudo abrir'], ['vacio.txt', 'Archivo vacío']]) {
    await zipDe(p, n);
    await p.waitForSelector(`.zipStage .empty:has-text("${texto}") button:has-text("Descargar")`);
    await p.click('.zipBack');
  }
  assert.deepEqual(p.estado.errores.filter(e => !/Blocked script execution/.test(e)), []);
});

test('de un zip grande solo se lee lo que se abre, y también funciona si no se puede leer a trozos', { skip: !hayFuente }, async t => {
  const grande = empaquetar([{ n: 'relleno.bin', d: randomBytes(9e6), metodo: 0 }, { n: 'a/nota.txt', d: Buffer.from('hola') }]);
  await Promise.all([false, true].map(async sinTrozos => {
    const { m, p } = await conZip(t, grande, { sinTrozos }, 'Grande.zip');
    await zipDe(p, 'a');
    await zipDe(p, 'nota.txt');
    await p.waitForSelector('.zipStage pre:text-is("hola")');
    if (!sinTrozos) assert.ok(m.drive.trozos.length >= 2 && m.drive.trozos.reduce((a, b) => a + b) < 70000, String(m.drive.trozos));
    sinErrores(p);
  }));
});

test('nombres antiguos, contraseñas, rutas tramposas y zips dañados se explican sin romper nada', { skip: !hayFuente }, async t => {
  const raro = empaquetar([
    { crudo: Buffer.from([0x41, 0xa4, 0x6f, 0x2e, 0x74, 0x78, 0x74]), marca: 0, d: Buffer.from('eñe') },
    { n: 'clave.txt', d: Buffer.from('secreto'), marca: 0x801 }, { n: '../../fuera.txt', d: Buffer.from('fuera') },
    { n: 'mal.txt', d: Buffer.from('dañado'), crc: 1 }, { n: 'otro.txt', d: Buffer.from('x'), metodo: 0, marca: 0x800 }, { n: '__proto__/constructor.txt', d: Buffer.from('proto') },
    { n: 'w\\dos.txt', d: Buffer.from('barra') }
  ]);
  await Promise.all([
    (async () => {
      const { p } = await conZip(t, raro, {}, 'Raro.zip');
      await p.waitForSelector('#zip .fileRow');
      for (const n of ['Año.txt', 'fuera.txt', '__proto__', 'w']) assert.ok((await nombres(p)).includes(n), n);
      await zipDe(p, 'clave.txt');
      await p.waitForSelector('.zipStage .empty:has-text("Protegido con contraseña")');
      await p.click('.zipBack');
      await zipDe(p, 'mal.txt');
      await p.waitForSelector('.zipStage .empty:has-text("dañado")');
      sinErrores(p);
    })(),
    (async () => {
      const { p } = await conZip(t, curso.subarray(0, 100000), {}, 'Cortado.zip');
      await p.waitForSelector('#zip .empty:has-text("dañado o incompleto") button:has-text("Reintentar")');
      await p.click('.zipBack');
      await p.waitForSelector('#zip', { state: 'hidden' });
      sinErrores(p);
    })()
  ]);
});

test('si se retira el zip mientras se mira, la pantalla se cierra', { skip: !hayFuente }, async t => {
  const { m, p, archivo } = await conZip(t, curso);
  await zipDe(p, 'Leeme.md');
  await p.waitForSelector('.zipStage pre');
  archivo.trashed = true;
  m.drive.tocar(archivo);
  await p.evaluate(() => window.dispatchEvent(new Event('focus')));
  await p.waitForSelector('#zip', { state: 'hidden' });
  assert.equal(await p.locator('#zip *').count(), 0);
  sinErrores(p);
});

test('una descarga pedida sigue adelante aunque se cierre el zip', { skip: !hayFuente }, async t => {
  const { p } = await conZip(t, empaquetar([{ n: 'relleno.bin', d: randomBytes(7e6), metodo: 0 }, { n: 'nota.txt', d: Buffer.from('hola') }]), {}, 'Grande.zip');
  await p.waitForSelector('#zip .fileRow');
  let soltar;
  const espera = new Promise(r => { soltar = r; });
  await p.route(/alt=media/, async r => { await espera; await r.fallback(); });
  const baja = p.waitForEvent('download');
  await p.click('#zip [aria-label="Descargar nota.txt"]');
  await p.click('.zipBack');
  await p.waitForSelector('#zip', { state: 'hidden' });
  soltar();
  assert.equal(readFileSync(await (await baja).path(), 'utf8'), 'hola');
  sinErrores(p);
});
