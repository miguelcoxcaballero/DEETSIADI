// Se crean dos carpetas homónimas mientras Drive devuelve el alta de un subgrupo.
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, crear, seguro, sinErrores } from './ayuda.mjs';

const secciones = ['Publicaciones', 'Tareas', 'Calendario'];
const nombre = 'Equipo de pruebas';

for (const caso of ['subgrupo vacío', 'sección vacía', 'archivo suelto', 'archivo en Tareas', 'archivo en sección duplicada', 'borrador ya confirmado']) {
  test('conservar las carpetas con contenido al coincidir dos altas: ' + caso, { skip: !hayFuente }, async t => {
    const m = await montar();
    t.after(() => m.cerrar());
    const d = m.drive, area = d.archivos.get(d.ids.comu);
    const titular = area.permisos.find(r => r.role === 'owner').email;
    const p = await seguro(await m.entrar(titular));
    await abrirArea(p, 'comu', 'Subgrupos');
    await crear(p);
    if (await p.isVisible('#newSubgroup')) await p.click('#newSubgroup');
    await p.fill('#subgroupName', nombre);
    const soloSeccion = caso.includes('sección');
    const original = d.crear.bind(d);
    const archivo = padre => original(titular, 'Acta', padre, { mimeType: 'text/plain', contenido: Buffer.from('Prueba') });
    let subgrupo, primera, repetida, acta;
    d.crear = (cuenta, titulo, padre, datos) => {
      // La otra alta llega justo antes que la nuestra, después de comprobar el nombre.
      const esGrupo = titulo === nombre && padre === area.id;
      const esSeccion = titulo === 'Tareas' && padre === subgrupo;
      const colision = soloSeccion ? esSeccion : esGrupo;
      if (colision) {
        primera = original(cuenta, titulo, padre, soloSeccion ? {} : { appProperties: { subgroupId: 'sub-' + randomUUID() } });
        if (!soloSeccion) for (const n of secciones) original(cuenta, n, primera);
      }
      const id = original(cuenta, titulo, padre, datos);
      if (esGrupo) subgrupo = id;
      if (colision) {
        repetida = id;
        if (caso === 'borrador ya confirmado') d.archivos.get(id).appProperties = { subgroupId: 'sub-' + randomUUID() };
      }
      if ((caso === 'archivo suelto' && esGrupo) || (caso.startsWith('archivo en') && esSeccion)) acta = archivo(id);
      return id;
    };
    await p.click('#subgroupSubmit');
    await p.waitForFunction(() => !document.querySelector('#subgroupSubmit').disabled);
    assert.ok(primera && repetida);
    assert.equal(d.archivos.get(primera).trashed, false);
    const vacia = caso.endsWith('vacío') || caso.endsWith('vacía');
    assert.equal(d.archivos.get(repetida).trashed, vacia);
    if (!vacia) {
      if (caso.startsWith('archivo')) {
        assert.ok(acta);
        assert.equal(d.archivos.get(acta).trashed, false);
      }
      assert.equal(await p.isVisible('#subgroupDialog'), true);
      assert.match(await p.innerText('#subgroupStatus'), /Drive/);
    } else {
      await p.waitForSelector('.tile:has-text("' + nombre + '")');
      assert.equal(await p.isVisible('#subgroupDialog'), false);
    }
    assert.ok(!d.registro.some(r => r.method === 'DELETE'));
    sinErrores(p);
  });
}
