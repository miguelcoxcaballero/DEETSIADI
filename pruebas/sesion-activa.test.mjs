// Cambios legítimos de permisos en sesiones abiertas. No se conectan cuentas reales.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, crear, seguro, sinErrores } from './ayuda.mjs';

async function escenario(t) {
  const m = await montar();
  t.after(() => m.cerrar());
  const { drive } = m;
  const raiz = drive.archivos.get(drive.ids.raiz);
  const area = drive.archivos.get(drive.ids.comu);
  const coordina = area.permisos.find(p => p.role === 'writer').email;
  const lector = raiz.permisos.find(p => p.role === 'reader' && p.email !== coordina).email;
  const retirar = (carpeta, email) => {
    carpeta.permisos = carpeta.permisos.filter(p => p.email !== email);
    drive.tocar(carpeta);
  };
  return { m, drive, raiz, area, lector, coordina, retirar };
}

const enfocar = p => p.evaluate(() => window.dispatchEvent(new Event('focus')));

async function comprobarBloqueo(p) {
  await enfocar(p);
  await p.waitForSelector('#clave', { timeout: 5000 });
  assert.equal(await p.locator('#sidebar').count(), 0);
  assert.equal(await p.evaluate(() => sessionStorage.length), 0);
  sinErrores(p);
}

test('revocar la carpeta principal bloquea la sesión al volver a la pestaña', { skip: !hayFuente }, async t => {
  const { m, raiz, lector, retirar } = await escenario(t);
  const p = await seguro(await m.entrar(lector));
  await abrirArea(p, 'comu', 'Tareas');
  retirar(raiz, lector);
  await comprobarBloqueo(p);
});

test('una retirada confirmada también se detecta con un formulario abierto', { skip: !hayFuente }, async t => {
  const { m, raiz, coordina, retirar } = await escenario(t);
  const p = await seguro(await m.entrar(coordina));
  await abrirArea(p, 'comu', 'Tareas');
  await crear(p);
  await p.click('#composer [data-new=Tarea]');
  await p.fill('#entry [name=title]', 'Borrador');
  retirar(raiz, coordina);
  await comprobarBloqueo(p);
});

test('una denegación de la carpeta principal se confirma antes de salir', { skip: !hayFuente }, async t => {
  const { m, drive, raiz, lector } = await escenario(t);
  const p = await seguro(await m.entrar(lector));
  await abrirArea(p, 'comu', 'Tareas');
  const fallo = {
    cuando: r => r.method === 'GET' && r.ruta === '/files/' + raiz.id,
    status: 403, reason: 'insufficientFilePermissions', veces: 2
  };
  drive.fallos.push(fallo);
  await comprobarBloqueo(p);
  assert.equal(fallo.veces, 0);
});

test('un fallo de red al comprobar el acceso conserva el formulario y su texto', { skip: !hayFuente }, async t => {
  const { m, drive, raiz, coordina } = await escenario(t);
  const p = await seguro(await m.entrar(coordina));
  await abrirArea(p, 'comu', 'Tareas');
  await crear(p);
  await p.click('#composer [data-new=Tarea]');
  const title = p.locator('#entry [name=title]');
  await title.fill('Pendiente de revisar');
  drive.fallos.push({
    cuando: r => r.method === 'GET' && r.ruta === '/files/' + raiz.id,
    status: 503, reason: 'backendError', veces: 1
  });
  const recuperar = p.waitForResponse(r => r.status() === 200 && new URL(r.url()).pathname.endsWith('/' + raiz.id), { timeout: 5000 });
  await enfocar(p);
  await recuperar;
  assert.ok(await title.isVisible());
  assert.equal(await title.inputValue(), 'Pendiente de revisar');
  assert.ok(await title.evaluate(e => document.activeElement === e));
  sinErrores(p);
});

test('una respuesta aislada de carpeta no disponible conserva la sesión', { skip: !hayFuente }, async t => {
  const { m, drive, raiz, lector } = await escenario(t);
  const p = await seguro(await m.entrar(lector));
  await abrirArea(p, 'comu', 'Tareas');
  drive.fallos.push({
    cuando: r => r.method === 'GET' && r.ruta === '/files/' + raiz.id,
    status: 404, reason: 'notFound', veces: 1
  });
  const fallo = p.waitForResponse(r => r.status() === 404);
  await enfocar(p);
  await fallo;
  const recuperada = p.waitForResponse(r => r.status() === 200 && new URL(r.url()).pathname.endsWith('/' + raiz.id));
  await enfocar(p);
  await recuperada;
  assert.ok(await p.isVisible('#classHead [data-tab="Tareas"]'));
  sinErrores(p);
});

test('perder edición en un área no cierra el acceso de lectura', { skip: !hayFuente }, async t => {
  const { m, area, coordina, retirar } = await escenario(t);
  const p = await seguro(await m.entrar(coordina));
  await abrirArea(p, 'comu', 'Tareas');
  await p.waitForSelector('.createPill');
  retirar(area, coordina);
  await enfocar(p);
  await p.waitForSelector('.createPill', { state: 'hidden' });
  assert.ok(await p.isVisible('#classHead [data-tab="Tareas"]'));
  sinErrores(p);
});

test('un usuario nuevo en un equipo compartido no hereda la petición de gestión de Drive', { skip: !hayFuente }, async t => {
  const { m, drive, lector } = await escenario(t);
  const storageState = { cookies: [], origins: [{ origin: new URL(m.web).origin,
    localStorage: [{ name: 'dele:gestion:1', value: '1' }] }] };
  const p = await seguro(await m.entrar(lector, { storageState }));
  const scopes = [...drive.fichas.values()].find(f => f.email === lector).scopes;
  assert.ok(scopes.some(s => s.endsWith('/drive.readonly')));
  assert.ok(!scopes.some(s => s.endsWith('/drive')), 'La gestión debe solicitarse al gestionar, no por usar el mismo navegador');
  sinErrores(p);
});
