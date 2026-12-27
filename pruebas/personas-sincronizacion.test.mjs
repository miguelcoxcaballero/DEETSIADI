// Guardar los nombres al entrar en Personas no debe pisar la lista que ha editado otra coordinación.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, sinErrores } from './ayuda.mjs';

async function preparar(t, editar, sinLista = false) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, area = d.archivos.get(d.ids.comu);
  const usuario = area.permisos.find(x => x.role === 'writer').email;
  const [persona, otra] = [...d.efectivos(area)].filter(([, p]) => p.role === 'reader').map(([email]) => email);
  const carpeta = d.crear(usuario, 'Archivos internos', area.id, { appProperties: { intranetData: 'v1' } });
  const contenido = members => Buffer.from(JSON.stringify({ v: 1, auto: false, leaders: [], members: members.map(email => ({ email })) }));
  const crear = () => d.crear(usuario, 'Personas.json', carpeta, {
    mimeType: 'application/json', contenido: contenido([]), app: new Set([usuario]),
    appProperties: { deleTipo: 'personas', deleCurso: d.ids.curso, area: 'comu' }
  });
  let id = !sinLista && crear();
  if (!editar) {
    // Dejar los nombres al día para que la única escritura pendiente sea la invitación.
    const leaders = [...d.efectivos(area)].filter(([, p]) => p.role !== 'reader')
      .map(([email, p]) => ({ email, name: d.cuentas.get(email).nombre, role: p.role }))
      .sort((a, b) => Number(b.role === 'owner') - Number(a.role === 'owner') || a.name.localeCompare(b.name, 'es'))
      .map(({ name, email }) => ({ name, email }));
    d.archivos.get(id).contenido = Buffer.from(JSON.stringify({ v: 1, auto: false, leaders, members: [] }));
  }
  const p = await m.entrar(usuario);
  const atender = d.atender.bind(d);
  let hecho = false;
  const escrituras = [];
  d.atender = pet => {
    const url = new URL(pet.url);
    const resultado = atender(pet);
    const lectura = sinLista ? url.pathname.endsWith('/' + area.id + '/permissions')
      : url.pathname.endsWith('/' + id) && url.searchParams.get('alt') === 'media';
    if (pet.method === 'GET' && lectura && editar && !hecho) {
      // La respuesta que va a recibir la pestaña es válida, pero ya está desactualizada.
      hecho = true;
      if (sinLista) id = crear();
      const archivo = d.archivos.get(id);
      editar({ archivo, persona, otra, contenido });
      d.tocar(archivo);
    }
    if (pet.method === 'PATCH' && url.pathname.endsWith('/' + id)) escrituras.push(d.archivos.get(id).contenido);
    return resultado;
  };
  await abrirArea(p, 'comu', 'Personas');
  await p.waitForSelector('#people :is(.person,[data-people=retry])');
  if (editar) {
    assert.ok(hecho);
    await p.evaluate(() => dispatchEvent(new Event('focus')));
  }
  return { p, d, area, persona, otra, archivo: d.archivos.get(id), escrituras, contenido };
}

test('la sincronización de nombres conserva una incorporación realizada mientras se abría Personas', { skip: !hayFuente }, async t => {
  const { p, d, archivo, persona, otra, escrituras } = await preparar(t, ({ archivo, persona, contenido }) => {
    archivo.contenido = contenido([persona]);
  });
  await p.waitForSelector('#people [data-pick="' + persona + '"]', { timeout: 6500 });
  assert.equal(await p.locator('#people [data-pick="' + otra + '"]').count(), 0);
  for (const datos of [...escrituras, archivo.contenido]) {
    const lista = JSON.parse(datos);
    assert.equal(lista.auto, false);
    assert.deepEqual(lista.members.map(x => x.email), [persona]);
  }
  assert.equal(d.correos.length, 0);
  sinErrores(p);
});

test('la sincronización de nombres no sustituye un archivo que acaba de quedar incompleto', { skip: !hayFuente }, async t => {
  const { p, archivo, escrituras } = await preparar(t, ({ archivo }) => { archivo.contenido = Buffer.from('{'); });
  await p.waitForSelector('#people [data-people=retry]', { timeout: 6500 });
  assert.equal(await p.locator('#people [data-people=invite]').count(), 0);
  assert.equal(escrituras.length, 0);
  assert.equal(archivo.contenido.toString(), '{');
  sinErrores(p);
});

test('si aún no había lista, se utiliza la que acaba de crear otra coordinación', { skip: !hayFuente }, async t => {
  const { p, d, persona, archivo } = await preparar(t, ({ archivo, persona, contenido }) => {
    archivo.contenido = contenido([persona]);
  }, true);
  await p.waitForSelector('#people [data-pick="' + persona + '"]', { timeout: 6500 });
  await p.waitForFunction(() => document.querySelectorAll('#people [data-pick]').length === 1, null, { timeout: 6500 });
  assert.equal(await p.locator('#people [data-pick]').count(), 1);
  const listas = [...d.archivos.values()].filter(f => f.appProperties?.deleTipo === 'personas' && !f.trashed);
  assert.deepEqual(listas.map(f => f.id), [archivo.id]);
  assert.equal(JSON.parse(archivo.contenido).auto, false);
  assert.equal(d.correos.length, 0);
  sinErrores(p);
});

test('dos incorporaciones manuales entre la lectura y la escritura se conservan juntas', { skip: !hayFuente }, async t => {
  const { p, d, area, persona, otra, archivo, contenido } = await preparar(t);
  await p.waitForSelector('#people [data-people=invite]:not([data-leader="1"])');
  await p.locator('#people [data-people=invite]:not([data-leader="1"])').first().click();
  await p.fill('#invitePanel .chips input', otra);
  await p.press('#invitePanel .chips input', 'Enter');
  const atender = d.atender.bind(d);
  let permisos = 0;
  d.atender = pet => {
    const r = atender(pet);
    if (pet.method === 'GET' && new URL(pet.url).pathname.endsWith('/' + area.id + '/permissions') && ++permisos === 2) {
      archivo.contenido = contenido([persona]);
      d.tocar(archivo);
    }
    return r;
  };
  await p.click('#invitePanel [type=submit]');
  await p.waitForSelector('#people [data-pick="' + otra + '"]', { timeout: 8000 });
  assert.ok(permisos >= 2);
  assert.deepEqual(JSON.parse(archivo.contenido).members.map(x => x.email).sort(), [persona, otra].sort());
  assert.equal(await p.locator('#people [data-pick="' + persona + '"]').count(), 1);
  assert.equal(d.correos.length, 0);
  sinErrores(p);
});
