// Pasos que repiten varias pruebas.
import assert from 'node:assert/strict';
export const seguro = async p => { p.setDefaultTimeout(9000); return p; };
export async function abrirArea(p, area, pestania) {
  await p.click(`.tile[data-area=${area}]`);
  if (pestania) await p.click(`#classHead [data-tab="${pestania}"]`);
}
export const aceptarGestion = async p => { await p.click('#manageAccess .primary'); await p.waitForSelector('#manageAccess', { state: 'hidden' }); };
// En ordenador, Tablón y Tareas tienen su propio botón en la página.
export const crear = p => p.locator('#create:visible,.createPill:visible').first().click();
// En la lista de un área, la tarea se despliega antes de abrirla.
export async function abrirTarea(p, titulo) {
  await p.click(`:is([data-task],[data-unfold]):has-text("${titulo}")`);
  if (await p.locator('#task').count()) return;
  await p.click('.unfolded .detailFoot [data-task]');
}
export async function nuevaTarea(p, { titulo, gente = [], texto = '', privada = true, avisar = true, tema = '', fecha = '2099-01-15' }) {
  await crear(p);
  await p.click('#composer [data-new=Tarea]');
  await p.fill('[name=title]', titulo);
  await p.fill('[name=text]', texto);
  await p.fill('[name=topic]', tema);
  await p.fill('[name=date]', fecha);
  if (gente.length) {
    await p.click('#assignOpen');
    for (const e of gente) await p.check(`.pickList input[value="${e}"]`);
    await p.click('#assignPanel .primary');
    if (!privada) await p.uncheck('[name=private]');
    if (!avisar) await p.uncheck('[name=notify]');
  }
  await p.click('#entry [type=submit]');
}
export const aviso = (p, texto, ms = 15000) => p.waitForFunction(t => document.querySelector('#toast')?.matches(':popover-open') && document.querySelector('#toast').textContent.includes(t), texto, { timeout: ms });
export const personales = (drive, titulo) => {
  const f = [...drive.archivos.values()], t = f.filter(x => x.appProperties.deleTipo === 'tarea' && x.name === titulo);
  return { tareas: t, carpetas: f.filter(x => ['persona', 'retirada'].includes(x.appProperties.deleTipo) && t.some(y => x.parents.includes(y.id))) };
};
export const sinErrores = (...paginas) => paginas.forEach(p => assert.deepEqual(p.estado.errores, []));
