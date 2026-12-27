// Un alta puede tardar varios pasos. El destino se comprueba de nuevo antes de publicarla.
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, crear, seguro, sinErrores } from './ayuda.mjs';

for (const caso of ['sin cambios', 'alta ya terminada', 'subgrupo movido', 'área movida', 'curso movido',
  'sin coordinación', 'nombre nuevo', 'otro borrador']) {
  test('el alta termina en el mismo destino: ' + caso, { skip: !hayFuente }, async t => {
    const m = await montar();
    t.after(() => m.cerrar());
    const d = m.drive, area = d.archivos.get(d.ids.comu), curso = d.archivos.get(d.ids.curso);
    const editor = area.permisos.find(r => r.role === 'writer').email;
    const p = await seguro(await m.entrar(editor, { ancho: 390, alto: 844, movil: true }));
    await abrirArea(p, 'comu', 'Subgrupos');
    await crear(p);
    if (await p.isVisible('#newSubgroup')) await p.click('#newSubgroup');
    const nombre = 'Equipo de pruebas';
    await p.fill('#subgroupName', nombre);
    const original = d.crear.bind(d);
    const fuera = original(editor, 'Fuera del curso', null);
    let nueva, borrador, hijas = 0;
    d.crear = (cuenta, titulo, padre, datos) => {
      const id = original(cuenta, titulo, padre, datos);
      if (padre === area.id && titulo === nombre) {
        nueva = d.archivos.get(id);
        borrador = nueva.appProperties.subgroupDraft;
      }
      if (nueva && padre === nueva.id && ++hijas === 3) {
        if (caso === 'subgrupo movido') { nueva.parents = [fuera]; d.tocar(nueva); }
        if (caso === 'área movida') { area.parents = [fuera]; d.tocar(area); }
        if (caso === 'curso movido') { curso.parents = [fuera]; d.tocar(curso); }
        if (caso === 'sin coordinación') d.dar(area.id, editor, 'reader');
        if (caso === 'nombre nuevo') { nueva.name = 'Nueva referencia'; d.tocar(nueva); }
        if (caso === 'otro borrador') { nueva.appProperties.subgroupDraft = 'sub-' + randomUUID(); d.tocar(nueva); }
        if (caso === 'alta ya terminada') { nueva.appProperties = { subgroupId: borrador }; d.tocar(nueva); }
      }
      return id;
    };
    await p.click('#subgroupSubmit');
    await p.waitForFunction(() => !document.querySelector('#subgroupSubmit').disabled);
    assert.ok(borrador);
    assert.equal(hijas, 3);
    const correcta = caso === 'sin cambios' || caso === 'alta ya terminada';
    assert.equal(d.registro.filter(r => r.method === 'PATCH' && r.ruta === '/files/' + nueva.id).length,
      caso === 'sin cambios' ? 1 : 0);
    assert.equal(nueva.trashed, false);
    if (correcta) {
      await p.waitForSelector('.tile:has-text("' + nombre + '")');
      assert.equal(nueva.appProperties.subgroupId, borrador);
    } else {
      assert.ok(nueva.appProperties.subgroupDraft);
      assert.ok(!nueva.appProperties.subgroupId);
      assert.equal(await p.isVisible('#subgroupDialog'), true);
      assert.ok(await p.innerText('#subgroupStatus'));
    }
    sinErrores(p);
  });
}
