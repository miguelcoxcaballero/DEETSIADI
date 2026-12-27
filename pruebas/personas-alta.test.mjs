// Una invitación del área necesita el alta de la intranet aunque Drive haya aceptado el primer permiso.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, aceptarGestion, aviso, nuevaTarea, personales, sinErrores } from './ayuda.mjs';

async function invitar(t, lider, pideAlCrear) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, raiz = d.archivos.get(d.ids.raiz), area = d.archivos.get(d.ids.comu);
  const admin = raiz.permisos.find(r => r.role === 'owner').email;
  const coordina = area.permisos.find(r => r.role === 'writer').email;
  const email = [...d.cuentas.keys()].find(e => !d.rol(raiz, e));
  const titular = raiz.permisos.find(r => r.role === 'reader' && d.rol(area, r.email) === 'reader').email;
  area.app.add(coordina);
  const p = await m.entrar(coordina);
  await abrirArea(p, 'comu', pideAlCrear ? 'Personas' : 'Tareas');
  if (pideAlCrear) {
    d.fallos.push({ cuando: r => r.method === 'POST' && r.ruta === '/files' && r.body?.toString().includes('"deleTipo":"alta"'),
      status: 403, reason: 'appNotAuthorizedToFile', veces: 1 });
  } else {
    await nuevaTarea(p, { titulo: 'Carteles', gente: [titular], avisar: false });
    await aviso(p, 'Tarea asignada');
    personales(d, 'Carteles').carpetas[0].app.delete(coordina);
    await p.click('#classHead [data-tab=Personas]');
  }
  await p.click('[data-people=invite]' + (lider ? '[data-leader="1"]' : ':not([data-leader="1"])'));
  await p.fill('#invitePanel .chips input', email);
  await p.press('#invitePanel .chips input', 'Enter');
  await p.click('#invitePanel [type=submit]');
  await p.waitForSelector('#manageAccess[open]', { timeout: 18000 });
  const peticiones = () => [...d.archivos.values()].filter(f => f.appProperties?.deleTipo === 'alta' && !f.trashed);
  assert.equal(d.rol(area, email), lider ? 'writer' : 'reader');
  assert.equal(d.rol(raiz, email), undefined);
  assert.equal(peticiones().length, pideAlCrear ? 0 : 1);
  return { m, d, p, area, raiz, email, admin, peticiones };
}

for (const lider of [true, false]) {
  test('el alta de ' + (lider ? 'coordinación' : 'un miembro') + ' llega a administración si Google pide acceso al guardar la solicitud',
    { skip: !hayFuente }, async t => {
      const { m, d, p, raiz, area, email, admin, peticiones } = await invitar(t, lider, true);
      await aceptarGestion(p);
      await p.waitForFunction(() => /ya está dentro|administración acepte|ha cambiado/.test(document.querySelector('#toast').textContent));
      assert.equal(peticiones().length, 1);
      const dir = d.archivos.get(peticiones()[0].parents[0]);
      assert.deepEqual(dir.parents, [area.id]);
      assert.equal(d.correos.length, 1);
      assert.equal(d.rol(raiz, email), undefined);
      await aviso(p, 'cuando la administración acepte');
      const j = await m.entrar(admin);
      await j.waitForSelector('#membersLink .count');
      await j.click('#membersLink');
      await j.waitForSelector('[data-request]');
      assert.equal(await j.locator('[data-request][data-accept="1"]').count(), 1);
      sinErrores(p, j);
    });
}

for (const aceptada of [false, true]) {
  test('al autorizar el reparto se informa de la solicitud ' + (aceptada ? 'que ya se aceptó' : 'que sigue pendiente'),
    { skip: !hayFuente }, async t => {
      const { d, p, raiz, email, peticiones } = await invitar(t, true, false);
      if (aceptada) {
        d.dar(raiz.id, email, 'reader');
        d.tocar(raiz);
        const f = peticiones()[0];
        f.trashed = true;
        d.tocar(f);
      }
      await aceptarGestion(p);
      await p.waitForFunction(() => /ya está dentro|administración acepte|ha cambiado/.test(document.querySelector('#toast').textContent));
      assert.equal(peticiones().length, aceptada ? 0 : 1);
      assert.equal(d.correos.length, 1);
      assert.equal(d.rol(raiz, email), aceptada ? 'reader' : undefined);
      assert.match(await p.locator('#toast').textContent(), aceptada ? /ya está dentro/ : /administración acepte/);
      sinErrores(p);
    });
}

for (const alCrear of [true, false]) {
  test('retirar la invitación mientras se autoriza ' + (alCrear ? 'el alta' : 'el reparto') + ' no la reactiva',
    { skip: !hayFuente }, async t => {
      const { d, p, area, raiz, email, peticiones } = await invitar(t, true, alCrear);
      area.permisos = area.permisos.filter(r => r.email !== email);
      d.tocar(area);
      for (const f of peticiones()) { f.trashed = true; d.tocar(f); }
      await aceptarGestion(p);
      await aviso(p, 'ha cambiado', 20000);
      assert.equal(peticiones().length, 0);
      assert.equal(d.correos.length, 1);
      assert.equal(d.rol(area, email), undefined);
      assert.equal(d.rol(raiz, email), undefined);
      if (!alCrear) assert.equal(d.rol(personales(d, 'Carteles').carpetas[0], email), undefined);
      sinErrores(p);
    });
}

for (const mover of [false, true]) {
  test('una solicitud que cambia de ' + (mover ? 'carpeta' : 'destinatario') + ' durante la espera queda para revisión',
    { skip: !hayFuente }, async t => {
      const { d, p, raiz, email, admin, peticiones } = await invitar(t, true, false);
      const f = peticiones()[0];
      if (mover) {
        const dir = d.archivos.get(f.parents[0]);
        dir.parents = [raiz.id];
        d.tocar(dir);
      } else {
        f.appProperties.persona = admin;
        d.tocar(f);
      }
      await aceptarGestion(p);
      await p.waitForFunction(() => /ya está dentro|administración acepte|ha cambiado/.test(document.querySelector('#toast').textContent));
      assert.equal(d.rol(personales(d, 'Carteles').carpetas[0], email), undefined);
      assert.match(await p.locator('#toast').textContent(), /ha cambiado/);
      assert.deepEqual(peticiones().map(x => x.id), [f.id]);
      assert.equal(f.appProperties.persona, mover ? email : admin);
      sinErrores(p);
    });
}
