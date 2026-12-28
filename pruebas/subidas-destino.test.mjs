// Las subidas por partes pueden tardar minutos. Que se aceptara el primer bloque
// no asegura que la carpeta siga perteneciendo al área al terminar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, abrirTarea, nuevaTarea, seguro, aviso, sinErrores } from './ayuda.mjs';

const nombre = 'Maqueta.bin', bloque = 8 * 1024 * 1024;
const titulo = 'Proyecto';

async function preparar(t, origen) {
  const m = await montar(), d = m.drive;
  t.after(() => m.cerrar());
  const dir = mkdtempSync(join(tmpdir(), 'proyecto-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const archivo = join(dir, nombre), datos = Buffer.alloc(bloque + 104, 35);
  datos.fill(67, bloque);
  writeFileSync(archivo, datos);
  const area = d.archivos.get(d.ids.comu);
  const coordina = area.permisos.find(r => r.role === 'writer').email;
  const persona = [...d.efectivos(area)].find(([, r]) => r.role === 'reader')[0];
  const fuera = d.crear(coordina, 'Archivo del curso anterior', null);
  const c = await seguro(await m.entrar(coordina));
  if (origen === 'entrega') {
    await abrirArea(c, 'comu', 'Tareas');
    await nuevaTarea(c, { titulo, texto: 'Entrega inicial', gente: [persona], privada: true, avisar: false });
    await aviso(c, 'Tarea asignada');
    await c.close();
  }
  const p = origen === 'entrega' ? await seguro(await m.entrar(persona)) : c;
  const subir = async () => {
    if (origen === 'entrega') {
      await abrirArea(p, 'comu', 'Tareas');
      await abrirTarea(p, titulo);
      await p.waitForSelector('[data-attach]');
      await p.setInputFiles('#taskUpload', archivo);
      await p.waitForSelector('.attach:not(.loadingFile):has-text("' + nombre + '"), #toast:popover-open:has-text("' + nombre + '")', { timeout: 24000 });
      await p.waitForSelector('.loadingFile', { state: 'hidden', timeout: 24000 });
    } else if (origen === 'material') {
      await abrirArea(p, 'comu');
      await p.click('.announce');
      await p.fill('#entry [name=title]', titulo);
      await p.setInputFiles('#materialInput', archivo);
      await p.click('#entry [type=submit]');
      await p.waitForFunction(() => !document.querySelector('#entry')?.inert);
    } else {
      d.crear(coordina, 'Proyecto', area.id);
      await abrirArea(p, 'comu', 'Archivos');
      await p.click('.fileOpen:has-text("Proyecto")');
      await p.waitForFunction(() => document.querySelector('#trail h2')?.textContent === 'Proyecto');
      await p.click('#uploadFile');
      const selector = p.waitForEvent('filechooser');
      await p.click('#popMenu button:has-text("Subir")');
      await (await selector).setFiles(archivo);
      await p.waitForSelector('.fileRow:has-text("' + nombre + '"), #toast:popover-open', { timeout: 24000 });
    }
  };
  return { p, d, fuera, area, subir, datos };
}

for (const origen of ['archivos', 'material', 'entrega']) {
  const casos = ['sin cambios', 'carpeta movida', 'área movida', 'tras un corte'];
  if (origen === 'entrega') casos.push('cambio de instrucciones');
  for (const cambio of casos) test('subida de ' + origen + ' por partes: ' + cambio, { skip: !hayFuente }, async t => {
    const { p, d, fuera, area, subir, datos } = await preparar(t, origen);
    const original = d.subidaPorPartes.bind(d);
    let destino, partes = 0, cortado = false, movido = false;
    d.subidaPorPartes = q => {
      const rango = q.headers()['content-range'];
      if (cambio === 'tras un corte' && partes === 1 && !cortado && rango && !rango.includes('*')) {
        cortado = true;
        return { status: 500, body: '{}' };
      }
      const respuesta = original(q);
      if (q.method() === 'POST' && respuesta?.headers?.location) destino = d.archivos.get(q.postDataJSON().parents[0]);
      if (rango && !rango.includes('*')) partes++;
      const tocar = cambio === 'tras un corte' ? cortado && rango?.includes('*') : partes === 1;
      if (tocar && !movido && cambio !== 'sin cambios') {
        movido = true;
        if (cambio === 'cambio de instrucciones') {
          const post = d.archivos.get(destino.appProperties.post);
          post.contenido = Buffer.from(post.contenido.toString().replace('Entrega inicial', 'Entrega modificada'));
          d.tocar(post);
        } else {
          const mover = cambio === 'área movida' ? area : destino;
          mover.parents = [fuera];
          d.tocar(mover);
        }
      }
      return respuesta;
    };
    await subir();
    assert.ok(destino);
    const archivos = [...d.archivos.values()].filter(f => f.name === nombre);
    if (cambio === 'sin cambios') {
      assert.equal(partes, 2);
      assert.equal(archivos.length, 1);
      assert.ok(archivos[0].contenido.equals(datos));
      assert.deepEqual(archivos[0].parents, [destino.id]);
    } else {
      assert.ok(movido);
      assert.equal(partes, 1);
      assert.equal(archivos.length, 0);
    }
    assert.deepEqual(d.correos, []);
    sinErrores(p);
  });
}
