// Las dos personas que administran pueden estar resolviendo la misma solicitud.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { aceptarGestion, aviso, sinErrores } from './ayuda.mjs';

async function solicitud(t, doble = false) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, raiz = d.archivos.get(d.ids.raiz), area = d.archivos.get(d.ids.comu);
  const admin = raiz.permisos.find(r => r.role === 'owner').email;
  const coordina = area.permisos.find(r => r.role === 'writer').email;
  const email = [...d.cuentas.keys()].find(e => !d.rol(raiz, e) && !d.rol(area, e));
  const internos = d.crear(coordina, 'Archivos internos', area.id, { appProperties: { intranetData: 'v1' } });
  const pedir = () => d.archivos.get(d.crear(coordina, 'Alta pendiente.json', internos, {
    mimeType: 'application/json', contenido: Buffer.from('{}'), appProperties: {
      deleTipo: 'alta', deleCurso: d.ids.curso, persona: email
    }
  }));
  d.dar(area.id, email, 'reader');
  const inicial = pedir(), segunda = doble && pedir();
  const p = await m.entrar(admin);
  await p.waitForSelector('#membersLink .count');
  await p.click('#membersLink');
  await p.waitForSelector('[data-request]');
  return { p, d, inicial, email, raiz, area, pedir, segunda };
}

for (const cambio of ['rechazada', 'aceptada', 'sustituida', 'modificada', 'duplicada', 'con acceso previo']) {
  test('la confirmación no repite ni cambia una solicitud ' + cambio, { skip: !hayFuente }, async t => {
    const { p, d, email, raiz, area, inicial, pedir } = await solicitud(t);
    await p.click('[data-request][data-accept="1"]');
    await p.waitForSelector('#manageAccess[open]');
    if (cambio === 'modificada') d.tocar(inicial);
    else if (!['duplicada', 'con acceso previo'].includes(cambio)) { inicial.trashed = true; d.tocar(inicial); }
    if (cambio === 'rechazada') area.permisos = area.permisos.filter(r => r.email !== email);
    if (cambio === 'aceptada' || cambio === 'con acceso previo') d.dar(raiz.id, email, 'reader');
    const otra = cambio === 'modificada' ? inicial : ['sustituida', 'duplicada'].includes(cambio) && pedir();
    const rol = d.rol(raiz, email);
    await aceptarGestion(p);
    await p.waitForSelector('#people.working', { state: 'detached', timeout: 16000 });
    assert.equal(d.rol(raiz, email), rol);
    assert.equal(d.correos.length, 0);
    await aviso(p, otra ? 'ha cambiado' : 'ya está resuelta');
    if (otra) {
      assert.ok(!otra.trashed && otra.appProperties.deleTipo === 'alta');
      await p.waitForSelector('[data-request]');
      assert.equal(await p.textContent('#membersLink .count'), '1');
    } else {
      await p.waitForSelector('[data-request], #membersLink .count', { state: 'detached' });
    }
    sinErrores(p);
  });
}

test('al rechazar una solicitud que ya se ha aceptado se conservan los accesos del área', { skip: !hayFuente }, async t => {
  const { p, d, inicial, email, raiz, area } = await solicitud(t);
  await p.click('[data-request][data-accept=""]');
  await p.click('#ask .primary');
  await p.waitForSelector('#manageAccess[open]');
  d.dar(raiz.id, email, 'reader');
  inicial.trashed = true;
  d.tocar(inicial);
  const antes = area.permisos.map(r => [r.email, r.role]);
  await aceptarGestion(p);
  await p.waitForSelector('#people.working', { state: 'detached', timeout: 16000 });
  assert.equal(d.rol(raiz, email), 'reader');
  assert.deepEqual(area.permisos.map(r => [r.email, r.role]), antes);
  assert.equal(d.correos.length, 0);
  await aviso(p, 'ya está resuelta');
  await p.waitForSelector('[data-request], #membersLink .count', { state: 'detached' });
  sinErrores(p);
});

for (const aceptar of [true, false]) {
  test('dos solicitudes vigentes de la misma cuenta se resuelven juntas al ' + (aceptar ? 'aceptar' : 'rechazar'), { skip: !hayFuente }, async t => {
    const { p, d, inicial, segunda, email, raiz, area } = await solicitud(t, true);
    assert.equal(await p.locator('[data-request][data-accept="1"]').count(), 1);
    assert.equal(await p.textContent('#membersLink .count'), '1');
    await p.click(aceptar ? '[data-request][data-accept="1"]' : '[data-request][data-accept=""]');
    if (!aceptar) await p.click('#ask .primary');
    await aceptarGestion(p);
    await aviso(p, aceptar ? 'Acceso concedido' : 'Solicitud rechazada');
    assert.equal(d.rol(raiz, email), aceptar ? 'reader' : undefined);
    assert.equal(d.rol(area, email), aceptar ? 'reader' : undefined);
    assert.equal(d.correos.length, aceptar ? 1 : 0);
    for (const f of [inicial, segunda]) assert.ok(f.trashed || !f.appProperties.deleTipo);
    await p.waitForSelector('[data-request], #membersLink .count', { state: 'detached' });
    sinErrores(p);
  });
}

test('aceptar una solicitud y salir de Personas no cancela el acceso', { skip: !hayFuente }, async t => {
  const { p, d, inicial, email, raiz } = await solicitud(t);
  await p.click('[data-request][data-accept="1"]');
  d.retraso = 200;
  await aceptarGestion(p);
  await p.click('#home');
  await aviso(p, 'Acceso concedido', 25000);
  d.retraso = 0;
  assert.equal(d.rol(raiz, email), 'reader');
  assert.equal(d.correos.length, 1);
  assert.ok(inicial.trashed || !inicial.appProperties.deleTipo);
  sinErrores(p);
});
