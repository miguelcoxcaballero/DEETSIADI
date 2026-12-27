// La carpeta de adjuntos puede cambiar mientras se redacta el aviso.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, seguro, sinErrores } from './ayuda.mjs';

for (const caso of ['sin carpeta', 'carpeta existente', 'sección movida', 'sección renombrada', 'área movida', 'curso movido',
  'material movido', 'material a la papelera', 'material sin permiso', 'material de solo lectura',
  'material de un subgrupo', 'material de una entrega', 'sección de uso personal', 'tras crear']) {
  test('el material se sube a una carpeta vigente: ' + caso, { skip: !hayFuente }, async t => {
    const m = await montar();
    t.after(() => m.cerrar());
    const d = m.drive, curso = d.archivos.get(d.ids.curso), area = d.archivos.get(d.ids.comu);
    const editor = area.permisos.find(r => r.role === 'writer').email;
    const seccion = d.archivos.get(d.ids.comuPublicaciones);
    // El editor conserva acceso de escritura si la carpeta se mueve a su propia unidad.
    const fuera = d.crear(editor, 'Fuera del curso', null);
    const titular = area.permisos.find(r => r.role === 'owner').email;
    const material = ['sin carpeta', 'tras crear'].includes(caso) ? null : d.archivos.get(d.crear(titular, 'Material', seccion.id));
    const p = await seguro(await m.entrar(editor, { ancho: 390, alto: 844, movil: true }));
    await abrirArea(p, 'comu');
    await p.click('.announce');
    const titulo = 'Preparar el encuentro';
    await p.fill('#entry [name=title]', titulo);
    await p.setInputFiles('#materialInput', { name: 'Plano.txt', mimeType: 'text/plain', buffer: Buffer.from('Ejemplo') });
    if (caso === 'sección movida') { seccion.parents = [fuera]; d.tocar(seccion); }
    if (caso === 'sección renombrada') { seccion.name = 'Archivo'; d.tocar(seccion); }
    if (caso === 'área movida') { area.parents = [fuera]; d.tocar(area); }
    if (caso === 'curso movido') { curso.parents = [fuera]; d.tocar(curso); }
    if (caso === 'material de un subgrupo') { material.appProperties.subgroupId = 'otro'; d.tocar(material); }
    if (caso === 'material de una entrega') { material.appProperties.deleTipo = 'tarea'; d.tocar(material); }
    if (caso === 'sección de uso personal') { seccion.appProperties.deleTipo = 'persona'; d.tocar(seccion); }
    if (caso === 'material de solo lectura') {
      d.dar(material.id, editor, 'reader');
      material.limitada = true;
      d.tocar(material);
    }
    let leida = false, creada = false;
    const atender = d.atender.bind(d);
    d.atender = pet => {
      const datos = atender(pet);
      if (!leida && pet.method === 'GET' && new URL(pet.url).searchParams.get('q')?.includes("name = 'Material'")) {
        leida = true;
        if (caso === 'material movido') { material.parents = [fuera]; d.tocar(material); }
        if (caso === 'material a la papelera') { material.trashed = true; d.tocar(material); }
        if (caso === 'material sin permiso') {
          d.dar(material.id, editor, 'reader');
          material.limitada = true;
          d.tocar(material);
        }
      }
      if (caso === 'tras crear' && pet.method === 'POST' && datos.name === 'Material') {
        creada = true;
        const destino = d.archivos.get(datos.id);
        destino.parents = [fuera];
        d.tocar(destino);
      }
      return datos;
    };
    await p.click('#entry [type=submit]');
    await p.waitForFunction(() => !document.querySelector('#entry').inert);
    const normal = ['sin carpeta', 'carpeta existente'].includes(caso);
    const archivos = [...d.archivos.values()].filter(f => f.name === 'Plano.txt');
    assert.equal(archivos.length, normal ? 1 : 0);
    if (caso.startsWith('material ')) assert.ok(leida);
    if (caso === 'tras crear') assert.ok(creada);
    if (material) assert.equal([...d.archivos.values()].filter(f => f.name === 'Material').length, 1);
    if (normal) {
      await p.waitForSelector('.notice:has-text("' + titulo + '")');
      const padre = d.archivos.get(archivos[0].parents[0]);
      assert.equal(padre.parents[0], seccion.id);
      if (material) assert.equal(padre.id, material.id);
    } else {
      assert.equal(await p.isVisible('#editor'), true);
      assert.equal(await p.inputValue('#entry [name=title]'), titulo);
      assert.equal(await p.locator('#materialList li').count(), 1);
      assert.ok(await p.innerText('#toast'));
    }
    sinErrores(p);
  });
}
