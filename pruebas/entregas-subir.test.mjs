// El selector de archivos puede seguir abierto mientras otra pestaña entrega o cambia la carpeta.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, abrirTarea, aviso, nuevaTarea, personales, sinErrores } from './ayuda.mjs';

let m, d, titular, coordina, tarea, carpeta;
const primera = 'Reservar el aula', segunda = 'Revisar el programa';
before(async () => {
  if (!hayFuente) return;
  m = await montar();
  d = m.drive;
  const area = d.archivos.get(d.ids.comu);
  coordina = area.permisos.find(x => x.role === 'writer').email;
  titular = d.archivos.get(d.ids.raiz).permisos.find(x => x.role === 'reader' && d.rol(area, x.email) === 'reader').email;
  for (const titulo of [primera, segunda]) {
    const c = await m.entrar(coordina);
    await abrirArea(c, 'comu', 'Tareas');
    await nuevaTarea(c, { titulo, gente: [titular], avisar: false });
    await aviso(c, 'Tarea asignada');
    assert.equal(personales(d, titulo).carpetas.length, 1);
    sinErrores(c);
    await c.context().close();
  }
  ({ carpetas: [carpeta], tareas: [tarea] } = personales(d, primera));
});
after(() => m?.cerrar());

async function abrir(t) {
  const antes = new Set(d.archivos.keys()), padres = tarea.parents;
  const a = await m.entrar(titular, { hash: '#tarea=' + carpeta.appProperties.post });
  t.after(async () => {
    await a.context().close();
    tarea.parents = padres;
    carpeta.limitada = true;
    for (const id of d.archivos.keys()) if (!antes.has(id)) d.archivos.delete(id);
  });
  a.setDefaultTimeout(15000);
  await a.click('[data-attach]');
  return a;
}
async function cambiar(a, cambio) {
  if (cambio === 'otra tarea') {
    await a.click('#task .backTasks');
    await abrirTarea(a, segunda);
    await a.waitForSelector('#task h1:has-text("' + segunda + '")');
    await a.waitForSelector('[data-attach]');
  }
  if (cambio === 'carpeta sin limitar') carpeta.limitada = false;
  if (cambio === 'tarea movida') tarea.parents = [d.crear(coordina, 'Archivo', null)];
  if (cambio === 'trabajo ya entregado') d.crear(titular, 'Estado de la entrega.json', carpeta.id, {
    mimeType: 'application/json', contenido: Buffer.from(JSON.stringify({ estado: 'entregada' })),
    appProperties: { deleTipo: 'estado', deleCurso: d.ids.curso, persona: titular, estado: 'entregada', post: carpeta.appProperties.post }
  });
}
const fichero = name => ({ name, mimeType: 'text/plain', buffer: Buffer.from('Versión privada') });

for (const accion of ['Subir', 'Documento de Google']) {
  const cambios = ['carpeta sin limitar', 'tarea movida', 'trabajo ya entregado', 'sin cambios'];
  if (accion === 'Subir') cambios.unshift('otra tarea');
  for (const cambio of cambios) test(accion + ' desde Tu trabajo: ' + cambio, { skip: !hayFuente }, async t => {
    const a = await abrir(t);
    const subir = accion === 'Subir';
    const opcion = '#popMenu button:has-text("' + accion + '")';
    let selector;
    if (subir) {
      const elegir = a.waitForEvent('filechooser');
      await a.click(opcion);
      selector = await elegir;
    } else {
      await a.evaluate(() => {
        window.open = () => ({ location: { replace() {} }, close() { window.cerrado = true; } });
      });
    }
    await cambiar(a, cambio);
    const antes = new Set(d.archivos.keys());
    if (subir) await selector.setFiles([fichero('Aula.txt'), fichero('Horario.txt')]);
    else await a.click(opcion);
    const esperados = cambio === 'sin cambios' ? (subir ? 2 : 1) : 0;
    await a.waitForFunction(n => document.querySelectorAll('.panel [data-file]').length >= (n || 1) ||
      /ha cambiado/i.test(document.querySelector('#toast:popover-open')?.textContent || ''), esperados);
    const nuevos = [...d.archivos.values()].filter(f => !antes.has(f.id));
    assert.equal(nuevos.length, esperados);
    for (const f of nuevos) assert.deepEqual(f.parents, [carpeta.id]);
    if (esperados && subir) assert.deepEqual(nuevos.map(f => f.name).sort(), ['Aula.txt', 'Horario.txt']);
    if (!esperados && !subir) assert.ok(await a.evaluate(() => window.cerrado));
    sinErrores(a);
  });
}

test('si cambia el acceso durante una tanda no empieza la siguiente', { skip: !hayFuente }, async t => {
  const a = await abrir(t);
  const elegir = a.waitForEvent('filechooser');
  await a.click('#popMenu button:has-text("Subir")');
  const crear = d.crear, recibidos = [];
  d.crear = function (autor, nombre, padre, opciones) {
    const id = crear.call(this, autor, nombre, padre, opciones);
    if (padre === carpeta.id && nombre.endsWith('.txt')) {
      recibidos.push(nombre);
      carpeta.limitada = false;
    }
    return id;
  };
  t.after(() => { d.crear = crear; });
  await (await elegir).setFiles(['Uno.txt', 'Dos.txt', 'Tres.txt', 'Cuatro.txt'].map(fichero));
  await a.waitForFunction(() => !document.querySelector('.loadingFile') &&
    (document.querySelectorAll('.panel [data-file]').length === 4 ||
      /ha cambiado/i.test(document.querySelector('#toast:popover-open')?.textContent || '')));
  assert.ok(recibidos.length >= 1 && recibidos.length <= 2);
  assert.ok(!recibidos.includes('Tres.txt') && !recibidos.includes('Cuatro.txt'));
  sinErrores(a);
});
