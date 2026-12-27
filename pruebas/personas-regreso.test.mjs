// Una solicitud o una invitación puede dejar de ser válida antes de recuperar las entregas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, aviso, aceptarGestion, nuevaTarea, personales, sinErrores } from './ayuda.mjs';

function quitar(d, carpeta, email) {
  carpeta.permisos = carpeta.permisos.filter(r => r.email !== email);
  d.tocar(carpeta);
}

async function regreso(t, via, cantidad = 1) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, raiz = d.archivos.get(d.ids.raiz), area = d.archivos.get(d.ids.comu);
  const admin = raiz.permisos.find(r => r.role === 'owner').email;
  const coordina = area.permisos.find(r => r.role === 'writer').email;
  const email = raiz.permisos.find(r => r.role === 'reader' && d.rol(area, r.email) === 'reader').email;
  raiz.app.add(admin);
  const actor = via === 'área' ? coordina : admin;
  area.app.add(actor);
  const antes = await m.entrar(actor);
  await abrirArea(antes, 'comu', 'Tareas');
  const entregas = [];
  for (let i = 0; i < cantidad; i++) {
    if (i) await antes.click('#classHead [data-tab=Tareas]');
    const titulo = 'Fotos ' + i;
    await nuevaTarea(antes, { titulo, gente: [email], avisar: false });
    // El aviso de la entrega anterior puede seguir visible al crear varias tareas.
    const hasta = Date.now() + 18000;
    while (personales(d, titulo).carpetas[0]?.appProperties.lista !== '1') {
      assert.ok(Date.now() < hasta, 'activar la carpeta de ' + titulo);
      await antes.waitForTimeout(80);
    }
    await aviso(antes, 'Tarea asignada');
    const carpeta = personales(d, titulo).carpetas[0];
    assert.ok(carpeta.limitada);
    assert.equal(d.rol(carpeta, email), 'writer');
    entregas.push(carpeta);
  }
  sinErrores(antes);
  await antes.close();
  for (const f of entregas) { quitar(d, f, email); f.app.add(actor); }
  quitar(d, raiz, email);
  if (via === 'solicitud') {
    d.dar(area.id, email, 'reader');
    const internos = d.crear(coordina, 'Archivos internos', area.id, { appProperties: { intranetData: 'v1' } });
    const id = d.crear(coordina, 'Alta pendiente.json', internos, {
      mimeType: 'application/json', contenido: Buffer.from('{}'), appProperties: {
        deleTipo: 'alta', deleCurso: d.ids.curso, area: 'comu', persona: email
      }
    });
    d.archivos.get(id).app.add(admin);
  }
  const p = await m.entrar(actor);
  if (via === 'área') await abrirArea(p, 'comu', 'Personas');
  else {
    if (via === 'solicitud') await p.waitForSelector('#membersLink .count');
    await p.click('#membersLink');
  }
  if (via !== 'solicitud') {
    await p.click('[data-people=invite]:not([data-leader="1"])');
    await p.fill('#invitePanel .chips input', email);
    await p.press('#invitePanel .chips input', 'Enter');
  }
  return { p, d, area, raiz, email, entregas };
}

for (const via of ['intranet', 'solicitud', 'área']) {
  for (const baja of [true, false]) {
    test((via === 'solicitud' ? 'Aprobar la solicitud' : via === 'área' ? 'Invitar al área' : 'Invitar a la intranet') + (baja
      ? ' no abre de nuevo las entregas tras una baja en otro dispositivo'
      : ' devuelve a la persona el acceso a su tarea'),
    { skip: !hayFuente }, async t => {
      const { p, d, area, raiz, email, entregas: [entrega] } = await regreso(t, via);
      const origen = via === 'área' ? area : raiz;
      const atender = d.atender.bind(d);
      let alta = false, leidas = false, concedidos = 0;
      d.atender = pet => {
        const url = new URL(pet.url), respuesta = atender(pet);
        if (pet.method === 'POST' && url.pathname.endsWith('/' + origen.id + '/permissions')) alta = true;
        if (alta && !leidas && pet.method === 'GET' && url.searchParams.get('q')?.includes('deleCurso')) {
          leidas = true;
          if (baja) {
            quitar(d, raiz, email);
            quitar(d, area, email);
          }
        }
        if (pet.method === 'POST' && url.pathname.endsWith('/' + entrega.id + '/permissions')) concedidos++;
        return respuesta;
      };
      await p.click(via === 'solicitud' ? '[data-request][data-accept="1"]' : '#invitePanel [type=submit]');
      await p.waitForFunction(() => /ya está dentro|Acceso concedido|ha cambiado|administración acepte/.test(document.querySelector('#toast').textContent));
      assert.ok(alta && leidas);
      assert.equal(d.rol(origen, email), baja ? undefined : 'reader');
      assert.equal(d.rol(entrega, email), baja ? undefined : 'writer');
      assert.equal(concedidos, baja ? 0 : 1);
      if (baja) assert.match(await p.locator('#toast').textContent(), /ha cambiado/);
      sinErrores(p);
    });
  }
}

test('si la baja llega en plena recuperación no se abren las carpetas restantes',
  { skip: !hayFuente }, async t => {
    const { p, d, raiz, email, entregas } = await regreso(t, 'intranet', 5);
    const atender = d.atender.bind(d);
    let intentos = 0;
    d.atender = pet => {
      const url = new URL(pet.url), respuesta = atender(pet);
      if (pet.method === 'POST' && entregas.some(f => url.pathname.endsWith('/' + f.id + '/permissions'))) {
        if (++intentos === 1) quitar(d, raiz, email);
        quitar(d, entregas.find(f => url.pathname.endsWith('/' + f.id + '/permissions')), email);
      }
      return respuesta;
    };
    await p.click('#invitePanel [type=submit]');
    await p.waitForFunction(() => /ya está dentro|ha cambiado/.test(document.querySelector('#toast').textContent));
    assert.ok(intentos >= 1 && intentos <= 3, 'solo las que estaban en curso');
    assert.match(await p.locator('#toast').textContent(), /ha cambiado/);
    assert.ok(entregas.every(f => !d.rol(f, email)));
    sinErrores(p);
  });

for (const baja of [false, true]) {
  test('autorizar Google al recuperar las entregas de un alta ' + (baja
    ? 'no devuelve el acceso si la administración cambió de decisión'
    : 'recupera la carpeta pendiente sin duplicar la invitación'),
  { skip: !hayFuente }, async t => {
    const { p, d, area, raiz, email, entregas: [carpeta] } = await regreso(t, 'solicitud');
    carpeta.app.clear();
    await p.click('[data-request][data-accept="1"]');
    await p.waitForSelector('#manageAccess[open]', { timeout: 18000 });
    assert.equal(d.rol(raiz, email), 'reader');
    assert.equal(d.rol(carpeta, email), undefined);
    assert.equal(d.correos.length, 1);
    if (baja) {
      quitar(d, raiz, email);
      quitar(d, area, email);
    }
    await aceptarGestion(p);
    await p.waitForFunction(() => /resuelta|Acceso concedido|ha cambiado/.test(document.querySelector('#toast').textContent));
    assert.equal(d.rol(raiz, email), baja ? undefined : 'reader');
    assert.equal(d.rol(carpeta, email), baja ? undefined : 'writer');
    assert.equal(d.correos.length, 1);
    assert.match(await p.locator('#toast').textContent(), baja ? /ha cambiado/ : /Acceso concedido/);
    sinErrores(p);
  });
}

test('aceptar el alta avisa si Drive impide recuperar una carpeta personal',
  { skip: !hayFuente }, async t => {
    const { p, d, raiz, email, entregas: [carpeta] } = await regreso(t, 'solicitud');
    d.fallos.push({ cuando: r => r.method === 'POST' && r.ruta === '/files/' + carpeta.id + '/permissions',
      status: 403, reason: 'insufficientFilePermissions', veces: 1 });
    await p.click('[data-request][data-accept="1"]');
    await aviso(p, 'Acceso concedido');
    assert.equal(d.rol(raiz, email), 'reader');
    assert.equal(d.rol(carpeta, email), undefined);
    assert.equal(d.correos.length, 1);
    assert.match(await p.locator('#toast').textContent(), /1 carpeta/);
    assert.equal(await p.isVisible('#manageAccess'), false);
    sinErrores(p);
  });

for (const via of ['intranet', 'solicitud', 'área']) {
  test('al volver de Google se completa solo la carpeta pendiente, por ' + via,
    { skip: !hayFuente }, async t => {
      const { p, d, email, entregas } = await regreso(t, via, 3);
      const desde = d.registro.length;
      entregas[2].app.clear();
      await p.click(via === 'solicitud' ? '[data-request][data-accept="1"]' : '#invitePanel [type=submit]');
      await p.waitForSelector('#manageAccess[open]', { timeout: 18000 });
      const limite = Date.now() + 8000;
      while (!entregas.slice(0, 2).every(f => d.rol(f, email) === 'writer')) {
        assert.ok(Date.now() < limite, 'las otras dos carpetas ya se han compartido');
        await p.waitForTimeout(50);
      }
      assert.equal(d.rol(entregas[2], email), undefined);
      // Se retira una de las concesiones ya confirmadas desde otra sesión.
      quitar(d, entregas[0], email);
      await aceptarGestion(p);
      await p.waitForFunction(() => /ya está dentro|Acceso concedido|ha cambiado|administración acepte/.test(document.querySelector('#toast').textContent));
      assert.deepEqual(entregas.map(f => d.rol(f, email)), [undefined, 'writer', 'writer']);
      const peticiones = d.registro.slice(desde).filter(r => r.method === 'POST');
      assert.deepEqual(entregas.map(f => peticiones.filter(r => r.ruta === '/files/' + f.id + '/permissions').length), [1, 1, 2]);
      assert.equal(d.correos.length, 1);
      sinErrores(p);
    });
}

for (const nivel of ['entrega', 'tarea']) {
  test('un alta no vuelve a compartir la carpeta de ' + nivel + ' que ha salido de la intranet',
    { skip: !hayFuente }, async t => {
      const { p, d, raiz, email, entregas: [entrega] } = await regreso(t, 'intranet');
      const admin = raiz.permisos.find(r => r.role === 'owner').email;
      const atender = d.atender.bind(d);
      let alta = false, movida = false, permisos = 0;
      d.atender = pet => {
        const url = new URL(pet.url), respuesta = atender(pet);
        if (pet.method === 'POST' && url.pathname.endsWith('/' + raiz.id + '/permissions')) alta = true;
        if (alta && !movida && pet.method === 'GET' && url.searchParams.get('q')?.includes('deleCurso')) {
          movida = true;
          const dir = nivel === 'tarea' ? d.archivos.get(entrega.parents[0]) : entrega;
          dir.parents = [d.crear(admin, 'Archivo aparte', null)];
          d.tocar(dir);
        }
        if (pet.method === 'POST' && url.pathname.endsWith('/' + entrega.id + '/permissions')) permisos++;
        return respuesta;
      };
      await p.click('#invitePanel [type=submit]');
      await p.waitForFunction(() => /ya está dentro|ha cambiado|ha movido/.test(document.querySelector('#toast').textContent));
      assert.ok(alta && movida);
      assert.equal(d.rol(raiz, email), 'reader');
      assert.equal(permisos, 0);
      assert.equal(d.rol(entrega, email), undefined);
      sinErrores(p);
    });
}
