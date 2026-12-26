// Girar el móvil o ampliar no debe llevar a otra página del documento.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, sinErrores } from './ayuda.mjs';

const curso = readFileSync(new URL('./muestras/Curso.zip', import.meta.url));
for (const [archivo, paginas] of [['charla.pptx', '.pptx-preview-slide-wrapper'], ['acta.docx', 'section.docx']]) {
  test('al girar el móvil sigue a la vista la misma página de ' + archivo, { skip: !hayFuente }, async t => {
    const m = await montar({ preparar(d) { d.crear('direccion@example.com', 'Curso.zip', d.ids.comu, { mimeType: 'application/zip', contenido: curso }); } });
    t.after(() => m.cerrar());
    const p = await m.entrar('coordina@example.com', { ancho: 390, alto: 640, movil: true });
    await abrirArea(p, 'comu', 'Archivos');
    await p.click('.fileOpen:has-text("Curso.zip")');
    await p.click('#zip .fileOpen:has-text("Documentos")');
    await p.click(`#zip .fileOpen:has-text("${archivo}")`);
    const marco = await (await p.waitForSelector('.zipStage iframe')).contentFrame();
    await marco.waitForSelector(paginas);
    await p.waitForTimeout(400);
    // Parte de la segunda página que queda a un tercio de la pantalla.
    const parte = () => marco.evaluate(s => { const c = document.querySelectorAll(s)[1].getBoundingClientRect(); return (innerHeight / 3 - c.top) / c.height; }, paginas);
    const ancho = () => marco.evaluate(s => { const c = document.querySelector(s).getBoundingClientRect(); return c.width <= innerWidth && c.width > 250; }, paginas);
    assert.equal(await ancho(), true);
    await marco.evaluate(s => { const c = document.querySelectorAll(s)[1].getBoundingClientRect(); scrollBy(0, c.top + c.height * .4 - innerHeight / 3); }, paginas);
    const antes = await parte();
    assert.ok(antes > .1 && antes < .9, 'La segunda página no está a la vista: ' + antes);
    await p.setViewportSize({ width: 844, height: 390 });
    await p.waitForTimeout(500);
    assert.ok(Math.abs(await parte() - antes) < .06, `Al girar: ${antes} → ${await parte()}`);
    assert.equal(await ancho(), true);
    await p.setViewportSize({ width: 390, height: 640 });
    await p.waitForTimeout(500);
    assert.ok(Math.abs(await parte() - antes) < .06, `Al volver: ${antes} → ${await parte()}`);
    if (archivo === 'acta.docx') {
      for (let i = 0; i < 2; i++) await marco.click('[aria-label="Ampliar"]');
      assert.ok(Math.abs(await parte() - antes) < .06, `Al ampliar: ${antes} → ${await parte()}`);
    }
    if (process.env.FOTO) await p.screenshot({ path: process.env.FOTO + archivo + '.png' });
    sinErrores(p);
  });
}
