// Cortes sobre el reparto real, con los permisos, cuentas y avisos del Drive de prueba.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, abrirTarea, aviso, nuevaTarea, personales, seguro, sinErrores } from './ayuda.mjs';

async function escenario(t) {
  const m = await montar();
  t.after(() => m.cerrar());
  const { drive } = m;
  const area = drive.archivos.get(drive.ids.comu);
  const coordina = area.permisos.find(p => p.role === 'writer').email;
  const persona = [...drive.efectivos(area)].find(([, p]) => p.role === 'reader')[0];
  const titulo = 'Preparar una visita';
  const p = await seguro(await m.entrar(coordina));
  await abrirArea(p, 'comu', 'Tareas');
  const repartir = (avisar, privada = true) => nuevaTarea(p, { titulo, gente: [persona], privada, avisar });
  const revisar = (avisar, privada = true) => {
    const { tareas, carpetas } = personales(drive, titulo);
    assert.equal(tareas.length, 1);
    assert.equal(carpetas.length, 1);
    assert.equal(carpetas[0].limitada, privada);
    assert.equal(carpetas[0].appProperties.lista, '1');
    assert.equal(drive.rol(carpetas[0], persona), 'writer');
    assert.deepEqual(drive.correos.map(c => c.para), avisar ? [persona] : []);
  };
  return { m, drive, coordina, titulo, p, repartir, revisar };
}

const limitar = r => r.method === 'PATCH' && r.body?.includes('inheritedPermissionsDisabled');
const marcar = r => r.method === 'PATCH' && r.body?.includes('"lista":"1"');

for (const [fase, cuando, privada] of [
  ['al restringir la carpeta', limitar, true],
  ['al finalizar la carpeta privada', marcar, true],
  ['al finalizar la carpeta sin restricción', marcar, false]
]) test('caducidad ' + fase + ' no pierde el reparto ni duplica el aviso', { skip: !hayFuente }, async t => {
  const { drive, p, repartir, revisar } = await escenario(t);
  drive.fallos.push({ cuando, status: 401, reason: 'authError', veces: 1 });
  await repartir(true, privada);
  const renovar = p.locator('dialog[open]:has(#leave) .primary');
  await renovar.waitFor();
  await p.waitForSelector('#task .notice-bar .spinner', { state: 'hidden' });
  await renovar.click();
  await aviso(p, 'Tarea asignada', 8000);
  revisar(true, privada);
  sinErrores(p);
});

for (const avisar of [false, true]) test('reabrir y reintentar respeta el envío de avisos ' + (avisar ? 'activado' : 'desactivado'), { skip: !hayFuente }, async t => {
  const { m, drive, coordina, titulo, p, repartir, revisar } = await escenario(t);
  drive.fallos.push({ cuando: limitar, status: 403, reason: 'insufficientFilePermissions', veces: 1 });
  await repartir(avisar);
  await aviso(p, 'no ha permitido');
  assert.equal(drive.correos.length, 0);
  await p.close();
  const otra = await seguro(await m.entrar(coordina));
  await abrirArea(otra, 'comu', 'Tareas');
  await abrirTarea(otra, titulo);
  await otra.click('[data-task-tab=work]');
  await otra.click('[data-prepare]:has-text("Reintentar")');
  await aviso(otra, 'Tarea asignada');
  revisar(avisar);
  sinErrores(otra);
});

// El aviso de error pertenece al reparto anterior. Mientras tanto se puede haber
// recibido otra versión, con una lista diferente y otra preferencia de avisos.
test('Reintentar no reutiliza la autorización de avisos con otra persona', { skip: !hayFuente }, async t => {
  const { drive, titulo, p, repartir } = await escenario(t);
  drive.fallos.push({ cuando: limitar, status: 403, reason: 'insufficientFilePermissions', veces: 1 });
  await repartir(true);
  await aviso(p, 'no ha permitido');
  const { tareas: [carpeta], carpetas: [primera] } = personales(drive, titulo);
  const post = drive.archivos.get(carpeta.appProperties.post);
  const persona = primera.appProperties.persona;
  const area = drive.archivos.get(drive.ids.comu);
  const otra = [...drive.efectivos(area)].find(([e, r]) => r.role === 'reader' && e !== persona)[0];
  post.contenido = Buffer.from(post.contenido.toString().replace(titulo, 'Visita de tarde').replace(persona, otra));
  drive.tocar(post);
  carpeta.appProperties.avisar = '0';
  drive.tocar(carpeta);
  await p.evaluate(() => window.dispatchEvent(new Event('focus')));
  await p.waitForSelector('#task :is(h1,h2):text-is("Visita de tarde")');
  const inicio = drive.registro.length;
  await p.click('#toast button:has-text("Reintentar")');
  await p.waitForFunction(() => /Tarea asignada|ha cambiado|Falta la carpeta/.test(document.querySelector('#toast').textContent));
  assert.equal(drive.correos.length, 0);
  assert.equal(carpeta.appProperties.avisar, '0');
  assert.equal(drive.registro.slice(inicio).filter(r => r.method !== 'GET').length, 0);
  assert.match(await p.textContent('#toast'), /ha cambiado/);
  sinErrores(p);
});

for (const avisar of [true, false]) test('el aviso del reparto vigente conserva la opción de avisar ' + (avisar ? 'activa' : 'inactiva'), { skip: !hayFuente }, async t => {
  const { drive, p, repartir, revisar } = await escenario(t);
  drive.fallos.push({ cuando: limitar, status: 403, reason: 'insufficientFilePermissions', veces: 1 });
  await repartir(avisar);
  await aviso(p, 'no ha permitido');
  await p.click('#toast button:has-text("Reintentar")');
  await aviso(p, 'Tarea asignada');
  revisar(avisar);
  sinErrores(p);
});
