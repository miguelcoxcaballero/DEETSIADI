// Después del rechazo solo se corrige el adjunto afectado, también con el móvil girado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, seguro, sinErrores } from './ayuda.mjs';

for (const [ancho, alto] of [[320, 568], [375, 812], [568, 320], [667, 375], [844, 390], [1280, 720]]) {
  test('el archivo rechazado se puede quitar al volver de Drive en ' + ancho + ' × ' + alto, { skip: !hayFuente }, async t => {
    const m = await montar();
    t.after(() => m.cerrar());
    const d = m.drive;
    const titular = d.archivos.get(d.ids.curso).permisos.find(r => r.role === 'owner').email;
    const p = await seguro(await m.entrar(titular, { ancho, alto, movil: ancho < 1000 }));
    const pulsar = s => ancho < 1000 ? p.tap(s) : p.click(s);
    await abrirArea(p, 'comu');
    await pulsar('.announce');
    await p.fill('#entry [name=title]', 'Preparar la visita');
    const adjunto = (name, mimeType) => ({ name, mimeType, buffer: Buffer.from('Ejemplo') });
    await p.setInputFiles('#materialInput', [adjunto('Plano.pdf', 'application/pdf'),
      adjunto('Trayecto.txt', 'text/plain'), adjunto('Horarios.txt', 'text/plain')]);
    const varios = ancho === 375;
    if (varios) await p.setInputFiles('#materialInput', [adjunto('Turnos.txt', 'text/plain')]);
    const atender = d.atender.bind(d);
    d.atender = pet => {
      if (pet.method === 'POST' && /Horarios\.txt|Turnos\.txt/.test(pet.body)) {
        throw Object.assign(new Error('Acceso denegado'), { status: 403, reason: 'insufficientFilePermissions' });
      }
      return atender(pet);
    };
    if (ancho === 844 || ancho === 1280) await p.press('#entry [name=title]', 'Enter');
    else await pulsar('#entry [type=submit]');
    const fila = '#materialList li.failed';
    await p.waitForSelector(fila);
    await p.waitForFunction(() => !document.querySelector('#entry').inert);
    const estado = await p.evaluate(selector => {
      const error = document.querySelector(selector);
      const quitar = error.querySelector('[data-drop]');
      const r = quitar.getBoundingClientRect();
      const motivo = error.querySelector('small');
      const aviso = motivo.getBoundingClientRect();
      const cuerpo = document.querySelector('.editorBody').getBoundingClientRect();
      const editor = document.querySelector('#editor');
      return {
        tipos: [...document.querySelectorAll('#materialList li')].map(li => li.dataset.kind),
        aviso: error.textContent.includes('Publicar') && !!motivo.id && error.getAttribute('aria-describedby') === motivo.id && quitar.getAttribute('aria-describedby') === motivo.id && document.activeElement === error,
        legible: aviso.width > 120 && aviso.right <= r.left && cuerpo.width >= editor.clientWidth - 1,
        visible: quitar.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)),
        sinSolape: !document.querySelector('#toast:popover-open')
      };
    }, fila);
    const tipos = ['pdf', 'document', 'document'];
    if (varios) tipos.push('document');
    assert.deepEqual(estado, { tipos, aviso: true, legible: true, visible: true, sinSolape: true });
    if (ancho === 1280) {
      await p.keyboard.press('Tab');
      assert.ok(await p.locator(fila + ' [data-drop]').evaluate(b => b === document.activeElement));
      await p.keyboard.press('Enter');
    } else await p.locator(fila + ' [data-drop]').first().tap();
    if (varios) {
      assert.equal(await p.locator(fila).count(), 1);
      await p.selectOption('#entry [name=type]', 'Tarea');
      assert.match(await p.textContent(fila), /Turnos\.txt.*Asignar/);
      await p.selectOption('#entry [name=type]', 'Aviso');
      assert.match(await p.textContent(fila), /Turnos\.txt.*Publicar/);
      await pulsar(fila + ' [data-drop]');
    }
    assert.equal(await p.locator('#materialList li').count(), 2);
    await pulsar('#entry [type=submit]');
    await p.waitForSelector('.notice:has-text("Preparar la visita") [data-material] >> nth=1');
    assert.equal([...d.archivos.values()].filter(f => f.name === 'Plano.pdf').length, 1);
    sinErrores(p);
  });
}
