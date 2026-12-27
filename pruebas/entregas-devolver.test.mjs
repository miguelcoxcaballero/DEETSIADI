// La persona que revisa puede seguir siendo propietaria de las carpetas aunque deje de coordinar.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, abrirTarea, aviso, nuevaTarea, personales, sinErrores } from './ayuda.mjs';

let m, d, area, coordina, titular, carpeta, tarea;
function registrar(estado) {
  return d.crear(titular, 'Estado de la entrega.json', carpeta.id, {
    mimeType: 'application/json', contenido: Buffer.from(JSON.stringify({ estado })),
    appProperties: { deleTipo: 'estado', deleCurso: d.ids.curso, persona: titular, estado, post: carpeta.appProperties.post }
  });
}
before(async () => {
  if (!hayFuente) return;
  m = await montar();
  d = m.drive;
  area = d.archivos.get(d.ids.comu);
  coordina = area.permisos.find(x => x.role === 'writer').email;
  titular = d.archivos.get(d.ids.raiz).permisos.find(x => x.role === 'reader' && d.rol(area, x.email) === 'reader').email;
  const c = await m.entrar(coordina);
  const titulo = 'Preparar la reunión';
  await abrirArea(c, 'comu', 'Tareas');
  await nuevaTarea(c, { titulo, gente: [titular], avisar: false });
  await aviso(c, 'Tarea asignada');
  ({ carpetas: [carpeta], tareas: [tarea] } = personales(d, titulo));
  registrar('entregada');
  sinErrores(c);
  await c.context().close();
});
after(() => m?.cerrar());

for (const cambio of ['tarea movida', 'coordinación retirada', 'carpeta sin limitar', 'entrega posterior', 'archivo nuevo', 'archivo editado', 'archivo compartido', 'otra tarea en pantalla', 'sin cambios']) {
  test('devolver con comentario tras confirmar: ' + cambio, { skip: !hayFuente }, async t => {
    const ids = new Set(d.archivos.keys()), padres = tarea.parents, permisos = area.permisos;
    const c = await m.entrar(coordina, { hash: '#tarea=' + carpeta.appProperties.post });
    t.after(async () => {
      await c.context().close();
      area.permisos = permisos;
      tarea.parents = padres;
      carpeta.limitada = true;
      for (const id of d.archivos.keys()) if (!ids.has(id)) d.archivos.delete(id);
    });
    c.setDefaultTimeout(15000);
    // Una versión nueva sin edición (compartir, abrir) no debe impedir la devolución.
    const adjunto = d.archivos.get(d.crear(titular, 'Acta.txt', carpeta.id, { mimeType: 'text/plain' }));
    await c.click('[data-task-tab="work"]');
    await c.waitForSelector('[data-file="' + adjunto.id + '"]', { state: 'attached' });
    await c.click('[data-return]');
    await c.fill('#askNote textarea', 'Revisar el archivo de la primera entrega');
    if (cambio === 'tarea movida') tarea.parents = [d.crear(coordina, 'Archivo', null)];
    if (cambio === 'coordinación retirada') d.dar(area.id, coordina, 'reader');
    if (cambio === 'carpeta sin limitar') carpeta.limitada = false;
    if (cambio === 'entrega posterior') {
      registrar('anulada');
      registrar('entregada');
    }
    if (cambio === 'archivo editado') d.tocar(adjunto);
    if (cambio === 'archivo compartido') adjunto.version++;
    if (cambio === 'archivo nuevo') d.crear(titular, 'Nuevo.txt', carpeta.id, { mimeType: 'text/plain' });
    const cambiaVista = cambio === 'otra tarea en pantalla';
    if (cambiaVista) await c.evaluate(id => {
      const pedir = window.fetch;
      window.fetch = async (...args) => {
        const res = await pedir(...args);
        const q = new URL(res.url).searchParams.get('q');
        if (q?.includes(id) && q.includes('mimeType') && !window.seguirDevolucion)
          await new Promise(resolve => { window.seguirDevolucion = resolve; });
        return res;
      };
    }, carpeta.id);
    await c.click('#ask .primary');
    if (cambiaVista) {
      await c.waitForFunction(() => !!window.seguirDevolucion);
      await c.click('#task .backTasks');
      await abrirTarea(c, 'Cartel de la jornada');
      await c.waitForSelector('#task h1:has-text("Cartel de la jornada")');
      await c.evaluate(() => window.seguirDevolucion());
    }
    await c.waitForFunction(() => document.querySelector('#toast')?.matches(':popover-open') && /Devuelta a|ha cambiado/.test(document.querySelector('#toast').textContent));
    const enviadas = [...d.archivos.values()].filter(f => f.appProperties.estado === 'devuelta');
    assert.equal(enviadas.length, ['sin cambios', 'archivo compartido'].includes(cambio) || cambiaVista ? 1 : 0);
    if (enviadas.length) {
      assert.deepEqual(enviadas[0].parents, [carpeta.id]);
      assert.equal(JSON.parse(enviadas[0].contenido).comentario, 'Revisar el archivo de la primera entrega');
    }
    sinErrores(c);
  });
}
