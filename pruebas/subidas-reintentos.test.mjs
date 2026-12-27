// Archivos sintéticos y respuestas de Drive en memoria, también para los errores de transporte.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, abrirTarea, nuevaTarea, seguro, aviso, sinErrores } from './ayuda.mjs';

const bloque = 8 * 1024 * 1024;
const titulo = 'Adjuntar archivos';
const nombre = 'material.bin';
async function preparar(t) {
  const m = await montar();
  t.after(() => m.cerrar());
  const dir = mkdtempSync(join(tmpdir(), 'entrega-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const { drive } = m;
  const area = drive.archivos.get(drive.ids.comu);
  const coordina = area.permisos.find(p => p.role === 'writer').email;
  const persona = [...drive.efectivos(area)].find(([, p]) => p.role === 'reader')[0];
  const c = await seguro(await m.entrar(coordina));
  await abrirArea(c, 'comu', 'Tareas');
  await nuevaTarea(c, { titulo, gente: [persona], privada: true, avisar: false });
  await aviso(c, 'Tarea asignada');
  await c.close();
  const p = await seguro(await m.entrar(persona));
  await abrirArea(p, 'comu', 'Tareas');
  await abrirTarea(p, titulo);
  await p.waitForSelector('[data-attach]');
  const original = drive.subidaPorPartes.bind(drive);
  const rangos = [];
  const subir = async (control, longitud = bloque + 73) => {
    drive.subidaPorPartes = q => {
      const rango = q.headers()['content-range'];
      if (!rango) return original(q);
      rangos.push(rango);
      if (rangos.length > 12) return { status: 400, body: '{}' };
      return control(rango, () => original(q));
    };
    const datos = Buffer.alloc(longitud, 41);
    if (longitud > bloque) datos.fill(57, bloque);
    // Igual que al seleccionar un archivo en el dispositivo. Evita transferirlo entero al navegador en base64.
    const ruta = join(dir, nombre);
    writeFileSync(ruta, datos);
    await p.setInputFiles('#taskUpload', ruta);
    await p.waitForSelector('.attach:not(.loadingFile):has-text("' + nombre + '"), #toast:popover-open:has-text("' + nombre + '")', { timeout: 24000 });
    await p.waitForSelector('.loadingFile', { state: 'hidden', timeout: 24000 });
    return datos;
  };
  const correcto = async datos => {
    assert.equal(await p.isVisible('#toast:popover-open:has-text("no se ha subido")'), false);
    const files = [...drive.archivos.values()].filter(f => f.name === nombre);
    assert.equal(files.length, 1);
    assert.equal(files[0].contenido.length, datos.length);
    assert.ok(files[0].contenido.equals(datos));
    assert.deepEqual(drive.correos, []);
    sinErrores(p);
  };
  return { p, drive, subir, correcto, rangos };
}

test('un 308 sin rango no salta el primer bloque del archivo', { skip: !hayFuente }, async t => {
  const { subir, correcto, rangos } = await preparar(t);
  const datos = await subir((_, avanzar) => rangos.length === 1 ? { status: 308, body: '' } : avanzar());
  await correcto(datos);
  const envios = rangos.filter(s => !s.includes('*'));
  assert.equal(envios[0], envios[1]);
  assert.equal(envios.length, 3);
});

test('tras enviar el último byte se comprueba la confirmación sin subir otro bloque vacío', { skip: !hayFuente }, async t => {
  const { subir, correcto, rangos } = await preparar(t);
  const datos = await subir((_, avanzar) => {
    const r = avanzar();
    if (rangos.length !== 2) return r;
    return { status: 308, body: '', headers: { range: 'bytes=0-' + (bloque + 72) } };
  });
  await correcto(datos);
  assert.match(rangos.at(-1), /^bytes \*\//);
});

test('si se pierde la respuesta final, consulta la sesión y conserva un solo archivo', { skip: !hayFuente }, async t => {
  const { subir, correcto, rangos } = await preparar(t);
  const datos = await subir((_, avanzar) => {
    const r = avanzar();
    return rangos.length === 2 ? 'corte' : r;
  });
  await correcto(datos);
  assert.match(rangos.at(-1), /^bytes \*\//);
});

test('una consulta que confirma otra carpeta no vale como confirmación de entrega', { skip: !hayFuente }, async t => {
  const { p, subir, rangos } = await preparar(t);
  await subir((rango, avanzar) => {
    if (rango.includes('*')) return { status: 200, body: JSON.stringify({ id: 'archivo', parents: ['distinta'] }) };
    const r = avanzar();
    return rangos.length === 2 ? 'corte' : r;
  });
  await aviso(p, 'confirmar', 4000);
  assert.equal(rangos.length, 3);
  sinErrores(p);
});

test('un archivo vacío sigue teniendo cero bytes al abrirlo desde Drive', { skip: !hayFuente }, async t => {
  const { subir, correcto, rangos } = await preparar(t);
  await correcto(await subir((_, avanzar) => avanzar(), 0));
  assert.deepEqual(rangos, []);
});

test('un corte en la consulta de estado no repite los datos ya aceptados', { skip: !hayFuente }, async t => {
  const { subir, correcto, rangos } = await preparar(t);
  const datos = await subir((_, avanzar) => {
    if (rangos.length === 2) return 'corte';
    const r = avanzar();
    return rangos.length === 1 ? 'corte' : r;
  });
  await correcto(datos);
  assert.equal(rangos.length, 4);
  assert.match(rangos[1], /^bytes \*\//);
  assert.match(rangos[2], /^bytes \*\//);
  assert.ok(rangos[3].startsWith('bytes ' + bloque + '-'));
});

test('si el servidor indica más bytes de los enviados se detiene el envío', { skip: !hayFuente }, async t => {
  const { p, subir, rangos } = await preparar(t);
  await subir(() => ({ status: 308, body: '', headers: { range: 'bytes=0-' + bloque } }));
  await aviso(p, 'confirmar', 4000);
  assert.equal(rangos.length, 1);
  sinErrores(p);
});

test('un archivo de exactamente 8 MiB se conserva y no necesita partes', { skip: !hayFuente }, async t => {
  const { subir, correcto, rangos } = await preparar(t);
  await correcto(await subir((_, avanzar) => avanzar(), bloque));
  assert.deepEqual(rangos, []);
});

for (const parte of [1, 2]) {
  test('si el navegador repite el bloque ' + parte + ' tras una aceptación parcial, se retoma desde el byte confirmado', { skip: !hayFuente }, async t => {
    const { drive, subir, correcto, rangos } = await preparar(t);
    drive.cortes = [parte];
    const datos = await subir((_, avanzar) => {
      const respuesta = avanzar();
      if (respuesta !== 'corte') return respuesta;
      // Tras perder la conexión, Firefox puede repetir el mismo PUT antes de devolver el resultado a fetch.
      const segundo = avanzar();
      assert.equal(segundo.status, 400);
      return segundo;
    }, bloque * parte + 73);
    await correcto(datos);
    assert.match(rangos[parte], /^bytes \*\//);
    assert.ok(rangos[parte + 1].startsWith('bytes ' + ((parte - 1) * bloque + 256 * 1024) + '-'));
    assert.equal(drive.sesiones.size, 1);
  });
}

test('repetir el último bloque ya guardado recupera el recibo sin subir otra copia', { skip: !hayFuente }, async t => {
  const { drive, subir, correcto, rangos } = await preparar(t);
  const datos = await subir((_, avanzar) => {
    const respuesta = avanzar();
    if (rangos.length !== 2) return respuesta;
    assert.equal(respuesta.status, 200);
    return avanzar();
  });
  await correcto(datos);
  assert.equal(drive.sesiones.size, 1);
  assert.equal(rangos.length, 3);
  assert.match(rangos[2], /^bytes \*\//);
});

for (const falloConsulta of [false, true]) {
  test('un bloque rechazado no se vuelve a enviar si ' + (falloConsulta ? 'también se rechaza la consulta' : 'no hay avance'), { skip: !hayFuente }, async t => {
    const { p, drive, subir, rangos } = await preparar(t);
    await subir((rango, avanzar) => !falloConsulta && rango.includes('*') ? avanzar() : { status: 400, body: '{}' });
    await aviso(p, 'no se ha subido', 4000);
    assert.equal(rangos.length, 2);
    assert.match(rangos[1], /^bytes \*\//);
    assert.equal(drive.sesiones.size, 1);
    assert.ok(![...drive.archivos.values()].some(f => f.name === nombre));
    sinErrores(p);
  });
}

test('una denegación de acceso interrumpe la subida sin volver a consultar la sesión', { skip: !hayFuente }, async t => {
  const { p, subir, rangos } = await preparar(t);
  await subir(() => ({ status: 403, body: '{}' }));
  await aviso(p, 'no se ha subido', 4000);
  assert.equal(rangos.length, 1);
  sinErrores(p);
});
