// La sesión nueva puede llegar antes que la última respuesta de la anterior.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, aviso, nuevaTarea, personales, seguro, sinErrores } from './ayuda.mjs';

for (const [fase, clave] of [
  ['la privacidad', 'inheritedPermissionsDisabled'], ['la confirmación', '"lista":"1"']
]) test('dos respuestas de sesión caducada durante ' + fase + ' se recuperan aunque una llegue tarde', { skip: !hayFuente }, async t => {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, area = d.archivos.get(d.ids.comu);
  const coordina = area.permisos.find(x => x.role === 'writer').email;
  const gente = [...d.efectivos(area)].filter(([, p]) => p.role === 'reader').map(([email]) => email).slice(0, 2);
  assert.equal(gente.length, 2);
  const p = await seguro(await m.entrar(coordina));
  await abrirArea(p, 'comu', 'Tareas');
  const titulo = 'Preparar una visita';
  let cortes = 0, segunda, renovada;
  const lanzada = new Promise(done => { segunda = done; });
  const abrir = new Promise(done => { renovada = done; });
  await p.route('https://www.googleapis.com/drive/v3/files/**', async r => {
    const q = r.request();
    if (q.method() !== 'PATCH' || !q.postData()?.includes(clave) || cortes >= 2) return r.fallback();
    if (++cortes === 1) await lanzada;
    else { segunda(); await abrir; }
    await r.fulfill({ status: 401, headers: { 'access-control-allow-origin': '*' }, json: { error: { code: 401 } } });
  });
  const acceso = p.locator('dialog[open]:has(#leave)');
  try {
    await nuevaTarea(p, { titulo, gente, avisar: true });
    await acceso.locator('.primary').click();
    await acceso.waitFor({ state: 'detached' });
  } finally { segunda(); renovada(); }
  await p.waitForFunction(() => /Tarea asignada|Falta la carpeta|no ha permitido/.test(document.querySelector('#toast').textContent));
  assert.match(await p.textContent('#toast'), /Tarea asignada/);
  const { tareas, carpetas } = personales(d, titulo);
  assert.equal(tareas.length, 1);
  assert.equal(carpetas.length, 2);
  assert.ok(carpetas.every(f => f.limitada && f.appProperties.lista === '1'));
  assert.deepEqual(d.correos.map(c => c.para).sort(), gente.sort());
  assert.equal(await acceso.count(), 0);
  assert.equal(cortes, 2);
  sinErrores(p);
});
