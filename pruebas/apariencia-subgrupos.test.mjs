// Las imágenes de prueba se generan en una pestaña local y los permisos son del Drive simulado.
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, sinErrores } from './ayuda.mjs';

const nombre = 'Equipo de vídeo';
const inicial = '#147052';
const cambio = '#5268a1';

async function escenario(t, { roto = false, sinArchivo = false, movil = false, sinLectura = false } = {}) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, padre = d.archivos.get(d.ids.comu);
  const titular = padre.permisos.find(r => r.role === 'owner').email;
  const [local, otra] = [...d.efectivos(padre)].filter(([, r]) => r.role === 'reader').map(([email]) => email);
  const id = 'sub-' + randomUUID();
  const sub = d.crear(titular, nombre, padre.id, { appProperties: { subgroupId: id } });
  for (const seccion of ['Publicaciones', 'Tareas', 'Calendario']) d.crear(titular, seccion, sub);
  d.dar(sub, local, 'writer');
  assert.equal(d.rol(padre, local), 'reader');
  const datos = { id, color: inicial, photo: '' };
  let anterior, internos;
  if (!sinArchivo) {
    internos = d.crear(titular, 'Archivos internos', sub, { appProperties: { intranetData: 'v1' } });
    anterior = d.archivos.get(d.crear(titular, 'Apariencia del subgrupo.json', internos, {
      appProperties: { childStyle: '1' }, app: new Set([local]),
      mimeType: 'application/json', contenido: Buffer.from(roto ? '{' : JSON.stringify(datos))
    }));
  }
  const abrir = async cuenta => {
    const p = await m.entrar(cuenta, movil ? { ancho: 390, alto: 844, movil } : {});
    await abrirArea(p, 'comu', 'Subgrupos');
    await p.click('.tile:has-text("' + nombre + '")');
    await p.waitForSelector('header.banner h1:has-text("' + nombre + '")');
    return p;
  };
  if (sinLectura) d.fallos.push({ cuando: r => r.method === 'GET' && r.ruta === '/files/' + anterior.id, status: 403, veces: 50 });
  const p = await abrir(local);
  await p.click('#editGroup');
  const versiones = () => [...d.archivos.values()].filter(f => f.appProperties?.childStyle === '1');
  return { m, d, p, abrir, local, otra, sub, id, datos, anterior, versiones, internos };
}

async function cambiarIcono(p) {
  const imagen = await p.evaluate(() => {
    const lienzo = document.createElement('canvas');
    lienzo.width = lienzo.height = 32;
    const c = lienzo.getContext('2d');
    c.fillStyle = '#e59910';
    c.fillRect(0, 0, 32, 32);
    return lienzo.toDataURL().split(',')[1];
  });
  await p.setInputFiles('#mascotFile', { name: 'sol.png', mimeType: 'image/png', buffer: Buffer.from(imagen, 'base64') });
  await p.waitForSelector('#resetMascot:visible');
  return 'data:image/png;base64,' + imagen;
}
async function guardar(p) {
  await p.click('#saveSettings:enabled');
  await p.waitForFunction(() => !document.querySelector('#settings').open || !document.querySelector('#saveSettings').disabled);
  return p.locator('#settings').evaluate(el => el.open ? el.querySelector('#settingsStatus').textContent : '');
}

test('la coordinación del subgrupo puede subir su icono y cambiar el color dos veces desde el móvil', { skip: !hayFuente }, async t => {
  const { p, d, abrir, otra, id, versiones, sub } = await escenario(t, { sinArchivo: true, movil: true });
  await cambiarIcono(p);
  await p.fill('#groupColor', cambio);
  assert.equal(await guardar(p), '');
  const [archivo] = versiones();
  assert.ok(d.archivos.get(archivo.parents[0]).parents.includes(sub));
  const compartido = JSON.parse(archivo.contenido);
  assert.equal(compartido.id, id);
  assert.match(compartido.photo, /^data:image\/(png|webp|jpeg);base64,/);
  assert.equal(compartido.color, cambio);
  await p.click('#editGroup');
  await p.fill('#groupColor', inicial);
  assert.equal(await guardar(p), '');
  assert.equal(versiones().length, 1);
  assert.deepEqual(JSON.parse(archivo.contenido), { ...compartido, color: inicial });
  const q = await abrir(otra);
  assert.ok(await q.isHidden('#editGroup'));
  assert.ok(await q.locator('header.banner img').evaluateAll((img, icono) => img.some(n => n.src === icono), compartido.photo));
  sinErrores(p, q);
});

test('un cambio de permisos en el archivo de apariencia no descarta el nuevo icono', { skip: !hayFuente }, async t => {
  const { p, d, anterior, otra, versiones } = await escenario(t);
  assert.equal(await p.inputValue('#groupColor'), inicial);
  await cambiarIcono(p);
  d.dar(anterior.id, otra, 'reader');
  anterior.version++;
  assert.equal(await guardar(p), '');
  assert.equal(versiones().length, 1);
  const guardado = JSON.parse(anterior.contenido);
  assert.ok(guardado.photo);
  assert.equal(guardado.color, inicial);
  sinErrores(p);
});

test('otro color elegido en Drive se respeta aunque la ficha siga abierta', { skip: !hayFuente }, async t => {
  const { p, d, anterior, datos, versiones } = await escenario(t);
  await p.fill('#groupColor', cambio);
  const ajeno = { ...datos, color: '#155777' };
  anterior.contenido = Buffer.from(JSON.stringify(ajeno));
  d.tocar(anterior);
  assert.match(await guardar(p), /apariencia ha cambiado/i);
  assert.equal(await p.inputValue('#groupColor'), cambio);
  assert.equal(versiones().length, 1);
  assert.deepEqual(JSON.parse(anterior.contenido), ajeno);
  sinErrores(p);
});

test('una apariencia dañada se puede sustituir sin sobrescribir el archivo original', { skip: !hayFuente }, async t => {
  const { p, anterior, versiones, abrir, otra } = await escenario(t, { roto: true });
  await p.fill('#groupColor', cambio);
  assert.equal(await guardar(p), '');
  assert.equal(anterior.contenido.toString(), '{');
  assert.equal(versiones().length, 2);
  assert.equal(JSON.parse(versiones().at(-1).contenido).color, cambio);
  const q = await abrir(otra);
  assert.equal(await q.locator('header.banner').evaluate(el => el.style.getPropertyValue('--area').trim()), cambio);
  sinErrores(p, q);
});

test('el color pendiente no tapa una foto nueva de otra sesión', { skip: !hayFuente }, async t => {
  const { p, d, anterior, datos, versiones } = await escenario(t);
  const photo = await cambiarIcono(p);
  await p.fill('#groupColor', cambio);
  anterior.contenido = Buffer.from(JSON.stringify({ ...datos, photo }));
  d.tocar(anterior);
  assert.match(await guardar(p), /apariencia ha cambiado/i);
  assert.equal(await p.inputValue('#groupColor'), cambio);
  assert.equal(JSON.parse(anterior.contenido).photo, photo);
  assert.equal(versiones().length, 1);
  sinErrores(p);
});

test('la denegación de lectura no se trata como un archivo dañado', { skip: !hayFuente }, async t => {
  const { p, anterior, datos, versiones } = await escenario(t, { sinLectura: true });
  await p.fill('#groupColor', cambio);
  assert.match(await guardar(p), /apariencia|acceso|leer/i);
  assert.deepEqual(JSON.parse(anterior.contenido), datos);
  assert.equal(versiones().length, 1);
  sinErrores(p);
});

test('la edición directa del archivo no sustituye al permiso en el subgrupo', { skip: !hayFuente }, async t => {
  const { p, d, sub, local, anterior, datos, versiones } = await escenario(t);
  await p.fill('#groupColor', cambio);
  d.dar(anterior.id, local, 'writer');
  d.dar(sub, local, 'reader');
  assert.match(await guardar(p), /permiso/i);
  assert.deepEqual(JSON.parse(anterior.contenido), datos);
  assert.equal(versiones().length, 1);
  sinErrores(p);
});

// Las tres respuestas llegan tarde. El archivo sigue siendo editable de forma directa.
for (const caso of ['se mueve Archivos internos', 'se mueve la apariencia', 'se retira la edición del subgrupo']) {
  test('el icono no se sobrescribe si ' + caso + ' mientras se guarda', { skip: !hayFuente }, async t => {
    const { p, d, anterior, local, datos, sub, internos, versiones } = await escenario(t);
    await cambiarIcono(p);
    d.dar(internos, local, 'writer');
    d.dar(anterior.id, local, 'writer');
    const atender = d.atender.bind(d);
    let cambiado = false;
    d.atender = peticion => {
      const respuesta = atender(peticion);
      if (!cambiado && peticion.method === 'GET' && new URL(peticion.url).searchParams.get('q')?.includes('childStyle')) {
        cambiado = true;
        if (caso === 'se retira la edición del subgrupo') d.dar(sub, local, 'reader');
        else {
          const archivo = caso === 'se mueve la apariencia' ? anterior : d.archivos.get(internos);
          archivo.parents = [d.ids.comu];
          d.tocar(archivo);
        }
      }
      return respuesta;
    };
    const mensaje = await guardar(p);
    assert.ok(cambiado);
    assert.equal(d.rol(anterior, local), 'writer');
    assert.deepEqual(JSON.parse(anterior.contenido), datos);
    assert.equal(versiones().length, 1);
    assert.match(mensaje, /movido|permiso|cambiado/);
    assert.ok(await p.isVisible('#resetMascot'));
    sinErrores(p);
  });
}

for (const mover of [false, true]) {
  test('si Drive pide crear otra apariencia, ' + (mover ? 'se detecta el traslado de la carpeta' : 'se respeta la original'), { skip: !hayFuente }, async t => {
    const { p, d, anterior, local, datos, internos, versiones } = await escenario(t);
    await p.fill('#groupColor', cambio);
    d.dar(internos, local, 'writer');
    let rechazado = false;
    d.fallos.push({
      cuando: r => {
        if (r.method !== 'PATCH' || r.ruta !== '/files/' + anterior.id) return false;
        rechazado = true;
        if (mover) {
          const carpeta = d.archivos.get(internos);
          carpeta.parents = [d.ids.comu];
          d.tocar(carpeta);
        }
        return true;
      },
      status: 403, reason: 'appNotAuthorizedToFile', veces: 1
    });
    const mensaje = await guardar(p);
    assert.ok(rechazado);
    assert.deepEqual(JSON.parse(anterior.contenido), datos);
    if (mover) {
      assert.match(mensaje, /movido|cambiado/i);
      assert.equal(versiones().length, 1);
    } else {
      assert.equal(mensaje, '');
      assert.equal(versiones().length, 2);
      assert.equal(JSON.parse(versiones().at(-1).contenido).color, cambio);
    }
    sinErrores(p);
  });
}

for (const motivo of ['permiso', 'traslado']) {
  test('el color pendiente se mantiene mientras el subgrupo no se puede editar por ' + motivo, { skip: !hayFuente }, async t => {
    const { p, d, local, sub, anterior, datos } = await escenario(t, { movil: true });
    const carpeta = d.archivos.get(sub);
    const volver = async () => {
      const consulta = p.waitForResponse(r => r.ok() && new URL(r.url()).pathname.endsWith('/' + d.ids.raiz));
      await p.evaluate(() => window.dispatchEvent(new Event('focus')));
      await (await consulta).finished();
    };
    await p.fill('#groupColor', cambio);
    await p.waitForSelector('#saveSettings:enabled');
    const inicio = d.registro.length;
    if (motivo === 'permiso') d.dar(sub, local, 'reader');
    else { carpeta.parents = [d.ids.raiz]; d.tocar(carpeta); }
    await volver();
    await p.waitForSelector('#saveSettings:disabled', { timeout: 5000 });
    assert.match(await p.innerText('#settingsStatus'), /subgrupo/i);
    assert.equal(await p.inputValue('#groupColor'), cambio);
    await p.fill('#groupColor', '#9354aa');
    assert.ok(await p.isDisabled('#saveSettings'));
    assert.equal(d.registro.slice(inicio).filter(r => r.method !== 'GET').length, 0);
    assert.deepEqual(JSON.parse(anterior.contenido), datos);
    if (motivo === 'permiso') d.dar(sub, local, 'writer');
    else { carpeta.parents = [d.ids.comu]; d.tocar(carpeta); }
    await volver();
    await p.waitForSelector('#saveSettings:enabled', { timeout: 5000 });
    assert.equal(await p.innerText('#settingsStatus'), '');
    assert.equal(await p.inputValue('#groupColor'), '#9354aa');
    assert.equal(await guardar(p), '');
    assert.equal(JSON.parse(anterior.contenido).color, '#9354aa');
    sinErrores(p);
  });
}

async function revisarEdicion(p, width, height, todos) {
  await p.setViewportSize({ width, height });
  const revisar = await p.locator('#settings').evaluate(async (dialogo, todos) => {
    await document.fonts.ready;
    await Promise.all(dialogo.getAnimations().map(anim => anim.finished.catch(() => {})));
    const contenido = dialogo.querySelector('#customise');
    dialogo.scrollTop = contenido.scrollTop = 0;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const errores = [];
    for (const el of dialogo.querySelectorAll('#customise, .brandFields, .photo, .glyphs, label')) {
      if (el.scrollWidth > el.clientWidth + 1) errores.push('desborda: ' + (el.id || el.className || el.tagName));
    }
    const caja = dialogo.getBoundingClientRect();
    if (caja.left < -1 || caja.right > innerWidth + 1 || dialogo.scrollWidth > dialogo.clientWidth + 1) errores.push('ancho');
    const acciones = todos ? '.close,.picker,#resetMascot,#groupColor,.glyphs button,#saveSettings' : '.close,#saveSettings';
    for (const el of dialogo.querySelectorAll(acciones)) {
      if (!el.getClientRects().length) continue;
      const r = el.getBoundingClientRect();
      const objetivo = el.id || el.className || el.tagName;
      if (Math.min(r.width, r.height) < 43.99) errores.push('tamaño: ' + objetivo);
      for (const y of [r.top + 4, r.bottom - 4]) {
        if (!el.contains(document.elementFromPoint(r.left + r.width / 2, y))) errores.push('tapado: ' + objetivo);
      }
    }
    return errores;
  }, todos);
  assert.deepEqual(revisar, [], width + ' × ' + height + ': ' + revisar.join(', '));
}

test('al girar el móvil se puede tocar la última fila de iconos del subgrupo y guardar', { skip: !hayFuente }, async t => {
  const { p, versiones } = await escenario(t, { sinArchivo: true, movil: true });
  await cambiarIcono(p);
  assert.ok(await p.locator('#settings .glyphs button').count() > 0);
  for (const [w, h] of [[568, 320], [320, 568], [375, 812], [667, 375], [844, 390], [1280, 720]]) {
    await revisarEdicion(p, w, h, true);
  }
  await revisarEdicion(p, 568, 320, true);
  const previo = await p.getAttribute('#preview img', 'src');
  await p.locator('#settings .glyphs button').last().tap();
  const elegido = await p.getAttribute('#preview img', 'src');
  assert.ok(elegido && elegido !== previo);
  await p.fill('#groupColor', cambio);
  assert.equal(await guardar(p), '');
  const estilo = JSON.parse(versiones()[0].contenido);
  assert.equal(estilo.color, cambio);
  assert.ok(estilo.photo === elegido);
  sinErrores(p);
});

test('ampliar el texto al editar el icono del subgrupo deja el color y los botones al alcance', { skip: !hayFuente }, async t => {
  const { p } = await escenario(t, { movil: true });
  await cambiarIcono(p);
  await p.addStyleTag({ content: '#settings :is(label,button,input,h2,strong){font-size:30px!important}' });
  for (const [w, h] of [[320, 568], [375, 812], [568, 320], [844, 390]]) {
    await revisarEdicion(p, w, h, false);
    for (const selector of ['#resetMascot', '#groupColor', '.glyphs button:last-child', '#saveSettings']) {
      const visible = await p.locator('#settings ' + selector).evaluate(async el => {
        el.focus();
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const r = el.getBoundingClientRect();
        return document.activeElement === el && el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      });
      assert.ok(visible, w + ' × ' + h + ' ' + selector);
    }
  }
  sinErrores(p);
});
