// El proveedor de acceso y Drive son locales. Ninguna prueba utiliza cuentas reales.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { sinErrores, abrirArea, aviso } from './ayuda.mjs';

const cliente = 'https://accounts.google.com/gsi/client';
const lista = 'main:not(.loading) .tile[data-area=comu]';
async function preparar(t) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, raiz = d.archivos.get(d.ids.raiz);
  const usuario = raiz.permisos.find(x => x.role === 'reader').email;
  return { m, d, usuario, raiz };
}

async function retener(p, url) {
  const { promise, resolve } = Promise.withResolvers();
  await p.route(url, r => { resolve(r); }, { times: 1 });
  return { pendiente: promise };
}

async function recargar(p, raiz) {
  await Promise.all([
    p.waitForResponse(r => r.url().includes('/oauth2/v3/userinfo') && r.ok()),
    p.waitForResponse(r => new URL(r.url()).pathname.endsWith('/' + raiz.id) && r.ok()),
    p.reload({ waitUntil: 'domcontentloaded' })
  ]);
}

test('si el cliente de Google no termina de cargar, se puede reintentar sin recargar la página', { skip: !hayFuente }, async t => {
  const { m, usuario } = await preparar(t);
  const ctx = await m.navegador.newContext({ viewport: { width: 375, height: 667 } });
  await m.drive.conectar(ctx, () => ({ email: usuario }));
  const p = await ctx.newPage(), errores = [];
  p.on('pageerror', e => errores.push(e.message));
  const { pendiente } = await retener(p, cliente);
  await p.goto(m.web);
  await p.fill('#clave', 'prueba');
  await p.press('#clave', 'Enter');
  const primera = await pendiente;
  await p.waitForSelector('#googleLogin:enabled', { timeout: 17500 });
  assert.match(await p.textContent('#aviso'), /reintentar/);
  assert.equal(await p.locator('#sidebar').count(), 0);
  await primera.abort('failed');
  await p.click('#googleLogin');
  await p.waitForSelector('#googleLogin:enabled');
  assert.equal(await p.textContent('#aviso'), '');
  await p.click('#googleLogin');
  await p.waitForSelector(lista);
  assert.deepEqual(errores, []);
});

for (const quitar of [false, true]) {
  const detalle = quitar ? 'y bloquea la cuenta si se ha retirado el permiso' : 'y conserva la sesión autorizada';
  test('tras fallar Google, reintentar comprueba de nuevo la carpeta ' + detalle, { skip: !hayFuente }, async t => {
    const { m, usuario, d, raiz } = await preparar(t);
    const p = await m.entrar(usuario);
    const { pendiente } = await retener(p, cliente);
    await recargar(p, raiz);
    await (await pendiente).abort('failed');
    await p.waitForSelector('#googleLogin:enabled');
    assert.match(await p.textContent('#aviso'), /reintentar/);
    const antes = d.registro.length;
    if (quitar) {
      raiz.permisos = raiz.permisos.filter(x => x.email !== usuario);
      d.tocar(raiz);
    }
    await p.click('#googleLogin');
    await p.waitForSelector('#clave,' + lista, { timeout: 9000 });
    const nuevo = d.registro.slice(antes);
    assert.ok(nuevo.some(x => x.ruta.endsWith('/userinfo')), 'no se comprobó la cuenta');
    assert.ok(nuevo.some(x => x.ruta === '/files/' + raiz.id), 'no se comprobó el acceso a la carpeta');
    assert.equal(await p.isVisible('#clave'), quitar);
    assert.equal(await p.isVisible(lista), !quitar);
    assert.equal(await p.evaluate(() => sessionStorage.getItem('dele:recarga:1')), null);
    assert.ok(nuevo.every(x => x.method === 'GET'));
    sinErrores(p);
  });
}

test('una comprobación que se queda esperando tampoco bloquea la recarga ni deshace el reintento', { skip: !hayFuente }, async t => {
  const { m, usuario } = await preparar(t);
  const p = await m.entrar(usuario);
  const { pendiente } = await retener(p, '**/oauth2/v3/userinfo*');
  await p.reload({ waitUntil: 'domcontentloaded' });
  const primera = await pendiente;
  await p.waitForSelector('#googleLogin:enabled', { timeout: 17500 });
  assert.match(await p.textContent('#aviso'), /reintentar/);
  assert.equal(await p.locator('#sidebar').count(), 0);
  await p.click('#googleLogin');
  await p.waitForSelector(lista);
  await primera.fulfill({ status: 403, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{}' });
  await p.click(lista);
  await p.waitForSelector('#classHead [data-tab=Tareas]');
  assert.equal(await p.locator('#clave').count(), 0);
  assert.equal(await p.evaluate(() => sessionStorage.getItem('dele:recarga:1')), null);
  sinErrores(p);
});

for (const [titulo, origen, status, reason] of [
  ['la cuenta no responde', 'identidad', 503],
  ['Drive limita las consultas a la carpeta', 'raiz', 403, 'userRateLimitExceeded'],
  ['el perfil de Drive no está disponible', 'perfil', 503],
  ['se pierde la conexión al comprobar la cuenta', 'red', 0]
]) {
  test('recargar si ' + titulo + ' permite reintentar sin repetir la contraseña', { skip: !hayFuente }, async t => {
    const { m, usuario, d, raiz } = await preparar(t);
    const p = await m.entrar(usuario);
    const destino = { identidad: '/oauth2/v3/userinfo', raiz: '/files/' + raiz.id, perfil: '/about' }[origen];
    if (destino) {
      d.fallos.push({ cuando: r => r.ruta === destino, status, reason, veces: 4 });
    } else {
      await p.addInitScript(() => {
        const recibir = window.fetch;
        window.fetch = (...args) => String(args[0]).includes('/oauth2/v3/userinfo')
          ? Promise.reject(new TypeError('Sin red'))
          : recibir(...args);
        window.conectar = () => { window.fetch = recibir; };
      });
    }
    await p.reload({ waitUntil: 'domcontentloaded' });
    await p.waitForSelector('#googleLogin:enabled, #clave', { timeout: 17500 });
    assert.equal(await p.isVisible('#clave'), false);
    assert.equal(await p.locator('#sidebar').count(), 0);
    assert.match(await p.textContent('#aviso'), /reintentar/);
    const desde = d.registro.length;
    d.fallos = [];
    if (!destino) await p.evaluate(() => window.conectar());
    await p.click('#googleLogin');
    await p.waitForSelector(lista);
    const nuevo = d.registro.slice(desde);
    for (const ruta of ['/oauth2/v3/userinfo', '/about', '/files/' + raiz.id])
      assert.ok(nuevo.some(x => x.ruta === ruta), 'faltó la comprobación de ' + ruta);
    assert.ok(nuevo.every(x => x.method === 'GET'));
    assert.equal(await p.evaluate(() => sessionStorage.getItem('dele:recarga:1')), null);
    sinErrores(p);
  });
}

test('un fallo aislado en la consulta de cuenta se resuelve en la misma recarga', { skip: !hayFuente }, async t => {
  const { m, usuario, d } = await preparar(t);
  const p = await m.entrar(usuario);
  const desde = d.registro.length;
  d.fallos.push({ cuando: x => x.ruta.endsWith('/userinfo'), status: 503, veces: 1 });
  await p.reload({ waitUntil: 'domcontentloaded' });
  await p.waitForSelector('#clave, ' + lista, { timeout: 12500 });
  assert.equal(await p.isVisible(lista), true);
  assert.equal(d.registro.slice(desde).filter(x => x.ruta.endsWith('/userinfo')).length, 2);
  assert.equal(await p.evaluate(() => sessionStorage.getItem('dele:recarga:1')), null);
  sinErrores(p);
});

for (const status of [401, 403]) {
  test('una negativa de Drive (' + status + ') cierra el acceso en vez de ofrecer un reintento', { skip: !hayFuente }, async t => {
    const { m, usuario, d, raiz } = await preparar(t);
    const p = await m.entrar(usuario);
    d.fallos.push({ cuando: r => r.ruta === '/files/' + raiz.id, reason: 'insufficientPermissions', status, veces: 1 });
    await p.reload({ waitUntil: 'domcontentloaded' });
    await p.waitForSelector('#clave, #googleLogin:enabled, ' + lista, { timeout: 17500 });
    assert.equal(await p.isVisible('#clave'), true);
    assert.equal(await p.locator('#sidebar').count(), 0);
    assert.equal(await p.evaluate(() => sessionStorage.getItem('dele:recarga:1')), null);
    sinErrores(p);
  });
}

async function devolverRespuesta(p, peticion, cuenta) {
  await Promise.all([
    p.waitForResponse(r => r.url() === peticion.request().url() && r.ok()),
    peticion.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' },
      json: { sub: cuenta.id, email: cuenta.email, email_verified: true } })
  ]);
  await p.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(() => ok()))));
}

test('al entrar, si se atasca la verificación se puede elegir otra cuenta y la respuesta antigua no la sustituye', { skip: !hayFuente }, async t => {
  const { m, d, usuario, raiz } = await preparar(t);
  const otra = raiz.permisos.find(x => x.role === 'owner').email;
  const ctx = await m.navegador.newContext();
  let elegida = usuario;
  await d.conectar(ctx, () => ({ email: elegida }));
  const p = await ctx.newPage();
  const { pendiente } = await retener(p, '**/oauth2/v3/userinfo*');
  await p.goto(m.web);
  await p.fill('#clave', 'prueba');
  await p.press('#clave', 'Enter');
  await p.click('#googleLogin');
  const primera = await pendiente;
  await p.waitForSelector('#googleLogin:enabled', { timeout: 17500 });
  assert.equal(await p.locator('#sidebar').count(), 0);
  assert.match(await p.textContent('#aviso'), /intentarlo/);
  elegida = otra;
  await p.click('#googleLogin');
  await p.waitForSelector(lista);
  await devolverRespuesta(p, primera, d.cuentas.get(usuario));
  const antes = d.registro.length;
  const siguiente = p.waitForResponse(r => new URL(r.url()).pathname.endsWith('/' + raiz.id) && r.ok());
  await p.evaluate(() => window.dispatchEvent(new Event('focus')));
  await siguiente;
  assert.ok(d.registro.slice(antes).every(x => x.email === otra));
});

test('la renovación que se queda a medias se puede repetir sin cerrar el área', { skip: !hayFuente }, async t => {
  const { m, d, usuario, raiz } = await preparar(t);
  const p = await m.entrar(usuario);
  await abrirArea(p, 'comu', 'Tareas');
  const enlace = p.url();
  d.fallos.push({ cuando: r => r.ruta === '/files/' + raiz.id, reason: 'authError', status: 401, veces: 1 });
  await p.evaluate(() => window.dispatchEvent(new Event('focus')));
  const boton = 'dialog[open]:has(#leave) .primary';
  const { pendiente } = await retener(p, '**/oauth2/v3/userinfo*');
  await p.click(boton);
  const primera = await pendiente;
  await p.waitForSelector(boton + ':enabled', { timeout: 17500 });
  await p.click(boton);
  await p.waitForSelector(boton, { state: 'hidden' });
  await devolverRespuesta(p, primera, d.cuentas.get(usuario));
  assert.equal(p.url(), enlace);
  assert.equal(await p.locator('#clave').count(), 0);
  assert.ok(await p.isVisible('#classHead [data-tab=Tareas]'));
  sinErrores(p);
});

test('cancelar la gestión de permisos también descarta la comprobación de cuenta en curso', { skip: !hayFuente }, async t => {
  const { m, d, raiz } = await preparar(t);
  const responsable = raiz.permisos.find(x => x.role === 'owner').email;
  const nueva = [...d.cuentas.keys()].find(email => !d.rol(raiz, email));
  const p = await m.entrar(responsable);
  await abrirArea(p, 'depo', 'Personas');
  await p.waitForSelector('[data-pick-all]');
  const invitar = async () => {
    await p.click('[data-people=invite]:not([data-leader="1"])');
    await p.fill('#invitePanel .chips input', nueva);
    await p.press('#invitePanel .chips input', 'Enter');
    await p.click('#invitePanel [type=submit]');
  };
  await invitar();
  const { pendiente } = await retener(p, '**/oauth2/v3/userinfo*');
  await p.click('#manageAccess .primary');
  const primera = await pendiente;
  await p.click('#manageAccess [data-cancel]');
  await aviso(p, 'Sin ese permiso');
  await devolverRespuesta(p, primera, d.cuentas.get(responsable));
  await invitar();
  await p.waitForSelector('#manageAccess[open]', { timeout: 5500 });
  assert.equal(d.rol(raiz, nueva), undefined);
  assert.equal(d.rol(d.archivos.get(d.ids.depo), nueva), undefined);
  await p.click('#manageAccess [data-cancel]');
  sinErrores(p);
});
