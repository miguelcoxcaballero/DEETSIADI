// Desde una tarea abierta, la copia debe identificarse como tal, también si algún adjunto conserva el acceso de origen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, abrirTarea, crear, seguro, aviso, sinErrores } from './ayuda.mjs';

const cuenta = 'direccion@example.com', miembro = 'ana@example.com';
async function reutilizar(t, { asignar = false, tipo = 'Tarea', copiable = false, corte, nombre = 'Guion' } = {}) {
  const m = await montar({ preparar: d => {
    d.crear('coordina@example.com', nombre, d.ids.comu, {
      mimeType: 'application/vnd.google-apps.document', app: copiable ? new Set([cuenta]) : new Set()
    });
  } });
  t.after(() => m.cerrar());
  const p = await seguro(await m.entrar(cuenta, { ancho: 390, alto: 844, movil: true }));
  await abrirArea(p, 'comu', 'Tareas');
  await crear(p);
  await p.click('#composer [data-new=Tarea]');
  await p.fill('[name=title]', 'Preparar la jornada');
  await p.click('[data-add=intranet]');
  await p.click('#entries button:has-text("Guion")');
  await p.click('#entry [type=submit]');
  await aviso(p, 'Tarea creada');
  await abrirTarea(p, 'Preparar la jornada');
  const origen = p.url();
  await p.click('#task [data-options]');
  await p.click('#commands [data-reuse]');
  await p.fill('[name=title]', 'Preparar el torneo');
  if (tipo !== 'Tarea') await p.selectOption('[name=type]', tipo);
  await p.selectOption('[name=area]', 'depo');
  if (asignar) {
    await p.click('#assignOpen');
    await p.check('.pickList input[value="' + miembro + '"]');
    await p.click('#assignPanel .primary');
    await p.uncheck('[name=notify]');
    if (corte) m.drive.fallos.push({
      cuando: r => r.method === 'PATCH' && r.body?.includes('inheritedPermissionsDisabled'),
      status: corte, reason: corte === 401 ? 'authError' : 'insufficientFilePermissions', veces: 1
    });
  }
  await p.click('#entry [type=submit]');
  await p.waitForSelector('#editor', { state: 'hidden' });
  assert.equal(m.drive.correos.length, 0);
  return { p, origen, d: m.drive };
}

for (const asignar of [false, true]) {
  test('al reutilizar desde la ficha se abre la tarea nueva y se avisa del material que sigue en origen (' + (asignar ? 'asignada' : 'sin asignar') + ')', { skip: !hayFuente }, async t => {
    const { p, origen, d } = await reutilizar(t, { asignar });
    if (asignar) await aviso(p, 'Tarea asignada');
    assert.match(await p.innerText('#task'), /Preparar el torneo/);
    assert.notEqual(p.url(), origen);
    assert.match(await p.textContent('#toast'), /No se ha podido copiar «Guion»/);
    assert.equal(await p.isVisible('#toast.error'), true);
    assert.equal([...d.archivos.values()].filter(f => f.name === 'Guion').length, 1);
    assert.equal(d.correos.length, 0);
    sinErrores(p);
  });
}

test('reutilizar una tarea como aviso lleva al tablón de destino', { skip: !hayFuente }, async t => {
  const { p } = await reutilizar(t, { tipo: 'Aviso' });
  assert.equal(await p.getAttribute('body', 'data-view'), 'Tablón');
  await p.waitForSelector('.notice:has-text("Preparar el torneo")');
  await aviso(p, 'No se ha podido copiar «Guion»');
  sinErrores(p);
});

test('la copia completa sin asignar conserva su material y su enlace propio después de recargar', { skip: !hayFuente }, async t => {
  const { p, origen, d } = await reutilizar(t, { copiable: true });
  assert.notEqual(p.url(), origen);
  assert.equal([...d.archivos.values()].filter(f => f.name === 'Guion').length, 2);
  assert.equal(await p.isVisible('#toast.error'), false);
  await p.reload();
  await p.waitForSelector('#task [data-material]:has-text("Guion")');
  assert.match(await p.innerText('#task'), /Preparar el torneo/);
  sinErrores(p);
});

test('si caduca la sesión en el reparto también se informa de la copia incompleta', { skip: !hayFuente }, async t => {
  const { p, d } = await reutilizar(t, { asignar: true, corte: 401 });
  const renovar = p.locator('dialog[open]:has(#leave) .primary');
  await renovar.waitFor();
  await p.waitForSelector('#task .notice-bar .spinner', { state: 'hidden' });
  await renovar.click();
  await aviso(p, 'Tarea asignada');
  assert.match(await p.textContent('#toast'), /No se ha podido copiar «Guion»/);
  assert.equal(d.correos.length, 0);
  sinErrores(p);
});

test('un reparto incompleto permite reintentar sin olvidar los adjuntos ni volver a copiarlos', { skip: !hayFuente }, async t => {
  const { p, d } = await reutilizar(t, { asignar: true, corte: 403 });
  await aviso(p, 'no ha permitido');
  assert.match(await p.textContent('#toast'), /No se ha podido copiar «Guion»/);
  await p.click('#toast button:has-text("Reintentar")');
  await aviso(p, 'Tarea asignada');
  assert.equal(d.correos.length, 0);
  assert.equal(d.registro.filter(r => r.method === 'POST' && r.ruta.endsWith('/copy')).length, 1);
  sinErrores(p);
});

test('un nombre muy largo no saca el aviso ni su acción de la pantalla en horizontal', { skip: !hayFuente }, async t => {
  const nombre = 'Guion ' + 'de las actividades previstas para la jornada '.repeat(5);
  const { p } = await reutilizar(t, { asignar: true, nombre, corte: 403 });
  await aviso(p, 'no ha permitido');
  assert.match(await p.textContent('#toast'), /adjunto sigue en el área original/);
  await p.setViewportSize({ width: 320, height: 256 });
  const caja = await p.locator('#toast').boundingBox();
  assert.ok(caja.y >= 0 && caja.y + caja.height <= 256);
  await p.click('#toast button:has-text("Reintentar")');
  await aviso(p, 'Tarea asignada');
  sinErrores(p);
});
