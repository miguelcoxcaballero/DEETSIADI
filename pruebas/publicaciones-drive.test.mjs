// En Drive puede cambiar la versión del archivo sin cambiar el enunciado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, abrirTarea, aviso, sinErrores } from './ayuda.mjs';

const titulo = 'Cartel de la jornada';
const nuevo = 'Cartel para redes';
const fila = '.row-card:has-text("' + titulo + '")';
const recargar = async p => {
  await p.reload();
  await p.waitForSelector('body[data-view=Tareas] main:not(.loading)');
};
async function escenario(t, conRevision) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, original = d.archivos.get(d.ids.tareaVieja);
  const coordina = d.archivos.get(d.ids.comu).permisos.find(x => x.role === 'writer').email;
  let revision = 'primera';
  if (conRevision) {
    const atender = d.atender.bind(d);
    d.atender = pet => {
      const datos = atender(pet);
      const campos = new URL(pet.url).searchParams.get('fields');
      if (pet.method === 'GET' && campos?.includes('headRevisionId')) {
        for (const f of datos.files || [datos]) if (f.id === original.id) f.headRevisionId = revision;
      }
      return datos;
    };
  }
  const p = await m.entrar(coordina);
  await abrirArea(p, 'comu', 'Tareas');
  await abrirTarea(p, titulo);
  await p.click('#task [data-options]');
  return { p, d, original, cambiarTexto() {
    original.contenido = Buffer.from(original.contenido.toString().replace(titulo, 'Borrador nuevo'));
    revision = 'segunda';
    // Con revisión, incluso si se conserva la fecha al subir una copia.
    if (conRevision) original.version++;
    else d.tocar(original);
  } };
}

for (const conRevision of [false, true]) {
  const modo = conRevision ? 'con revisión' : 'sin revisión';
  test('un cambio de metadatos no saca la tarea de la papelera ' + modo, { skip: !hayFuente }, async t => {
    const { p, d, original } = await escenario(t, conRevision);
    await p.click('#commands [data-bin]');
    await aviso(p, 'En la papelera');
    assert.ok([...d.archivos.values()].some(f => f.appProperties.deleBin && f.appProperties.post === original.id));
    original.version++;
    await recargar(p);
    assert.equal(await p.locator(fila).count(), 0);
    await p.click('#classHead [data-tab=Tablón]');
    await p.click('.binLink');
    await p.click('[data-restore-post]');
    await aviso(p, 'Restaurada');
    original.version++;
    await p.click('#classHead [data-tab=Tareas]');
    await recargar(p);
    await p.waitForSelector(fila);
    sinErrores(p);
  });

  test('una edición interna sobrevive a los metadatos pero no a otro enunciado ' + modo, { skip: !hayFuente }, async t => {
    const { p, d, original, cambiarTexto } = await escenario(t, conRevision);
    await p.click('#commands [data-edit]');
    await p.fill('#entry [name=title]', nuevo);
    await p.click('#entry [type=submit]');
    await p.waitForSelector('#task h1:has-text("' + nuevo + '")');
    assert.ok([...d.archivos.values()].some(f => f.appProperties.deleEdit && f.appProperties.post === original.id));
    original.version++;
    await p.reload();
    await p.waitForSelector('#task h1');
    assert.equal(await p.innerText('#task h1'), nuevo);
    cambiarTexto();
    await p.reload();
    await p.waitForSelector('#task h1');
    assert.equal(await p.innerText('#task h1'), 'Borrador nuevo');
    sinErrores(p);
  });
}

test('una marca antigua se puede restaurar sin sacarla de su carpeta', { skip: !hayFuente }, async t => {
  const { p, d, original } = await escenario(t, true);
  const padres = original.parents.slice();
  await p.click('#commands [data-bin]');
  await aviso(p, 'En la papelera');
  const marca = [...d.archivos.values()].find(f => f.appProperties.deleBin && f.appProperties.post === original.id);
  assert.ok(marca);
  // Los clientes anteriores vinculaban la operación únicamente a la versión.
  delete marca.appProperties.postRevision;
  delete marca.appProperties.postModified;
  await recargar(p);
  assert.equal(await p.locator(fila).count(), 0);
  await p.click('#classHead [data-tab=Tablón]');
  await p.click('.binLink');
  await p.click('[data-restore-post]');
  await aviso(p, 'Restaurada');
  await p.click('#classHead [data-tab=Tareas]');
  await recargar(p);
  await p.waitForSelector(fila);
  assert.deepEqual(d.archivos.get(original.id).parents, padres);
  sinErrores(p);
});

for (const conTarea of [false, true]) {
  test('Archivos solo consulta marcas de secciones con publicaciones ' + (conTarea ? 'en la papelera' : 'al abrir la carpeta'),
    { skip: !hayFuente }, async t => {
      const m = await montar();
      t.after(() => m.cerrar());
      const d = m.drive, original = d.archivos.get(d.ids.tareaVieja);
      const coordina = d.archivos.get(d.ids.comu).permisos.find(x => x.role === 'writer').email;
      const internos = id => d.crear(coordina, 'Archivos internos', id, { appProperties: { intranetData: 'v1' } });
      const area = internos(d.ids.comu), vacia = internos(d.ids.comuCalendario);
      const tareas = conTarea && internos(d.ids.comuTareas);
      if (conTarea) d.crear(coordina, 'papelera.json', tareas, { mimeType: 'application/json',
        appProperties: { deleBin: '1', post: original.id, postVersion: String(original.version), binAction: 'trash' }
      });
      d.crear(coordina, 'Guía de trabajo.txt', d.ids.comuTareas, { mimeType: 'text/plain' });
      const p = await m.entrar(coordina);
      await abrirArea(p, 'comu', 'Archivos');
      await p.click('.fileOpen:has-text("Tareas")');
      await p.waitForSelector('.fileOpen:has-text("Guía de trabajo")');
      assert.equal(await p.locator('.fileOpen:has-text("' + titulo + '")').count(), conTarea ? 0 : 1);
      const consultas = id => d.registro.filter(r => r.method === 'GET' && r.q?.includes('deleBin') &&
        r.q.includes("'" + id + "' in parents")).length;
      if (conTarea) assert.ok(consultas(tareas) > 0);
      assert.deepEqual([consultas(area), consultas(vacia)], [0, 0]);
      sinErrores(p);
    });
}

// Drive puede no enviar la revisión a quien solo tiene lectura.
for (const accion of ['papelera', 'edición']) {
  test('quien solo puede leer también respeta la ' + accion + ' si no recibe la revisión', { skip: !hayFuente }, async t => {
    const m = await montar();
    t.after(() => m.cerrar());
    const d = m.drive, original = d.archivos.get(d.ids.tareaVieja), area = d.archivos.get(d.ids.comu);
    const coordina = area.permisos.find(x => x.role === 'writer').email;
    const lee = d.archivos.get(d.ids.raiz).permisos.find(x => x.role === 'reader' && d.rol(area, x.email) === 'reader').email;
    const atender = d.atender.bind(d);
    d.atender = pet => {
      const datos = atender(pet);
      if (pet.method === 'GET' && new URL(pet.url).searchParams.get('fields')?.includes('headRevisionId') && d.fichas.get(pet.token).email === coordina)
        for (const f of datos.files || [datos]) if (f.id === original.id) f.headRevisionId = 'primera';
      return datos;
    };
    const c = await m.entrar(coordina);
    await abrirArea(c, 'comu', 'Tareas');
    await abrirTarea(c, titulo);
    await c.click('#task [data-options]');
    if (accion === 'papelera') {
      await c.click('#commands [data-bin]');
      await aviso(c, 'En la papelera');
    } else {
      await c.click('#commands [data-edit]');
      await c.fill('#entry [name=title]', nuevo);
      await c.click('#entry [type=submit]');
      await c.waitForSelector('#task h1:has-text("' + nuevo + '")');
    }
    const marca = [...d.archivos.values()].find(f => f.appProperties.post === original.id && (f.appProperties.deleBin || f.appProperties.deleEdit));
    assert.equal(marca.appProperties.postRevision, 'primera');
    original.version++;
    const p = await m.entrar(lee);
    await abrirArea(p, 'comu', 'Tareas');
    await p.waitForSelector('body[data-view=Tareas] main:not(.loading)');
    assert.equal(await p.locator(fila).count(), 0);
    if (accion === 'edición') await p.waitForSelector('.row-card:has-text("' + nuevo + '")');
    sinErrores(c, p);
  });
}
