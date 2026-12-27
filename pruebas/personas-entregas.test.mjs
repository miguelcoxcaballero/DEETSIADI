// Entre un cambio de rol y el reparto de carpetas otra persona puede haber retirado el permiso.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, aceptarGestion, aviso, nuevaTarea, personales, sinErrores } from './ayuda.mjs';

// En los casos de ida y vuelta por Google se crea la tarea desde la interfaz.
// Para los demás cambios de permisos partimos de una entrega ya preparada en el Drive simulado.
function entregaAnterior(d, admin, titular) {
  const base = { deleCurso: d.ids.curso, post: d.ids.tareaVieja };
  const padre = d.crear(admin, 'Informe', d.ids.comuTareas, {
    app: new Set([admin]), appProperties: { ...base, deleTipo: 'tarea', avisar: '0' }
  });
  const id = d.crear(admin, d.cuentas.get(titular).nombre, padre, {
    limitada: true, app: new Set([admin]), appProperties: { ...base, deleTipo: 'persona', persona: titular, lista: '1' }
  });
  d.dar(id, titular, 'writer');
  for (const { email } of d.archivos.get(d.ids.raiz).permisos) {
    if (d.rol(d.archivos.get(d.ids.comu), email) === 'writer') d.dar(id, email, 'writer');
  }
  return d.archivos.get(id);
}

async function promocion(t, general, invitar = false, nueva = false) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, raiz = d.archivos.get(d.ids.raiz), area = d.archivos.get(d.ids.comu);
  const admin = raiz.permisos.find(r => r.role === 'owner').email;
  const [email, titular] = raiz.permisos.filter(r => r.role === 'reader' && d.rol(area, r.email) === 'reader').map(r => r.email);
  const carpeta = general ? raiz : area;
  carpeta.app.add(admin);
  let entrega = nueva ? null : entregaAnterior(d, admin, titular);
  const p = await m.entrar(admin);
  if (nueva) {
    await abrirArea(p, 'comu', 'Tareas');
    await nuevaTarea(p, { titulo: 'Informe', gente: [titular], avisar: false });
    await aviso(p, 'Tarea asignada');
    entrega = personales(d, 'Informe').carpetas[0];
  } else if (!general) await abrirArea(p, 'comu');
  assert.ok(entrega.limitada);
  assert.equal(d.rol(entrega, email), undefined);
  entrega.app.add(admin);
  if (general) await p.click('#membersLink');
  else await p.click('#classHead [data-tab=Personas]');
  if (invitar) {
    await p.click('[data-people=invite][data-leader="1"]');
    await p.fill('#invitePanel .chips input', email);
    await p.press('#invitePanel .chips input', 'Enter');
  } else {
    await p.click('[data-person="' + email + '"]');
    await p.click('#popMenu button:has-text("' + (general ? 'Hacer administrador' : 'Hacer coordinador') + '")');
  }
  return { p, d, carpeta, entrega, email, titular, admin };
}

for (const general of [false, true]) {
  for (const baja of [true, false]) {
    test((general ? 'Administración' : 'Coordinación') + (baja
      ? ' pierde el rol al listar las entregas y no recibe acceso a ellas'
      : ' conserva su rol al listar las entregas y puede revisarlas'),
    { skip: !hayFuente }, async t => {
      const { p, d, carpeta, entrega, email, titular } = await promocion(t, general);
      const atender = d.atender.bind(d);
      let activado = false, leidas = false, compartidas = 0;
      d.atender = pet => {
        const url = new URL(pet.url);
        const respuesta = atender(pet);
        if (pet.method === 'POST' && url.pathname.endsWith('/' + carpeta.id + '/permissions')) activado = true;
        if (activado && !leidas && pet.method === 'GET' && url.searchParams.get('q')?.includes('retirada')) {
          leidas = true;
          if (baja) {
            d.dar(carpeta.id, email, 'reader');
            d.tocar(carpeta);
          }
        }
        if (pet.method === 'POST' && url.pathname.endsWith('/' + entrega.id + '/permissions')) compartidas++;
        return respuesta;
      };
      await p.click('#ask .primary');
      await aviso(p, baja ? 'ha cambiado' : general ? 'ya administra' : 'ya coordina', 20000);
      assert.ok(activado && leidas);
      assert.equal(d.rol(carpeta, email), baja ? 'reader' : 'writer');
      assert.equal(compartidas, baja ? 0 : 1);
      assert.equal(d.rol(entrega, email), baja ? undefined : 'writer');
      assert.equal(d.rol(entrega, titular), 'writer');
      assert.equal(d.correos.length, 0);
      sinErrores(p);
    });
  }
}

function masEntregas(d, entrega, titular, admin, total) {
  const tarea = d.archivos.get(entrega.parents[0]), entregas = [entrega];
  for (let i = 1; i < total; i++) {
    const padre = d.crear(admin, 'Informe ' + i, tarea.parents[0], { appProperties: { ...tarea.appProperties } });
    const id = d.crear(admin, entrega.name, padre, { limitada: true, app: new Set([admin]), appProperties: { ...entrega.appProperties } });
    d.dar(id, titular, 'writer');
    entregas.push(d.archivos.get(id));
  }
  return entregas;
}

test('al perder la coordinación durante un reparto no se vuelven a abrir las entregas pendientes',
  { skip: !hayFuente }, async t => {
    const { p, d, carpeta, entrega, email, titular, admin } = await promocion(t, false);
    const entregas = masEntregas(d, entrega, titular, admin, 7);
    const atender = d.atender.bind(d);
    let compartidas = 0, retirada = false;
    d.atender = pet => {
      const ruta = new URL(pet.url).pathname, respuesta = atender(pet);
      if (pet.method === 'POST' && entregas.some(f => ruta.endsWith('/' + f.id + '/permissions'))) {
        if (++compartidas === 3) {
          // Termina una retirada de coordinación en otro dispositivo.
          d.dar(carpeta.id, email, 'reader');
          d.tocar(carpeta);
          for (const f of entregas) {
            f.permisos = f.permisos.filter(r => r.email !== email);
            d.tocar(f);
          }
          retirada = true;
        }
      }
      return respuesta;
    };
    await p.click('#ask .primary');
    await aviso(p, 'ha cambiado', 20000);
    assert.ok(retirada);
    assert.equal(d.rol(carpeta, email), 'reader');
    for (const f of entregas) {
      assert.equal(d.rol(f, email), undefined);
      assert.equal(d.rol(f, titular), 'writer');
    }
    sinErrores(p);
  });

for (const general of [false, true]) {
  for (const baja of [true, false]) {
    test((general ? 'Invitar a administrar' : 'Invitar a coordinar') + (baja
      ? ' respeta el rol que se retiró al autorizar las entregas'
      : ' reanuda las entregas sin repetir la invitación'),
    { skip: !hayFuente }, async t => {
      const { p, d, carpeta, entrega, email, titular, admin } = await promocion(t, general, true);
      entrega.app.delete(admin);
      const atender = d.atender.bind(d);
      let permisos = 0;
      d.atender = pet => {
        if (pet.method === 'POST' && new URL(pet.url).pathname.endsWith('/' + carpeta.id + '/permissions')) permisos++;
        return atender(pet);
      };
      await p.click('#invitePanel [type=submit]');
      await p.waitForSelector('#manageAccess[open]', { timeout: 15000 });
      assert.equal(d.rol(carpeta, email), 'writer');
      assert.equal(d.rol(entrega, email), undefined);
      const avisos = d.correos.length;
      if (baja) {
        d.dar(carpeta.id, email, 'reader');
        d.tocar(carpeta);
      }
      await aceptarGestion(p);
      await aviso(p, baja ? 'ha cambiado' : 'ya está dentro', 20000);
      assert.equal(d.rol(carpeta, email), baja ? 'reader' : 'writer');
      assert.equal(d.rol(entrega, email), baja ? undefined : 'writer');
      assert.equal(d.rol(entrega, titular), 'writer');
      assert.equal(permisos, 1);
      assert.equal(d.correos.length, avisos);
      sinErrores(p);
    });
  }
}

for (const baja of [true, false]) {
  test('al autorizar el área ' + (baja ? 'no se repone un acceso retirado de la intranet' : 'se respeta la primera alta de la intranet'),
    { skip: !hayFuente }, async t => {
      const m = await montar();
      t.after(() => m.cerrar());
      const d = m.drive, raiz = d.archivos.get(d.ids.raiz), area = d.archivos.get(d.ids.comu);
      const admin = raiz.permisos.find(r => r.role === 'owner').email;
      const email = [...d.cuentas.keys()].find(e => !d.rol(raiz, e));
      raiz.app.add(admin);
      area.app.delete(admin);
      const p = await m.entrar(admin);
      await abrirArea(p, 'comu', 'Personas');
      await p.click('[data-people=invite][data-leader="1"]');
      await p.fill('#invitePanel .chips input', email);
      await p.press('#invitePanel .chips input', 'Enter');
      const atender = d.atender.bind(d);
      let permisos = 0;
      d.atender = pet => {
        if (pet.method === 'POST' && new URL(pet.url).pathname.endsWith('/' + raiz.id + '/permissions')) permisos++;
        return atender(pet);
      };
      await p.click('#invitePanel [type=submit]');
      await p.waitForSelector('#manageAccess[open]', { timeout: 15000 });
      assert.equal(d.rol(raiz, email), 'reader');
      assert.equal(d.rol(area, email), 'reader');
      if (baja) {
        raiz.permisos = raiz.permisos.filter(r => r.email !== email);
        d.tocar(raiz);
      }
      await aceptarGestion(p);
      await aviso(p, baja ? 'ha cambiado' : 'ya está dentro', 20000);
      assert.equal(d.rol(raiz, email), baja ? undefined : 'reader');
      assert.equal(d.rol(area, email), baja ? undefined : 'writer');
      assert.equal(permisos, 1);
      assert.equal(d.correos.length, baja ? 0 : 1);
      sinErrores(p);
    });
}

test('al invitar a coordinar a dos personas solo se continúa con la que conserva el rol',
  { skip: !hayFuente }, async t => {
    const { p, d, carpeta, entrega, email, titular, admin } = await promocion(t, false, true);
    const otra = [...d.cuentas.keys()].find(e => e !== email && e !== titular && d.rol(carpeta, e) === 'reader');
    assert.ok(otra);
    entrega.app.delete(admin);
    await p.fill('#invitePanel .chips input', otra);
    await p.press('#invitePanel .chips input', 'Enter');
    await p.click('#invitePanel [type=submit]');
    await p.waitForSelector('#manageAccess[open]', { timeout: 15000 });
    assert.equal(d.rol(carpeta, email), 'writer');
    assert.equal(d.rol(carpeta, otra), 'writer');
    const avisos = d.correos.length;
    d.dar(carpeta.id, email, 'reader');
    d.tocar(carpeta);
    await aceptarGestion(p);
    await aviso(p, 'ha cambiado', 20000);
    assert.equal(d.rol(carpeta, email), 'reader');
    assert.equal(d.rol(entrega, email), undefined);
    assert.equal(d.rol(carpeta, otra), 'writer');
    assert.equal(d.rol(entrega, otra), 'writer');
    assert.equal(d.correos.length, avisos);
    sinErrores(p);
  });

test('un cambio de cuenta con el mismo correo durante la invitación no da acceso a las entregas',
  { skip: !hayFuente }, async t => {
    const { p, d, carpeta, entrega, email, admin } = await promocion(t, true, true);
    entrega.app.delete(admin);
    await p.click('#invitePanel [type=submit]');
    await p.waitForSelector('#manageAccess[open]', { timeout: 15000 });
    assert.equal(d.rol(carpeta, email), 'writer');
    const ver = d.permisoVista.bind(d);
    d.permisoVista = (e, rol) => {
      const dato = ver(e, rol);
      return e === email ? { ...dato, id: dato.id + 'otra' } : dato;
    };
    await aceptarGestion(p);
    await aviso(p, 'ha cambiado', 20000);
    assert.equal(d.rol(entrega, email), undefined);
    sinErrores(p);
  });

for (const general of [false, true]) {
  for (const invitar of [false, true]) {
    const modo = (invitar ? 'invitar a ' : 'promover para ') + (general ? 'administrar' : 'coordinar');
    test('al ' + modo + ' se reintenta solo la entrega pendiente al volver de Google',
      { skip: !hayFuente }, async t => {
        const { p, d, carpeta, entrega, email, titular, admin } = await promocion(t, general, invitar, true);
        const entregas = masEntregas(d, entrega, titular, admin, 3);
        entregas[2].app.delete(admin);
        const desde = d.registro.length;
        await p.click(invitar ? '#invitePanel [type=submit]' : '#ask .primary');
        await p.waitForSelector('#manageAccess[open]', { timeout: 18000 });
        const limite = Date.now() + 8000;
        while (!entregas.slice(0, 2).every(f => d.rol(f, email) === 'writer')) {
          assert.ok(Date.now() < limite, 'compartir las dos primeras entregas');
          await p.waitForTimeout(50);
        }
        assert.equal(d.rol(entregas[2], email), undefined);
        const correos = d.correos.length;
        // La otra coordinación acaba de cambiar la primera entrega a solo lectura.
        d.dar(entrega.id, email, 'reader');
        d.tocar(entrega);
        await aceptarGestion(p);
        await aviso(p, invitar ? 'ya está dentro' : general ? 'ya administra' : 'ya coordina', 20000);
        assert.equal(d.rol(carpeta, email), 'writer');
        assert.deepEqual(entregas.map(f => d.rol(f, email)), ['reader', 'writer', 'writer']);
        const envios = d.registro.slice(desde).filter(r => r.method === 'POST');
        assert.deepEqual(entregas.map(f => envios.filter(r => r.ruta === '/files/' + f.id + '/permissions').length), [1, 1, 2]);
        assert.equal(d.correos.length, correos);
        assert.ok(entregas.every(f => d.rol(f, titular) === 'writer'));
        sinErrores(p);
      });
  }
}

async function retirada(t, general) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, raiz = d.archivos.get(d.ids.raiz), area = d.archivos.get(d.ids.comu);
  const admin = raiz.permisos.find(r => r.role === 'owner').email;
  const [email, titular] = raiz.permisos.filter(r => r.role === 'reader' && d.rol(area, r.email) === 'reader').map(r => r.email);
  const origen = general ? raiz : area;
  origen.app.add(admin);
  d.dar(origen.id, email, 'writer');
  const entregas = masEntregas(d, entregaAnterior(d, admin, titular), titular, admin, 7);
  for (const f of entregas) d.dar(f.id, email, 'writer');
  const p = await m.entrar(admin);
  if (!general) await abrirArea(p, 'comu');
  if (general) await p.click('#membersLink');
  else await p.click('#classHead [data-tab=Personas]');
  await p.click('[data-person="' + email + '"][data-leader="1"]');
  await p.click('#popMenu button:has-text("Pasar a miembro")');
  return { p, d, origen, entregas, email, titular, admin };
}

for (const general of [false, true]) {
  test('si se devuelve la ' + (general ? 'administración' : 'coordinación') + ' no se sigue quitando el acceso de las entregas',
    { skip: !hayFuente }, async t => {
      const { p, d, origen, entregas, email, titular } = await retirada(t, general);
      const atender = d.atender.bind(d);
      let quitadas = 0;
      d.atender = pet => {
        const url = new URL(pet.url), respuesta = atender(pet);
        if (pet.method === 'DELETE' && entregas.some(f => url.pathname.includes('/' + f.id + '/permissions/'))) {
          if (++quitadas === 3) {
            assert.equal(d.rol(origen, email), 'reader');
            // Se completa una promoción en otra cuenta después de la primera tanda.
            d.dar(origen.id, email, 'writer');
            d.tocar(origen);
            for (const f of entregas) d.dar(f.id, email, 'writer');
          }
        }
        return respuesta;
      };
      await p.click('#ask .primary');
      await p.waitForFunction(() => /ya es miembro|ha cambiado/.test(document.querySelector('#toast').textContent), null, { timeout: 24000 });
      assert.equal(quitadas, 3);
      assert.equal(d.rol(origen, email), 'writer');
      assert.ok(entregas.every(f => d.rol(f, email) === 'writer' && d.rol(f, titular) === 'writer'));
      assert.match(await p.locator('#toast').textContent(), /ha cambiado/);
      assert.equal(d.correos.length, 0);
      sinErrores(p);
    });
}

for (const [nivel, general] of [['entrega', false], ['tarea', true], ['sección', false], ['área', true], ['curso', false]]) {
  test('un reparto no abre entregas trasladadas fuera de la intranet al mover la carpeta de ' + nivel,
    { skip: !hayFuente }, async t => {
      const { p, d, entrega, email, titular, admin } = await promocion(t, general);
      const entregas = masEntregas(d, entrega, titular, admin, 7);
      const atender = d.atender.bind(d);
      const compartidas = new Set();
      let movida;
      d.atender = pet => {
        const url = new URL(pet.url), respuesta = atender(pet);
        const destino = pet.method === 'POST' && entregas.find(f => url.pathname.endsWith('/' + f.id + '/permissions'));
        if (destino) {
          compartidas.add(destino.id);
          if (compartidas.size === 3 && !movida) {
            movida = entregas.find(f => !compartidas.has(f.id));
            let dir = movida;
            for (const tipo of ['entrega', 'tarea', 'sección', 'área', 'curso']) {
              if (nivel === tipo) break;
              dir = d.archivos.get(dir.parents[0]);
            }
            dir.parents = [d.crear(admin, 'Archivo aparte', null)];
            d.tocar(dir);
          }
        }
        return respuesta;
      };
      await p.click('#ask .primary');
      // El indicador se retira antes de refrescar la lista y mostrar el resultado.
      await p.waitForFunction(() => /ya administra|ya coordina|ha cambiado|ha movido/.test(document.querySelector('#toast').textContent),
        null, { timeout: 24000 });
      assert.ok(movida);
      assert.ok(!compartidas.has(movida.id), 'se tocó la carpeta después del traslado');
      assert.equal(d.rol(movida, email), undefined);
      assert.equal(d.rol(movida, titular), 'writer');
      assert.match(await p.locator('#toast').textContent(), /ha cambiado|ha movido/);
      sinErrores(p);
    });
}

for (const general of [false, true]) {
  for (const baja of [false, true]) {
    const objetivo = general ? 'administrar' : 'coordinar';
    test('dos invitaciones para ' + objetivo + ' buscan las entregas una sola vez ' + (baja ? 'y respetan una baja entre las dos' : 'y dan acceso a ambas personas'),
      { skip: !hayFuente }, async t => {
        const { p, d, carpeta, entrega, email, titular } = await promocion(t, general, true);
        // Quien ya coordina el área conserva su acceso aunque no administre la intranet.
        const otra = [...d.cuentas.keys()].find(e => e !== email && e !== titular && d.rol(carpeta, e) === 'reader' && !d.rol(entrega, e));
        assert.ok(otra);
        await p.fill('#invitePanel .chips input', otra);
        await p.press('#invitePanel .chips input', 'Enter');
        const atender = d.atender.bind(d);
        const desde = d.registro.length, compartidas = [];
        d.atender = pet => {
          const respuesta = atender(pet);
          if (pet.method === 'POST' && new URL(pet.url).pathname.endsWith('/' + entrega.id + '/permissions')) {
            const actual = JSON.parse(pet.body.toString()).emailAddress;
            compartidas.push(actual);
            if (baja && compartidas.length === 1) {
              d.dar(carpeta.id, actual === email ? otra : email, 'reader');
              d.tocar(carpeta);
            }
          }
          return respuesta;
        };
        await p.click('#invitePanel [type=submit]');
        await aviso(p, baja ? 'ha cambiado' : '2 personas añadidas', 24000);
        const lecturas = d.registro.slice(desde).filter(r => r.method === 'GET' && r.q?.includes('retirada'));
        assert.equal(lecturas.length, 1, 'una búsqueda para el conjunto');
        assert.equal(compartidas.length, baja ? 1 : 2);
        for (const e of [email, otra]) {
          assert.equal(d.rol(entrega, e), d.rol(carpeta, e) === 'writer' ? 'writer' : undefined);
        }
        assert.equal(d.rol(entrega, titular), 'writer');
        sinErrores(p);
      });
  }
}

for (const [nivel, general] of [['entrega', false], ['tarea', true], ['papelera', true], ['rol', false]]) {
  const caso = nivel === 'papelera' ? 'incluye entregas restaurables' :
    nivel === 'rol' ? 'respeta la coordinación devuelta al leer permisos' :
    'deja intacta la ' + nivel + ' trasladada y retira el resto';
  test('al pasar a miembro se comprueba cada tanda y ' + caso, { skip: !hayFuente }, async t => {
    const { p, d, origen, entregas, email, titular, admin } = await retirada(t, general);
    const fuera = d.crear(admin, 'Carpeta externa', null);
    const objetivo = entregas[0], tarea = d.archivos.get(objetivo.parents[0]);
    if (nivel === 'papelera') {
      objetivo.trashed = true;
      tarea.trashed = true;
    }
    const atender = d.atender.bind(d), retiradas = [];
    let leida = false;
    d.atender = pet => {
      const url = new URL(pet.url), respuesta = atender(pet);
      if (!leida && pet.method === 'GET' && url.pathname.endsWith('/' + objetivo.id + '/permissions')) {
        leida = true;
        assert.equal(d.rol(origen, email), 'reader');
        if (nivel === 'rol') {
          d.dar(origen.id, email, 'writer');
          d.tocar(origen);
        } else if (nivel !== 'papelera') {
          const movida = nivel === 'entrega' ? objetivo : tarea;
          movida.parents = [fuera];
          d.tocar(movida);
        }
      }
      if (pet.method === 'DELETE') {
        const f = entregas.find(x => url.pathname.includes('/' + x.id + '/permissions/'));
        if (f) retiradas.push(f.id);
      }
      return respuesta;
    };
    await p.click('#ask .primary');
    await p.waitForFunction(() => /ya es miembro|ha cambiado/.test(document.querySelector('#toast').textContent), null, { timeout: 24000 });
    assert.ok(leida);
    const esperadas = nivel === 'rol' ? [] : nivel === 'papelera' ? entregas : entregas.slice(1);
    assert.deepEqual(retiradas.sort(), esperadas.map(f => f.id).sort());
    for (const f of entregas) {
      assert.equal(d.rol(f, email), esperadas.includes(f) ? undefined : 'writer');
      assert.equal(d.rol(f, titular), 'writer');
    }
    const aviso = await p.locator('#toast').textContent();
    if (nivel === 'rol') assert.match(aviso, /ha cambiado/);
    else if (nivel === 'papelera') assert.doesNotMatch(aviso, /no se ha podido/);
    else assert.match(aviso, /1 carpeta/);
    sinErrores(p);
  });
}

for (const general of [false, true]) {
  for (const destino of ['otra tarea', 'otro curso', 'Publicaciones', 'sin cambios']) {
    test((general ? 'Administración' : 'Coordinación') + ' solo recibe la entrega de su tarea y curso: ' + destino,
      { skip: !hayFuente }, async t => {
        const { p, d, carpeta, entrega, email, titular, admin } = await promocion(t, general);
        const tarea = d.archivos.get(entrega.parents[0]);
        if (destino === 'otra tarea') {
          const otra = d.crear(admin, 'Otro enunciado.txt', d.ids.comuTareas, { mimeType: 'text/plain' });
          entrega.parents = [d.crear(admin, 'Otra tarea', d.ids.comuTareas, {
            appProperties: { ...tarea.appProperties, post: otra }
          })];
        }
        if (destino === 'otro curso') {
          const curso = d.crear(admin, '2000-2001', d.ids.raiz);
          const seccion = d.crear(admin, 'Tareas', d.crear(admin, 'Archivo', curso));
          const antigua = d.crear(admin, 'Entrega antigua', seccion, {
            appProperties: { ...tarea.appProperties, deleCurso: curso }
          });
          entrega.parents = [antigua];
        }
        if (destino === 'Publicaciones') tarea.parents = [d.ids.comuPublicaciones];
        const permitida = destino === 'sin cambios' || (!general && destino === 'otro curso');
        await p.click('#ask .primary');
        await p.waitForFunction(() => /ya coordina|ya administra|ha cambiado|ha movido/.test(
          document.querySelector('#toast:popover-open')?.textContent || ''), null, { timeout: 20000 });
        assert.equal(d.rol(carpeta, email), 'writer');
        assert.equal(d.rol(entrega, email), destino === 'sin cambios' ? 'writer' : undefined);
        assert.equal(d.rol(entrega, titular), 'writer');
        if (!permitida) assert.match(await p.innerText('#toast'), /ha cambiado|ha movido/);
        assert.equal(d.correos.length, 0);
        sinErrores(p);
      });
  }
}
