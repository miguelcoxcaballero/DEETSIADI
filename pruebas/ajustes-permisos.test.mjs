// El permiso directo sobre Ajustes puede ser distinto al de la carpeta principal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { sinErrores } from './ayuda.mjs';

async function abrir(t) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, raiz = d.archivos.get(d.ids.raiz);
  const admin = raiz.permisos.find(r => r.role === 'reader').email;
  const titular = raiz.permisos.find(r => r.role === 'owner').email;
  d.dar(raiz.id, admin, 'writer');
  const ajustes = d.crear(titular, 'Ajustes', raiz.id);
  d.dar(ajustes, admin, 'writer');
  const internos = d.crear(titular, 'Archivos internos', ajustes, { appProperties: { intranetData: 'v1' } });
  d.dar(internos, admin, 'writer');
  const p = await m.entrar(admin);
  await p.click('#account');
  await p.fill('#brandName', 'Nombre en edición');
  const versiones = () => [...d.archivos.values()].filter(f => f.name.startsWith('ajustes-')).length;
  return { p, m, d, admin, raiz, ajustes, internos, versiones };
}

async function fin(p) {
  await p.waitForFunction(() => !document.querySelector('#settings')?.open ||
    !document.querySelector('#saveSettings').disabled ||
    document.querySelector('#settingsStatus')?.textContent === 'Cambios guardados');
}

test('para guardar la portada hay que conservar la edición en la carpeta principal', { skip: !hayFuente }, async t => {
  const { p, d, admin, raiz, versiones } = await abrir(t);
  d.dar(raiz.id, admin, 'reader');
  await p.click('#saveSettings');
  await fin(p);
  assert.equal(versiones(), 0);
  assert.match(await p.innerText('#settingsStatus'), /permiso.*carpeta principal/i);
  assert.equal(await p.inputValue('#brandName'), 'Nombre en edición');
  d.dar(raiz.id, admin, 'writer');
  await p.click('#saveSettings:enabled');
  await p.waitForSelector('#settingsStatus:has-text("Cambios guardados")');
  assert.equal(versiones(), 1);
  sinErrores(p);
});

async function guardarHastaSubir(p) {
  await p.evaluate(() => {
    const enviar = window.fetch;
    window.fetch = async (...args) => {
      if (args[1]?.method === 'POST' && String(args[0]).includes('uploadType=multipart')) {
        window.fetch = enviar;
        const respuesta = await enviar(...args);
        await new Promise(resolve => { window.finSubida = resolve; });
        return respuesta;
      }
      return enviar(...args);
    };
  });
  await p.click('#saveSettings:enabled');
  await p.waitForFunction(() => !!window.finSubida);
}

for (const cambio of ['perder la edición principal', 'mover Ajustes', 'mover Archivos internos']) {
  test('al ' + cambio + ' durante la subida de un fondo no se publica la nueva portada', { skip: !hayFuente }, async t => {
    const { p, d, admin, raiz, ajustes, internos, versiones } = await abrir(t);
    const fondo = '<svg xmlns="http://www.w3.org/2000/svg" width="72" height="48"><rect width="72" height="48"/></svg>';
    await p.setInputFiles('#coverFile', { name: 'Fondo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(fondo) });
    await guardarHastaSubir(p);
    if (cambio === 'perder la edición principal') d.dar(raiz.id, admin, 'reader');
    else {
      const carpeta = d.archivos.get(cambio === 'mover Ajustes' ? ajustes : internos);
      carpeta.parents = [d.ids.curso];
      d.tocar(carpeta);
    }
    await p.evaluate(() => window.finSubida());
    await fin(p);
    assert.equal(versiones(), 0);
    assert.match(await p.innerText('#settingsStatus'), /permiso|carpeta/i);
    assert.equal(await p.inputValue('#brandName'), 'Nombre en edición');
    sinErrores(p);
  });
}

async function abrirArea(t) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, raiz = d.archivos.get(d.ids.raiz);
  const admin = d.archivos.get(d.ids.comu).permisos.find(r => r.role === 'writer').email;
  const archivos = () => [...d.archivos.values()];
  const interna = archivos().find(f => f.parents.includes(raiz.id) && f.appProperties.intranetData === 'v1');
  d.dar(raiz.id, admin, 'writer');
  d.dar(interna.id, admin, 'writer');
  const versiones = () => archivos().filter(f => f.name.startsWith('subgrupos-')).length;
  const p = await m.entrar(admin);
  await p.click('.tile[data-area=comu]');
  await p.click('#editGroup');
  await p.fill('#groupName', 'Difusión');
  return { p, d, admin, raiz, versiones };
}

test('la edición directa en Archivos internos no permite renombrar un área tras perder la edición general', { skip: !hayFuente }, async t => {
  const { p, d, admin, raiz, versiones } = await abrirArea(t);
  const inicial = versiones();
  await p.evaluate(id => {
    const original = window.fetch;
    window.fetch = async (...args) => {
      const consulta = new URL(args[0], location.href).searchParams.get('q');
      if (consulta?.includes("'" + id + "' in parents")) {
        window.fetch = original;
        const respuesta = await original(...args);
        await new Promise(resolve => { window.seguirArea = resolve; });
        return respuesta;
      }
      return original(...args);
    };
  }, d.ids.curso);
  await p.click('#saveSettings:enabled');
  await p.waitForFunction(() => !!window.seguirArea);
  d.dar(raiz.id, admin, 'reader');
  await p.evaluate(() => window.seguirArea());
  await fin(p);
  assert.equal(versiones(), inicial);
  assert.match(await p.innerText('#settingsStatus'), /permiso/i);
  assert.equal(await p.inputValue('#groupName'), 'Difusión');
  sinErrores(p);
});

async function retenerLista(p, prefijo) {
  await p.evaluate(prefijo => {
    const original = window.fetch;
    window.fetch = async (...args) => {
      const consulta = new URL(args[0], location.href).searchParams.get('q');
      if (consulta?.includes("name contains '" + prefijo + "'")) {
        window.fetch = original;
        const respuesta = await original(...args);
        await new Promise(resolve => { window.finConsulta = resolve; });
        return respuesta;
      }
      return original(...args);
    };
  }, prefijo);
}

for (const cambio of ['perder la edición principal', 'mover Ajustes', 'mover Archivos internos']) {
  test('al ' + cambio + ' durante la lectura de versiones no se publica el nombre de la intranet', { skip: !hayFuente }, async t => {
    const { p, d, admin, raiz, ajustes, internos, versiones } = await abrir(t);
    await retenerLista(p, 'ajustes-');
    await p.click('#saveSettings:enabled');
    await p.waitForFunction(() => !!window.finConsulta);
    if (cambio === 'perder la edición principal') d.dar(raiz.id, admin, 'reader');
    else {
      const carpeta = d.archivos.get(cambio === 'mover Ajustes' ? ajustes : internos);
      carpeta.parents = [d.ids.curso];
      d.tocar(carpeta);
    }
    await p.evaluate(() => window.finConsulta());
    await fin(p);
    assert.equal(versiones(), 0);
    assert.match(await p.innerText('#settingsStatus'), /permiso|carpeta/i);
    assert.equal(await p.inputValue('#brandName'), 'Nombre en edición');
    sinErrores(p);
  });
}

test('mover Archivos internos al confirmar la retirada de un área no desvía el catálogo', { skip: !hayFuente }, async t => {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, raiz = d.archivos.get(d.ids.raiz);
  const admin = d.archivos.get(d.ids.comu).permisos.find(r => r.role === 'writer').email;
  const archivos = () => [...d.archivos.values()];
  const interna = archivos().find(f => f.parents.includes(raiz.id) && f.appProperties.intranetData === 'v1');
  d.dar(raiz.id, admin, 'writer');
  d.dar(interna.id, admin, 'writer');
  const versiones = () => archivos().filter(f => f.name.startsWith('subgrupos-')).length;
  const p = await m.entrar(admin);
  await p.click('button[data-configure=comu]');
  await p.click('#removeGroup');
  const antes = versiones();
  const deslizar = p.locator('#actionBody [role=slider]');
  await deslizar.press('End');
  await retenerLista(p, 'subgrupos-');
  await deslizar.press('Enter');
  await p.waitForFunction(() => !!window.finConsulta);
  interna.parents = [d.ids.curso];
  d.tocar(interna);
  await p.evaluate(() => window.finConsulta());
  await p.waitForFunction(() => !document.querySelector('#actionBody').inert);
  assert.equal(versiones(), antes);
  assert.match(await p.innerText('#actionError'), /carpeta/i);
  assert.equal(await p.isVisible('#groupAction'), true);
  sinErrores(p);
});

test('un cambio de nombre sin adjuntos conserva la versión guardada mientras se leía la lista', { skip: !hayFuente }, async t => {
  const { p, m, admin, versiones } = await abrir(t);
  const q = await m.entrar(admin);
  await q.click('#account');
  await q.fill('#brandName', 'Nombre del otro dispositivo');
  await retenerLista(p, 'ajustes-');
  await p.click('#saveSettings:enabled');
  await p.waitForFunction(() => !!window.finConsulta);
  try {
    await q.click('#saveSettings:enabled');
    await fin(q);
    assert.match(await q.innerText('#settingsStatus'), /Cambios guardados/);
  } finally { await p.evaluate(() => window.finConsulta()); }
  await fin(p);
  assert.equal(versiones(), 1);
  assert.match(await p.innerText('#settingsStatus'), /Otra persona ha guardado cambios/);
  assert.equal(await p.inputValue('#brandName'), 'Nombre en edición');
  sinErrores(p);
  sinErrores(q);
});

for (const cambio of ['sin cambios', 'carpeta movida', 'curso movido', 'otro nombre', 'nombre ocupado', 'sin edición general', 'nombre ya aplicado']) {
  test('renombrar la carpeta del área después de subir el catálogo (' + cambio + ')', { skip: !hayFuente }, async t => {
    const { p, d, admin, raiz, versiones } = await abrirArea(t);
    const carpeta = d.archivos.get(d.ids.comu), inicial = versiones();
    carpeta.app.add(admin); // La aplicación sí puede editar la carpeta original.
    const anterior = carpeta.name, titular = raiz.permisos.find(r => r.role === 'owner').email;
    await guardarHastaSubir(p);
    try {
      if (cambio === 'carpeta movida') { carpeta.parents = [raiz.id]; d.tocar(carpeta); }
      if (cambio === 'curso movido') {
        const curso = d.archivos.get(d.ids.curso);
        curso.parents = [d.crear(titular, 'Otro destino', null)];
        d.tocar(curso);
      }
      if (cambio === 'otro nombre') { carpeta.name = 'Desde Drive'; d.tocar(carpeta); }
      if (cambio === 'nombre ocupado') d.crear(titular, 'Difusión', d.ids.curso);
      if (cambio === 'sin edición general') d.dar(raiz.id, admin, 'reader');
      if (cambio === 'nombre ya aplicado') { carpeta.name = 'Difusión'; d.tocar(carpeta); }
    } finally { await p.evaluate(() => window.finSubida()); }
    await fin(p);
    assert.equal(versiones(), inicial + 1);
    const esperado = cambio === 'sin cambios' || cambio === 'nombre ya aplicado' ? 'Difusión'
      : cambio === 'otro nombre' ? 'Desde Drive' : anterior;
    assert.equal(d.archivos.get(carpeta.id).name, esperado);
    const acciones = d.registro.filter(r => r.method === 'PATCH' && r.ruta === '/files/' + carpeta.id);
    assert.equal(acciones.length, cambio === 'sin cambios' ? 1 : 0);
    sinErrores(p);
  });
}
