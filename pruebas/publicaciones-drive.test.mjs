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
