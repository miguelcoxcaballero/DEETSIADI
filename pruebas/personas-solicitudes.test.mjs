// Las dos personas que administran pueden estar resolviendo la misma solicitud.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, aceptarGestion, aviso, sinErrores } from './ayuda.mjs';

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
  return { m, p, d, inicial, email, raiz, area, pedir, segunda, internos, admin, coordina };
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


for (const cambio of ['curso fuera', 'área fuera', 'archivos internos fuera', 'otra área', 'área en papelera', 'sin invitación']) {
  test('la solicitud no concede acceso si cambia la invitación al confirmar (' + cambio + ')',
    { skip: !hayFuente }, async t => {
      const { p, d, inicial, email, raiz, area, internos, admin } = await solicitud(t);
      await p.click('[data-request][data-accept="1"]');
      await p.waitForSelector('#manageAccess[open]');
      const dir = d.archivos.get(internos), curso = d.archivos.get(d.ids.curso);
      const fuera = d.crear(admin, 'Otro destino', null);
      const f = cambio === 'curso fuera' ? curso : cambio.includes('área') && cambio !== 'otra área' ? area : dir;
      if (cambio === 'sin invitación') area.permisos = area.permisos.filter(r => r.email !== email);
      else if (cambio === 'área en papelera') area.trashed = true;
      else f.parents = [cambio === 'otra área' ? d.ids.depo : fuera];
      d.tocar(cambio === 'sin invitación' ? area : f);
      await aceptarGestion(p);
      await p.waitForSelector('#people.working', { state: 'detached', timeout: 16000 });
      assert.equal(d.rol(raiz, email), undefined);
      assert.equal(d.correos.length, 0);
      assert.equal(inicial.version, 1);
      assert.ok(!inicial.trashed);
      sinErrores(p);
    });
}

test('quitar a alguien del área retira su solicitud pendiente sin borrar la de otra coordinación',
  { skip: !hayFuente }, async t => {
    const { m, p, d, inicial, email, raiz, area, coordina } = await solicitud(t);
    const otra = d.archivos.get(d.ids.depo);
    const responsable = otra.permisos.find(r => r.role === 'owner').email;
    d.dar(otra.id, email, 'reader');
    const internos = d.crear(responsable, 'Archivos internos', otra.id, { appProperties: { intranetData: 'v1' } });
    const mantener = d.archivos.get(d.crear(responsable, 'Alta pendiente.json', internos, {
      mimeType: 'application/json', contenido: Buffer.from('{}'), appProperties: { ...inicial.appProperties }
    }));
    const c = await m.entrar(coordina);
    await abrirArea(c, 'comu', 'Personas');
    await c.click('[data-person="' + email + '"]');
    await c.click('#popMenu .danger');
    await c.click('#ask .primary');
    await aceptarGestion(c);
    await aviso(c, 'ya no está en el área');
    assert.equal(d.rol(area, email), undefined);
    assert.equal(d.rol(otra, email), 'reader');
    assert.equal(d.rol(raiz, email), undefined);
    assert.equal(d.correos.length, 0);
    assert.equal(mantener.version, 1);
    assert.ok(!mantener.trashed);
    assert.ok(inicial.trashed || !inicial.appProperties.deleTipo);
    sinErrores(p, c);
  });

test('dos áreas pueden respaldar una misma alta y la administración solo ve una fila',
  { skip: !hayFuente }, async t => {
    const { m, p, d, inicial, email, raiz, coordina } = await solicitud(t);
    const otra = d.archivos.get(d.ids.depo);
    d.dar(otra.id, coordina, 'writer');
    const c = await m.entrar(coordina);
    await abrirArea(c, 'depo', 'Personas');
    await c.click('[data-people=invite]:not([data-leader="1"])');
    await c.fill('#invitePanel .chips input', email);
    await c.press('#invitePanel .chips input', 'Enter');
    await c.click('#invitePanel [type=submit]');
    await aceptarGestion(c);
    await aviso(c, 'cuando la administración acepte');
    const altas = [...d.archivos.values()].filter(f => f.appProperties.deleTipo === 'alta' && !f.trashed);
    assert.equal(altas.length, 2);
    const segunda = altas.find(f => f.id !== inicial.id);
    assert.deepEqual(d.archivos.get(segunda.parents[0]).parents, [otra.id]);
    assert.equal(d.rol(otra, email), 'reader');
    assert.equal(d.rol(raiz, email), undefined);
    assert.equal(d.correos.length, 1);
    await p.reload();
    await p.waitForSelector('#membersLink .count');
    await p.waitForSelector('[data-request]');
    assert.equal(await p.locator('[data-request][data-accept="1"]').count(), 1);
    await p.click('[data-request][data-accept="1"]');
    await aceptarGestion(p);
    await aviso(p, 'Acceso concedido');
    assert.equal(d.rol(raiz, email), 'reader');
    assert.equal(d.correos.length, 2);
    for (const f of altas) assert.ok(f.trashed || !f.appProperties.deleTipo);
    sinErrores(p, c);
  });

test('rechazar una invitación retirada fuera de la intranet no quita el acceso directo a otra área',
  { skip: !hayFuente }, async t => {
    const { p, d, area, raiz, inicial, email } = await solicitud(t);
    const otra = d.archivos.get(d.ids.depo);
    d.dar(otra.id, email, 'reader');
    area.permisos = area.permisos.filter(r => r.email !== email);
    d.tocar(area);
    await p.click('[data-request][data-accept=""]');
    await p.click('#ask .primary');
    await aceptarGestion(p);
    await p.waitForSelector('#people.working', { state: 'detached', timeout: 16000 });
    assert.equal(d.rol(otra, email), 'reader');
    assert.equal(d.rol(raiz, email), undefined);
    assert.equal(d.correos.length, 0);
    assert.ok(inicial.trashed || !inicial.appProperties.deleTipo);
    await aviso(p, 'Solicitud retirada');
    sinErrores(p);
  });

for (const aceptar of [true, false]) {
  test('una aprobación mientras se comprueba el área prevalece al ' + (aceptar ? 'aceptar' : 'rechazar'),
    { skip: !hayFuente }, async t => {
      const { p, d, area, raiz, inicial, email } = await solicitud(t);
      await p.click(aceptar ? '[data-request][data-accept="1"]' : '[data-request][data-accept=""]');
      if (!aceptar) await p.click('#ask .primary');
      await p.waitForSelector('#manageAccess[open]');
      const atender = d.atender.bind(d);
      let resuelta = false;
      d.atender = pet => {
        const resultado = atender(pet);
        if (!resuelta && pet.method === 'GET' && new URL(pet.url).pathname.endsWith('/' + area.id + '/permissions')) {
          d.dar(raiz.id, email, 'reader');
          inicial.trashed = true;
          d.tocar(inicial);
          resuelta = true;
        }
        return resultado;
      };
      await aceptarGestion(p);
      await p.waitForSelector('#people.working', { state: 'detached', timeout: 16000 });
      assert.ok(resuelta);
      assert.equal(d.rol(raiz, email), 'reader');
      assert.ok(area.permisos.some(r => r.email === email && r.role === 'reader'));
      assert.equal(d.correos.length, 0);
      await aviso(p, 'ya está resuelta');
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

for (const cambio of ['archivos internos fuera', 'área fuera']) {
  test('una solicitud que ha salido de la intranet se puede rechazar sin tocar otros accesos (' + cambio + ')', { skip: !hayFuente }, async t => {
    const { p, d, inicial, email, raiz, area, internos, admin } = await solicitud(t);
    const otra = d.archivos.get(d.ids.depo);
    d.dar(otra.id, email, 'reader');
    const f = cambio === 'área fuera' ? area : d.archivos.get(internos);
    f.parents = [d.crear(admin, 'Otro destino', null)];
    d.tocar(f);
    await p.click('[data-request][data-accept=""]');
    await p.click('#ask .primary');
    await aceptarGestion(p);
    await aviso(p, 'Solicitud retirada');
    assert.ok(inicial.trashed || !inicial.appProperties.deleTipo);
    assert.equal(d.rol(otra, email), 'reader');
    assert.equal(d.rol(raiz, email), undefined);
    assert.equal(d.correos.length, 0);
    await p.waitForSelector('[data-request], #membersLink .count', { state: 'detached' });
    sinErrores(p);
  });
}
