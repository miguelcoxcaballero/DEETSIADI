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

async function iniciar(t, cuenta = titular) {
  const antes = new Set(d.archivos.keys()), padres = tarea.parents;
  const a = await m.entrar(cuenta, { hash: '#tarea=' + carpeta.appProperties.post });
  t.after(async () => {
    await a.context().close();
    tarea.parents = padres;
    carpeta.limitada = true;
    for (const id of d.archivos.keys()) if (!antes.has(id)) d.archivos.delete(id);
  });
  a.setDefaultTimeout(15000);
  return a;
}
async function abrir(t) {
  const a = await iniciar(t);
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

// El contenido de una carpeta tiene que acompañar a su tarea, también al cambiar de pestaña.
function ponerArchivo(t, destino, nombre) {
  const id = d.crear(titular, nombre, destino.id, {
    mimeType: 'text/plain', contenido: Buffer.from(nombre), app: new Set([titular])
  });
  t.after(() => { d.archivos.delete(id); });
  return '[data-file="' + id + '"]';
}

async function pararLectura(a, destino, todas = false) {
  await a.evaluate(({ id, todas }) => {
    const leer = window.fetch;
    window.fetch = async (...args) => {
      const respuesta = await leer(...args);
      const q = new URL(respuesta.url).searchParams.get('q');
      if (q?.includes(id) && !q.includes('mimeType') && !q.includes('deleCurso')) {
        const primera = !window.soltarArchivos;
        if (primera) window.espera = new Promise(resolve => { window.soltarArchivos = resolve; });
        if (primera || todas) await window.espera;
        else if (window.suelta) window.otraLectura = true;
      }
      return respuesta;
    };
  }, { id: destino.id, todas });
}

for (const responsable of [false, true]) {
  test('al abrir otra tarea no se ofrecen los adjuntos de la anterior en ' +
    (responsable ? 'Entregas' : 'Tu trabajo'), { skip: !hayFuente }, async t => {
    const otra = personales(d, segunda).carpetas[0];
    const uno = ponerArchivo(t, carpeta, 'Reserva.txt'), dos = ponerArchivo(t, otra, 'Programa.txt');
    const a = await iniciar(t, responsable ? coordina : titular);
    if (responsable) await a.click('[data-task-tab="work"]');
    await a.waitForSelector(uno);
    await pararLectura(a, otra);
    await a.click('#task .backTasks');
    await abrirTarea(a, segunda);
    await a.waitForSelector('#task h1:has-text("' + segunda + '")');
    if (responsable) await a.click('[data-task-tab="work"]');
    await a.waitForFunction(() => !!window.soltarArchivos);
    const visible = await a.isVisible(uno);
    await a.evaluate(() => window.soltarArchivos());
    await a.waitForSelector(dos);
    assert.ok(!visible, 'El primer adjunto se mostró en la segunda tarea');
    assert.equal(await a.locator(uno).count(), 0);
    sinErrores(a);
  });
}

for (const quitar of [false, true]) {
  test('una lectura atrasada no revierte la lista después de ' + (quitar ? 'quitar' : 'subir') +
    ' un adjunto', { skip: !hayFuente }, async t => {
    const primero = ponerArchivo(t, carpeta, 'Plano.txt');
    const a = await iniciar(t);
    await a.waitForSelector(primero);
    await pararLectura(a, carpeta);
    await a.evaluate(() => dispatchEvent(new Event('focus')));
    await a.waitForFunction(() => !!window.soltarArchivos);
    if (quitar) {
      await a.click('.panel [data-unattach]');
      await a.click('#ask .primary');
      await a.waitForSelector(primero, { state: 'detached' });
    } else {
      await a.setInputFiles('#taskUpload', fichero('Turnos.txt'));
      await a.waitForSelector('.panel [data-file]:has-text("Turnos.txt")');
    }
    await a.evaluate(n => {
      window.retrocesos = 0;
      new MutationObserver(() => {
        if (document.querySelectorAll('.panel [data-file]').length !== n) window.retrocesos++;
      }).observe(document.querySelector('#content'), { childList: true, subtree: true });
      window.suelta = true;
      window.soltarArchivos();
    }, quitar ? 0 : 2);
    await a.waitForFunction(() => window.otraLectura);
    assert.equal(await a.evaluate(() => window.retrocesos), 0);
    sinErrores(a);
  });
}

for (const operacion of ['Entregar', 'Marcar como completada', 'Devolver']) {
  test('antes de ' + operacion + ' hay que conocer los adjuntos de la tarea', { skip: !hayFuente }, async t => {
    const responsable = operacion === 'Devolver';
    const otra = personales(d, segunda).carpetas[0];
    const archivo = operacion !== 'Marcar como completada' && ponerArchivo(t, otra, 'Adjunto.txt');
    if (responsable) {
      const id = d.crear(titular, 'Estado de la entrega.json', otra.id, {
        mimeType: 'application/json', contenido: Buffer.from(JSON.stringify({ estado: 'entregada' })),
        appProperties: { deleTipo: 'estado', deleCurso: d.ids.curso, persona: titular, estado: 'entregada', post: otra.appProperties.post }
      });
      t.after(() => { d.archivos.delete(id); });
    }
    const a = await iniciar(t, responsable ? coordina : titular);
    const boton = a.locator(responsable ? '[data-return]' : '[data-deliver="entregada"]');
    await pararLectura(a, otra, true);
    await a.click('#task .backTasks');
    await abrirTarea(a, segunda);
    if (responsable) await a.click('[data-task-tab="work"]');
    await a.waitForFunction(() => !!window.soltarArchivos);
    await boton.waitFor();
    const antes = await boton.isEnabled();
    await a.evaluate(() => window.soltarArchivos());
    if (archivo) await a.waitForSelector(archivo);
    await boton.click();
    await a.waitForSelector('#ask[open]');
    assert.equal(antes, false, 'La lista sigue sin llegar de Drive');
    assert.equal((await a.textContent('#ask .primary')).trim(), operacion);
    if (operacion === 'Entregar') assert.match(await a.textContent('#askText'), /1 archivo/);
    sinErrores(a);
  });
}

for (const editar of [true, false]) {
  test('selector abierto mientras cambia ' + (editar ? 'el enunciado' : 'solo la versión de Drive'), { skip: !hayFuente }, async t => {
    const post = d.archivos.get(carpeta.appProperties.post);
    const original = { ...post };
    t.after(() => d.archivos.set(post.id, original));
    const a = await abrir(t);
    const elegir = a.waitForEvent('filechooser');
    await a.click('#popMenu button:has-text("Subir")');
    const selector = await elegir;
    if (editar) {
      const texto = 'Preparar el aula nueva';
      post.contenido = Buffer.from(post.contenido.toString().replace(primera, texto));
      d.tocar(post);
      await a.waitForSelector('#task h1:has-text("' + texto + '")');
    } else {
      post.version++;
    }
    const antes = new Set(d.archivos.keys());
    await selector.setFiles([fichero('Lista del aula.txt')]);
    await a.waitForFunction(() => document.querySelector('.panel [data-file]') ||
      /ha cambiado/i.test(document.querySelector('#toast:popover-open')?.textContent || ''));
    const nuevos = [...d.archivos.values()].filter(f => !antes.has(f.id));
    if (editar) {
      assert.equal(nuevos.length, 0);
      assert.match(await a.locator('#toast').textContent(), /ha cambiado/);
    } else {
      assert.equal(nuevos.length, 1);
      assert.deepEqual(nuevos[0].parents, [carpeta.id]);
    }
    sinErrores(a);
  });
}
