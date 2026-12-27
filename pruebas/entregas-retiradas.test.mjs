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

test('si la entrega retirada sigue abierta, se puede reintentar después de recargar', { skip: !hayFuente }, async t => {
  const { p, d, entrega, sale, editar, comprobar } = await escenario(t);
  d.fallos.push({ cuando: r => r.method === 'PATCH' && r.ruta === '/files/' + entrega.id &&
    r.body.includes('inheritedPermissionsDisabled'), status: 403, reason: 'insufficientFilePermissions', veces: 9 });
  await editar();
  assert.equal(entrega.limitada, false);
  assert.notEqual(d.rol(entrega, sale), 'writer');
  // Abrir la ficha antes de que llegue la consulta de entregas.
  let continuar;
  const lectura = new Promise(resolve => { continuar = resolve; });
  t.after(() => continuar());
  await p.route('https://www.googleapis.com/drive/v3/files?*', async r => {
    if (new URL(r.request().url()).searchParams.get('q')?.includes('deleCurso')) await lectura;
    await r.fallback();
  });
  await p.reload();
  await p.click('[data-task-tab=info]');
  const personas = p.locator('.taskPeople');
  try {
    assert.match(await personas.innerText(), /Comprobando permisos/);
  } finally { continuar(); }
  await p.waitForSelector('.taskPeople:has-text("aún no son privadas")');
  await p.click('[data-task-tab=work]');
  assert.equal(await p.locator('.works .work').count(), 1);
  assert.match(await p.locator('#task .notice-bar').innerText(), /retirada/);
  d.fallos = [];
  await p.click('#task [data-prepare]:has-text("Reintentar")');
  await aviso(p, 'Tarea asignada');
  await p.waitForSelector('#task [data-prepare]', { state: 'detached' });
  await p.click('[data-task-tab=info]');
  assert.match(await personas.innerText(), /Carpetas privadas/);
  comprobar();
});

test('si cambia la coordinación mientras se limita una entrega retirada, solo conserva acceso la nueva', { skip: !hayFuente }, async t => {
  const { p, d, entrega, admin, sale, editar } = await escenario(t);
  const area = d.archivos.get(d.ids.comu), raiz = d.archivos.get(d.ids.raiz);
  const anterior = raiz.permisos.find(r => r.role === 'reader' && d.rol(area, r.email) === 'writer').email;
  const nueva = raiz.permisos.filter(r => r.role === 'reader' && d.rol(area, r.email) === 'reader').at(-1).email;
  assert.notEqual(nueva, sale);
  const atender = d.atender.bind(d);
  let cambió = false;
  d.atender = pet => {
    const respuesta = atender(pet);
    if (!cambió && pet.method === 'PATCH' && new URL(pet.url).pathname.endsWith('/' + entrega.id) && entrega.limitada) {
      d.dar(area.id, anterior, 'reader');
      d.dar(area.id, nueva, 'writer');
      cambió = true;
    }
    return respuesta;
  };
  assert.match(await editar(), /Tarea asignada/);
  assert.ok(cambió);
  assert.equal(d.rol(entrega, admin), 'owner');
  assert.equal(d.rol(entrega, sale), undefined);
  assert.equal(d.rol(entrega, anterior), undefined, 'la coordinación anterior ha conservado el permiso personal');
  assert.equal(d.rol(entrega, nueva), 'writer');
  assert.equal(d.correos.length, 0);
  sinErrores(p);
});
