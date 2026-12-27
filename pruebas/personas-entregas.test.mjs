// Entre un cambio de rol y el reparto de carpetas otra persona puede haber retirado el permiso.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, aviso, nuevaTarea, personales, sinErrores } from './ayuda.mjs';

async function promocion(t, general) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, raiz = d.archivos.get(d.ids.raiz), area = d.archivos.get(d.ids.comu);
  const admin = raiz.permisos.find(r => r.role === 'owner').email;
  const [email, titular] = raiz.permisos.filter(r => r.role === 'reader' && d.rol(area, r.email) === 'reader').map(r => r.email);
  const carpeta = general ? raiz : area;
  carpeta.app.add(admin);
  const p = await m.entrar(admin);
  await abrirArea(p, 'comu', 'Tareas');
  await nuevaTarea(p, { titulo: 'Informe', gente: [titular], avisar: false });
  await aviso(p, 'Tarea asignada');
  const entrega = personales(d, 'Informe').carpetas[0];
  assert.ok(entrega.limitada);
  assert.equal(d.rol(entrega, email), undefined);
  entrega.app.add(admin);
  if (general) await p.click('#membersLink');
  else await p.click('#classHead [data-tab=Personas]');
  await p.click('[data-person="' + email + '"]');
  await p.click('#popMenu button:has-text("' + (general ? 'Hacer administrador' : 'Hacer coordinador') + '")');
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
      await p.waitForSelector('#people.working', { state: 'detached', timeout: 20000 });
      assert.ok(activado && leidas);
      assert.equal(d.rol(carpeta, email), baja ? 'reader' : 'writer');
      assert.equal(compartidas, baja ? 0 : 1);
      assert.equal(d.rol(entrega, email), baja ? undefined : 'writer');
      assert.equal(d.rol(entrega, titular), 'writer');
      assert.equal(d.correos.length, 0);
      await aviso(p, baja ? 'ha cambiado' : general ? 'ya administra' : 'ya coordina');
      sinErrores(p);
    });
  }
}

test('al perder la coordinación durante un reparto no se vuelven a abrir las entregas pendientes',
  { skip: !hayFuente }, async t => {
    const { p, d, carpeta, entrega, email, titular, admin } = await promocion(t, false);
    const tarea = d.archivos.get(entrega.parents[0]), entregas = [entrega];
    for (let i = 1; i < 7; i++) {
      const padre = d.crear(admin, 'Informe ' + i, tarea.parents[0], { appProperties: { ...tarea.appProperties } });
      const id = d.crear(admin, entrega.name, padre, { limitada: true, app: new Set([admin]), appProperties: { ...entrega.appProperties } });
      d.dar(id, titular, 'writer');
      entregas.push(d.archivos.get(id));
    }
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
    await p.waitForSelector('#people.working', { state: 'detached', timeout: 20000 });
    assert.ok(retirada);
    assert.equal(d.rol(carpeta, email), 'reader');
    for (const f of entregas) {
      assert.equal(d.rol(f, email), undefined);
      assert.equal(d.rol(f, titular), 'writer');
    }
    await aviso(p, 'ha cambiado');
    sinErrores(p);
  });
