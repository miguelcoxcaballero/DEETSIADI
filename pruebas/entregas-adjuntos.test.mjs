// La entrega del Drive simulado se prepara una vez. Cada confirmación abre una sesión nueva.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, aceptarGestion, aviso, nuevaTarea, personales, sinErrores } from './ayuda.mjs';

let m, d, titular, carpeta, tarea;
before(async () => {
  if (!hayFuente) return;
  m = await montar();
  d = m.drive;
  const area = d.archivos.get(d.ids.comu);
  const coordina = area.permisos.find(x => x.role === 'writer').email;
  titular = d.archivos.get(d.ids.raiz).permisos.find(x => x.role === 'reader' && d.rol(area, x.email) === 'reader').email;
  const p = await m.entrar(coordina);
  const titulo = 'Plano de la sala';
  await abrirArea(p, 'comu', 'Tareas');
  await nuevaTarea(p, { titulo, gente: [titular], avisar: false });
  await aviso(p, 'Tarea asignada');
  ({ carpetas: [carpeta], tareas: [tarea] } = personales(d, titulo));
  sinErrores(p);
  await p.context().close();
});
after(() => m?.cerrar());

async function abrir(t, autorizar = false) {
  const id = d.crear(titular, 'Plano.txt', carpeta.id, {
    mimeType: 'text/plain', contenido: Buffer.from('Plano'), app: new Set(autorizar ? [] : [titular])
  });
  const a = await m.entrar(titular, { hash: '#tarea=' + carpeta.appProperties.post });
  t.after(async () => {
    await a.context().close();
    d.archivos.delete(id);
  });
  a.setDefaultTimeout(15000);
  await a.click('[data-unattach="' + id + '"]');
  await a.waitForSelector('#ask[open]');
  return { a, fichero: d.archivos.get(id) };
}

for (const cambio of ['archivo', 'tarea', 'nombre', 'versión', 'entregada', 'acaba de entregarse', 'entregada y anulada', 'carpeta abierta', 'autorización', 'acceso cambiado al autorizar']) {
  test('quitar un adjunto comprueba su destino después de confirmar: ' + cambio, { skip: !hayFuente }, async t => {
    const permiso = cambio === 'autorización' || cambio === 'acceso cambiado al autorizar';
    const { a, fichero } = await abrir(t, permiso);
    if (permiso) {
      await a.click('#ask .primary');
      await a.waitForSelector('#manageAccess[open]');
    }
    if (cambio === 'nombre') fichero.name = 'Otro plano.txt';
    else if (cambio === 'versión') d.tocar(fichero);
    else if (cambio === 'carpeta abierta' || cambio === 'acceso cambiado al autorizar') {
      carpeta.limitada = false;
      t.after(() => { carpeta.limitada = true; });
    } else if (['entregada', 'acaba de entregarse', 'entregada y anulada'].includes(cambio)) {
      for (const estado of cambio === 'entregada y anulada' ? ['entregada', 'anulada'] : ['entregada']) {
        const id = d.crear(titular, 'Estado de la entrega.json', carpeta.id, {
          mimeType: 'application/json', contenido: Buffer.from(JSON.stringify({ estado })),
          appProperties: { deleTipo: 'estado', deleCurso: d.ids.curso, persona: titular, estado, post: carpeta.appProperties.post }
        });
        t.after(() => { d.archivos.delete(id); });
      }
      if (cambio === 'entregada') await a.waitForSelector('.panel .state.done');
    } else {
      const destino = cambio === 'tarea' ? tarea : fichero, anterior = destino.parents;
      const nueva = d.crear(titular, 'Archivo', null);
      destino.parents = [nueva];
      t.after(() => { destino.parents = anterior; d.archivos.delete(nueva); });
    }
    const escritura = a.waitForResponse(r => r.ok() && r.request().method() === 'PATCH' && new URL(r.url()).pathname.endsWith('/' + fichero.id));
    if (permiso) await aceptarGestion(a);
    else await a.click('#ask .primary');
    await Promise.race([escritura, aviso(a, 'ha cambiado')]);
    assert.equal(fichero.trashed, false, 'El archivo debe conservarse en Drive');
    sinErrores(a);
  });
}

for (const permiso of [false, true]) {
  test('quitar un adjunto de su entrega lo lleva a la papelera de Drive' + (permiso ? ' tras autorizar' : ''), { skip: !hayFuente }, async t => {
    const { a, fichero } = await abrir(t, permiso);
    await a.click('#ask .primary');
    if (permiso) await aceptarGestion(a);
    await a.waitForSelector('[data-unattach]', { state: 'detached' });
    assert.equal(fichero.trashed, true);
    assert.equal(carpeta.trashed, false);
    sinErrores(a);
  });
}
