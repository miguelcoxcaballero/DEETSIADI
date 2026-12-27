// Una carpeta retirada sigue conteniendo el trabajo de la persona en Drive.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, nuevaTarea, personales, aviso, sinErrores } from './ayuda.mjs';

async function escenario(t) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, raiz = d.archivos.get(d.ids.raiz), area = d.archivos.get(d.ids.comu);
  const admin = raiz.permisos.find(r => r.role === 'owner').email;
  const coordina = raiz.permisos.find(r => r.role === 'reader' && d.rol(area, r.email) === 'writer').email;
  const [sale, sigue] = raiz.permisos.filter(r => r.role === 'reader' && d.rol(area, r.email) === 'reader').map(r => r.email);
  const p = await m.entrar(admin);
  await abrirArea(p, 'comu', 'Tareas');
  await nuevaTarea(p, { titulo: 'Memoria', gente: [sale, sigue], privada: false, avisar: false });
  await aviso(p, 'Tarea asignada');
  const entrega = personales(d, 'Memoria').carpetas.find(f => f.appProperties.persona === sale);
  const guia = d.crear(admin, 'Borrador.txt', entrega.id, { mimeType: 'text/plain', contenido: Buffer.from('inicio') });
  assert.equal(d.rol(entrega, sigue), 'reader');
  async function editar({ quitar = true, privada = true } = {}) {
    await p.click('#task [data-options]');
    await p.click('#commands [data-edit]');
    if (quitar) {
      await p.click('#assignOpen');
      await p.uncheck('.pickList input[value="' + sale + '"]');
      await p.click('#assignPanel .primary');
    }
    await p.setChecked('[name=private]', privada);
    await p.waitForFunction(() => !document.querySelector('#toast').matches(':popover-open'));
    await p.click('#entry [type=submit]');
    await p.waitForFunction(() => document.querySelector('#toast').matches(':popover-open'));
    return p.innerText('#toast');
  }
  function comprobar() {
    assert.equal(entrega.appProperties.deleTipo, 'retirada');
    assert.equal(entrega.limitada, true, 'la entrega retirada sigue abierta al área');
    for (const correo of [sale, sigue]) assert.equal(d.rol(entrega, correo), undefined);
    assert.equal(d.rol(entrega, coordina), 'writer');
    assert.equal(d.rol(entrega, admin), 'owner');
    assert.equal(d.archivos.get(guia).trashed, false);
    assert.equal(d.archivos.get(guia).contenido.toString(), 'inicio');
    assert.equal(d.correos.length, 0);
    sinErrores(p);
  }
  return { p, d, entrega, admin, sale, editar, comprobar };
}

test('al pasar a privada se cierran también las entregas retiradas en una edición anterior', { skip: !hayFuente }, async t => {
  const { entrega, editar, comprobar } = await escenario(t);
  assert.match(await editar({ privada: false }), /Tarea asignada/);
  assert.equal(entrega.appProperties.deleTipo, 'retirada');
  assert.match(await editar({ quitar: false }), /Tarea asignada/);
  comprobar();
});

test('si Drive no limita la entrega retirada, avisa y permite reintentarlo sin duplicar permisos ni avisos', { skip: !hayFuente }, async t => {
  const { p, d, entrega, sale, editar, comprobar } = await escenario(t);
  d.fallos.push({ cuando: r => r.method === 'PATCH' && r.ruta === '/files/' + entrega.id &&
    r.body.includes('inheritedPermissionsDisabled'), status: 403, reason: 'insufficientFilePermissions', veces: 9 });
  assert.match(await editar(), /no ha permitido limitar/);
  assert.equal(entrega.limitada, false);
  assert.notEqual(d.rol(entrega, sale), 'writer', 'se debe retirar el permiso directo incluso si falla el cierre');
  d.fallos = [];
  await p.click('#toast button:has-text("Reintentar")');
  await aviso(p, 'Tarea asignada');
  comprobar();
});

test('no se pide compartir con el propietario aunque Drive no incluya su correo en la carpeta', { skip: !hayFuente }, async t => {
  const { d, entrega, admin, editar, comprobar } = await escenario(t);
  const atender = d.atender.bind(d);
  let redundantes = 0, vistas = 0;
  d.atender = pet => {
    const url = new URL(pet.url), respuesta = atender(pet);
    if (url.searchParams.get('fields')?.includes('owners(displayName,permissionId)')) {
      for (const f of respuesta.files || [respuesta]) if (f.id === entrega.id) {
        vistas++;
        delete f.owners[0].emailAddress;
      }
    }
    if (pet.method === 'POST' && url.pathname.endsWith('/' + entrega.id + '/permissions') &&
      JSON.parse(pet.body.toString()).emailAddress === admin) redundantes++;
    return respuesta;
  };
  assert.match(await editar(), /Tarea asignada/);
  assert.ok(vistas);
  assert.equal(redundantes, 0);
  comprobar();
});
