// Otras sesiones pueden cambiar el área mientras Drive prepara cada entrega.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, nuevaTarea, personales, aviso, sinErrores } from './ayuda.mjs';

async function preparar(t) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, raiz = d.archivos.get(d.ids.raiz), area = d.archivos.get(d.ids.comu);
  const admin = raiz.permisos.find(r => r.role === 'owner').email;
  const coordinacion = raiz.permisos.find(r => r.role === 'reader' && d.rol(area, r.email) === 'writer').email;
  const [titular, otra] = raiz.permisos.filter(r => r.role === 'reader' && d.rol(area, r.email) === 'reader').map(r => r.email);
  const p = await m.entrar(admin);
  await abrirArea(p, 'comu', 'Tareas');
  return { p, d, raiz, area, coordinacion, titular, otra };
}

function duranteLaEntrega(d, titular, limitada, cambiar) {
  const atender = d.atender.bind(d);
  let accion = false;
  const permisos = [];
  d.atender = pet => {
    const ruta = new URL(pet.url).pathname, respuesta = atender(pet);
    const propia = personales(d, 'Plano').carpetas.find(f => f.appProperties.persona === titular);
    if (propia && ruta.endsWith('/' + propia.id + '/permissions')) {
      if (pet.method === 'POST' && accion) permisos.push(JSON.parse(pet.body.toString()).emailAddress);
      if (pet.method === 'GET' && propia.limitada === limitada && !accion) {
        accion = true;
        cambiar(propia);
      }
    }
    return respuesta;
  };
  return () => {
    assert.ok(accion, 'No se llegó al cambio de permisos');
    return permisos;
  };
}

for (const [privada, limitada] of [[false, false], [true, false], [true, true]]) {
  test('una baja al asignar una entrega ' + (!privada ? 'visible' : limitada ? 'ya limitada' : 'todavía abierta') +
    ' impide compartirla y avisar', { skip: !hayFuente }, async t => {
      const { p, d, raiz, titular, otra } = await preparar(t);
      const permisos = duranteLaEntrega(d, titular, limitada, () => {
        raiz.permisos = raiz.permisos.filter(r => r.email !== titular);
        d.tocar(raiz);
      });
      await nuevaTarea(p, { titulo: 'Plano', gente: [titular, otra], privada });
      await p.waitForFunction(() => /Tarea asignada|acceso al área|Falta la carpeta/.test(document.querySelector('#toast').textContent));
      const carpetas = personales(d, 'Plano').carpetas;
      const propia = carpetas.find(f => f.appProperties.persona === titular);
      const pendiente = carpetas.find(f => f.appProperties.persona === otra);
      assert.ok(!permisos().includes(titular));
      assert.equal(d.rol(propia, titular), undefined);
      assert.notEqual(propia.appProperties.lista, '1');
      assert.equal(d.rol(pendiente, otra), 'writer');
      assert.equal(pendiente.appProperties.lista, '1');
      assert.deepEqual(d.correos.map(c => c.para), [otra]);
      await aviso(p, 'acceso al área');
      sinErrores(p);
    });
}

for (const limitada of [false, true]) {
  test('al dejar de coordinar ' + (limitada ? 'después' : 'antes') +
    ' de limitar la entrega no se conserva acceso a ella', { skip: !hayFuente }, async t => {
      const { p, d, area, titular, coordinacion } = await preparar(t);
      const permisos = duranteLaEntrega(d, titular, limitada, () => {
        d.dar(area.id, coordinacion, 'reader');
        d.tocar(area);
      });
      await nuevaTarea(p, { titulo: 'Plano', gente: [titular] });
      await aviso(p, 'Tarea asignada');
      const propia = personales(d, 'Plano').carpetas[0];
      assert.ok(!permisos().includes(coordinacion));
      assert.ok(propia.limitada);
      assert.equal(d.rol(propia, coordinacion), undefined);
      assert.equal(d.rol(propia, titular), 'writer');
      assert.deepEqual(d.correos.map(c => c.para), [titular]);
      sinErrores(p);
    });
}

for (const limitada of [false, true]) {
  test('el relevo de coordinación ' + (limitada ? 'al cerrar' : 'al preparar') +
    ' la carpeta mantiene la entrega privada disponible para el equipo actual', { skip: !hayFuente }, async t => {
      const { p, d, area, titular, coordinacion, otra } = await preparar(t);
      const permisos = duranteLaEntrega(d, titular, limitada, () => {
        d.dar(area.id, coordinacion, 'reader');
        d.dar(area.id, otra, 'writer');
        d.tocar(area);
      });
      await nuevaTarea(p, { titulo: 'Plano', gente: [titular] });
      await aviso(p, 'Tarea asignada');
      const propia = personales(d, 'Plano').carpetas[0];
      assert.equal(permisos().filter(e => e === otra).length, 1);
      assert.equal(d.rol(propia, coordinacion), undefined);
      assert.equal(d.rol(propia, otra), 'writer');
      assert.equal(d.rol(propia, titular), 'writer');
      assert.deepEqual(d.correos.map(c => c.para), [titular]);
      sinErrores(p);
    });
}
