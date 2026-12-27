// Carpetas antiguas marcadas como eliminadas que aún quedan en su área.
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, sinErrores } from './ayuda.mjs';

for (const cambio of ['sin cambios', 'área movida', 'curso movido', 'sin coordinación', 'carpeta restaurada']) {
  test('papelera de subgrupos entre dos envíos: ' + cambio, { skip: !hayFuente }, async t => {
    const m = await montar();
    t.after(() => m.cerrar());
    const d = m.drive, padre = d.archivos.get(d.ids.comu);
    const editor = padre.permisos.find(r => r.role === 'writer').email;
    const titular = padre.permisos.find(r => r.role === 'owner').email;
    const pendientes = ['Una actividad', 'Otra actividad'].map(nombre =>
      d.archivos.get(d.crear(editor, nombre, padre.id, {
        appProperties: { subgroupId: 'sub-' + randomUUID(), subgroupRemoved: '1' }, app: new Set([editor])
      })));
    const p = await m.entrar(editor, { ancho: 390, alto: 844, movil: true });
    await abrirArea(p, 'comu', 'Subgrupos');
    await p.click('[data-removed-children]');
    await p.click('[data-trash-pending]');
    const control = p.locator('#actionBody .slideThumb');
    await control.press('ArrowRight');
    await control.press('Enter');
    assert.equal(await control.getAttribute('aria-valuenow'), '10');
    assert.ok(pendientes.every(f => !f.trashed));
    // Se mueve la primera carpeta. Antes de que llegue la respuesta cambia la situación de la segunda.
    await p.evaluate(ids => {
      const enviar = window.fetch;
      window.fetch = async (...args) => {
        if (args[1]?.method === 'PATCH' && ids.some(id => new URL(args[0]).pathname.endsWith('/' + id))) {
          window.fetch = enviar;
          const respuesta = await enviar(...args);
          await new Promise(resolve => { window.seguir = resolve; });
          return respuesta;
        }
        return enviar(...args);
      };
    }, pendientes.map(f => f.id));
    await control.press('End');
    await control.press('Enter');
    await p.waitForFunction(() => !!window.seguir);
    const segunda = pendientes.find(f => !f.trashed);
    try {
      assert.equal(pendientes.filter(f => f.trashed).length, 1);
      if (cambio === 'área movida') { padre.parents = [d.ids.raiz]; d.tocar(padre); }
      if (cambio === 'curso movido') {
        const curso = d.archivos.get(d.ids.curso);
        curso.parents = [d.crear(titular, 'Otro destino', null)];
        d.tocar(curso);
      }
      if (cambio === 'sin coordinación') d.dar(padre.id, editor, 'reader');
      if (cambio === 'carpeta restaurada') { delete segunda.appProperties.subgroupRemoved; d.tocar(segunda); }
      assert.equal(d.rol(segunda, editor), 'owner');
    } finally { await p.evaluate(() => window.seguir()); }
    await p.waitForFunction(() => !document.querySelector('#actionBody').inert);
    const completado = cambio === 'sin cambios';
    assert.equal(!!segunda.trashed, completado);
    assert.equal(await p.isVisible('#groupAction'), !completado);
    if (!completado) assert.ok(await p.innerText('#actionError'));
    assert.equal(d.registro.filter(r => r.method === 'PATCH' && pendientes.some(f => r.ruta === '/files/' + f.id)).length,
      completado ? 2 : 1);
    assert.equal(d.registro.filter(r => r.method === 'DELETE').length, 0);
    sinErrores(p);
  });
}
