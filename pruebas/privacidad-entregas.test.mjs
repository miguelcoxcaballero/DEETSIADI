// Solo se usan las cuentas ficticias y los permisos del Drive en memoria.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { seguro, abrirArea, nuevaTarea, aviso, personales, sinErrores } from './ayuda.mjs';

async function preparar(t) {
  const m = await montar();
  t.after(() => m.cerrar());
  const { drive } = m;
  const area = drive.archivos.get(drive.ids.comu);
  const coordina = area.permisos.find(p => p.role === 'writer').email;
  const [persona, otra] = [...drive.efectivos(area)].filter(([, p]) => p.role === 'reader').map(([email]) => email);
  const c = await seguro(await m.entrar(coordina));
  await abrirArea(c, 'comu', 'Tareas');
  const titulo = 'Práctica individual';
  return {
    drive, c, persona, otra,
    asignar: (gente = [persona], privada = true) => nuevaTarea(c, { titulo, gente, privada }),
    carpetas: () => personales(drive, titulo).carpetas,
    carpeta: () => personales(drive, titulo).carpetas[0],
    async abrir(opciones = {}) {
      const id = personales(drive, titulo).tareas[0].appProperties.post;
      const p = await seguro(await m.entrar(persona, { hash: '#tarea=' + id, ...opciones }));
      await p.waitForSelector('#task .panel');
      await p.waitForFunction(() => !document.querySelector('#task .panel').textContent.includes('Buscando tu carpeta'));
      return p;
    }
  };
}

async function sinEdicion(p) {
  const controles = p.locator('#task .panel :is([data-deliver],[data-attach],[data-unattach]):enabled');
  assert.equal(await controles.count(), 0, 'No debe ofrecer cambios que esta sesión no puede realizar');
}

function rechazarPrivacidad(drive) {
  drive.fallos.push({
    cuando: r => r.method === 'PATCH' && r.body?.includes('inheritedPermissionsDisabled'),
    status: 403, reason: 'insufficientFilePermissions', veces: 1
  });
}

test('si Drive no confirma la privacidad, la entrega espera hasta un reintento correcto', { skip: !hayFuente }, async t => {
  const { drive, c, persona, otra, asignar, carpeta, carpetas, abrir } = await preparar(t);
  rechazarPrivacidad(drive);
  await asignar();
  await aviso(c, 'Drive no ha permitido limitar el acceso');
  const id = carpeta().id;
  assert.equal(carpeta().limitada, false);
  assert.notEqual(drive.rol(carpeta(), persona), 'writer', 'No conceder edición sobre una entrega aún visible');
  assert.equal(drive.correos.length, 0, 'No avisar de que la carpeta está lista');
  const p = await abrir();
  await sinEdicion(p);
  await c.locator('#toast').getByRole('button', { name: 'Reintentar' }).click();
  await aviso(c, 'Tarea asignada');
  assert.deepEqual(carpetas().map(f => f.id), [id]);
  assert.equal(carpeta().limitada, true);
  assert.equal(drive.rol(carpeta(), persona), 'writer');
  assert.equal(drive.rol(carpeta(), otra), undefined);
  assert.equal(drive.correos.length, 1);
  await p.waitForSelector('#task .panel [data-attach]');
  sinErrores(c, p);
});

test('un fallo parcial no duplica avisos ni permisos de las entregas ya protegidas', { skip: !hayFuente }, async t => {
  const { drive, c, persona, otra, asignar, carpetas } = await preparar(t);
  rechazarPrivacidad(drive);
  await asignar([persona, otra]);
  await aviso(c, 'Drive no ha permitido limitar el acceso');
  const snapshot = carpetas().map(f => f.id).sort();
  assert.equal(snapshot.length, 2);
  assert.equal(drive.correos.length, 1);
  assert.equal(drive.correos[0].para, carpetas().find(f => f.limitada).appProperties.persona);
  await c.locator('#toast').getByRole('button', { name: 'Reintentar' }).click();
  await aviso(c, 'Tarea asignada');
  assert.deepEqual(carpetas().map(f => f.id).sort(), snapshot);
  assert.deepEqual(drive.correos.map(correo => correo.para).sort(), [persona, otra].sort());
  for (const f of carpetas()) {
    assert.ok(f.limitada);
    assert.equal(drive.rol(f, f.appProperties.persona), 'writer');
    assert.equal(drive.rol(f, f.appProperties.persona === persona ? otra : persona), undefined);
  }
  sinErrores(c);
});

test('una sesión con permiso de solo lectura puede consultar su entrega sin modificarla', { skip: !hayFuente }, async t => {
  const { c, asignar, abrir } = await preparar(t);
  await asignar();
  await aviso(c, 'Tarea asignada');
  const p = await abrir({ scopes: ['https://www.googleapis.com/auth/drive.readonly'] });
  await sinEdicion(p);
  assert.match(await p.locator('#task .panel').innerText(), /Tu trabajo[\s\S]*Tu carpeta es de solo lectura/);
  sinErrores(c, p);
});

test('retirar la edición de una carpeta actualiza los controles de la entrega abierta', { skip: !hayFuente }, async t => {
  const { drive, c, persona, asignar, carpeta, abrir } = await preparar(t);
  await asignar();
  await aviso(c, 'Tarea asignada');
  const p = await abrir();
  await p.waitForSelector('#task .panel [data-attach]');
  drive.dar(carpeta().id, persona, 'reader');
  drive.tocar(carpeta());
  await p.waitForSelector('#task .panel [data-attach]', { state: 'hidden' });
  await sinEdicion(p);
  assert.match(await p.locator('#task .panel').innerText(), /Tu trabajo[\s\S]*Tu carpeta es de solo lectura/);
  drive.dar(carpeta().id, persona, 'writer');
  drive.tocar(carpeta());
  await p.waitForSelector('#task .panel [data-attach]');
  assert.equal(await p.locator('#task .panel [data-deliver]:enabled').count(), 1);
  sinErrores(c, p);
});


for (const privada of [true, false]) {
  test('el último paso del reparto habilita la entrega ' + (privada ? 'privada' : 'visible'), { skip: !hayFuente }, async t => {
    const { drive, c, persona, asignar, carpeta, abrir } = await preparar(t);
    drive.fallos.push({
      cuando: r => r.method === 'PATCH' && r.body?.includes('"lista":"1"'),
      status: 403, reason: 'insufficientFilePermissions', veces: 1
    });
    await asignar([persona], privada);
    await aviso(c, 'Falta la carpeta');
    assert.equal(drive.rol(carpeta(), persona), 'writer');
    assert.notEqual(carpeta().appProperties.lista, '1');
    const p = await abrir();
    await sinEdicion(p);
    assert.match(await p.locator('#task .panel').innerText(), /aún no está lista/);
    await c.locator('#toast').getByRole('button', { name: 'Reintentar' }).click();
    await aviso(c, 'Tarea asignada');
    assert.equal(carpeta().appProperties.lista, '1');
    await p.waitForSelector('#task .panel [data-attach]:enabled');
    await p.click('[data-deliver="entregada"]');
    await p.click('#ask .primary');
    await aviso(p, 'Entregada.');
    assert.equal(drive.correos.length, 1);
    sinErrores(c, p);
  });
}
