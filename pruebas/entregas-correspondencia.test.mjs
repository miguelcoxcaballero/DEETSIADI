// Mover por error una carpeta o un justificante en Drive no cambia a quién pertenece.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, aviso, nuevaTarea, personales, seguro, sinErrores } from './ayuda.mjs';

const titulo = 'Preparar las acreditaciones';
async function tarea(t) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, area = d.archivos.get(d.ids.comu);
  const coordina = area.permisos.find(x => x.role === 'writer').email;
  const titular = d.archivos.get(d.ids.raiz).permisos.find(x => x.role === 'reader' && d.rol(area, x.email) === 'reader').email;
  const c = await seguro(await m.entrar(coordina));
  await abrirArea(c, 'comu', 'Tareas');
  await nuevaTarea(c, { titulo, gente: [titular], avisar: false });
  await aviso(c, 'Tarea asignada');
  const { carpetas: [carpeta], tareas: [entregas] } = personales(d, titulo);
  const post = carpeta.appProperties.post;
  sinErrores(c);
  await c.context().close();
  const entrar = async cuenta => seguro(await m.entrar(cuenta, { hash: '#tarea=' + post }));
  return { d, carpeta, entregas, coordina, titular, post, entrar };
}

for (const caso of ['otra tarea', 'otra persona', 'correcto']) {
  test('el estado de una entrega corresponde a la tarea y su titular: ' + caso, { skip: !hayFuente }, async t => {
    const { d, carpeta, coordina, titular, post, entrar } = await tarea(t);
    const estado = 'entregada';
    d.crear(titular, 'Estado de la entrega.json', carpeta.id, {
      mimeType: 'application/json', contenido: Buffer.from(JSON.stringify({ estado })),
      appProperties: { deleTipo: 'estado', deleCurso: d.ids.curso, estado,
        persona: caso === 'otra persona' ? coordina : titular, post: caso === 'otra tarea' ? d.ids.tareaVieja : post }
    });
    const p = await entrar(titular);
    await p.waitForSelector('#task [data-deliver]');
    assert.equal(await p.getAttribute('#task [data-deliver]', 'data-deliver'), caso === 'correcto' ? 'anulada' : 'entregada');
    const c = await entrar(coordina);
    await c.click('[data-task-tab="work"]');
    await c.waitForSelector('.works .work');
    assert.equal(await c.locator('[data-return]').count(), caso === 'correcto' ? 1 : 0);
    sinErrores(c, p);
  });
}

for (const caso of ['traslado', 'reparto']) {
  test('una carpeta personal de otra tarea conserva su contenido y sus permisos: ' + caso, { skip: !hayFuente }, async t => {
    const { d, carpeta, entregas, titular, post, coordina, entrar } = await tarea(t);
    const ajena = d.archivos.get(d.crear(coordina, 'Entrega anterior', entregas.id, {
      limitada: true, app: new Set([coordina]), createdTime: '2000-01-01T00:00:00Z',
      appProperties: { ...carpeta.appProperties, post: d.ids.tareaVieja }
    }));
    const documento = d.crear(coordina, 'Informe.txt', ajena.id, { mimeType: 'text/plain' });
    if (caso === 'traslado') {
      d.dar(ajena.id, titular, 'writer');
      const correcto = d.crear(titular, 'Programa.txt', carpeta.id, { mimeType: 'text/plain' });
      const p = await entrar(titular);
      await p.waitForSelector('#task .panel [data-file]');
      assert.equal(await p.locator('[data-file="' + documento + '"]').count(), 0);
      assert.equal(await p.locator('[data-file="' + correcto + '"]').count(), 1);
      sinErrores(p);
    } else {
      carpeta.trashed = true;
      const antes = structuredClone(ajena.permisos);
      const c = await entrar(coordina);
      await c.click('#task [data-options]');
      await c.click('#commands [data-edit]');
      await c.fill('#entry [name=text]', 'Asignación revisada');
      await c.click('#entry [type=submit]');
      await c.waitForFunction(() => /Tarea asignada|Falta la carpeta|ha cambiado/.test(document.querySelector('#toast').textContent));
      assert.deepEqual(ajena.permisos, antes);
      assert.equal(ajena.appProperties.post, d.ids.tareaVieja);
      assert.ok(personales(d, titulo).carpetas.some(f => !f.trashed && f.appProperties.post === post && d.rol(f, titular) === 'writer'));
      sinErrores(c);
    }
  });
}
