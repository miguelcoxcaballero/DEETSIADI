// El navegador puede cancelar una navegación después de avisar a la pestaña.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, sinErrores } from './ayuda.mjs';

test('al salir se interrumpe la lectura pendiente y al quedarse se puede consultar de nuevo', { skip: !hayFuente }, async t => {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive;
  const correo = d.archivos.get(d.ids.raiz).permisos.find(r => r.role === 'reader').email;
  const p = await m.entrar(correo);
  await p.waitForSelector('.tile[data-area]');
  await p.evaluate(id => {
    const original = window.fetch;
    const lecturas = window.lecturas = { inicio: 0, fin: 0, anuladas: 0 };
    window.fetch = async (url, opciones) => {
      if (new URL(url, location.href).pathname.endsWith('/files/' + id) && (!opciones.method || opciones.method === 'GET')) {
        lecturas.inicio++;
        if (lecturas.inicio === 1) return new Promise((ok, fallo) => {
          opciones.signal?.addEventListener('abort', () => {
            lecturas.anuladas++;
            fallo(new DOMException('Lectura interrumpida', 'AbortError'));
          }, { once: true });
        });
        const r = await original(url, opciones);
        if (r.ok) lecturas.fin++;
        return r;
      }
      return original(url, opciones);
    };
    dispatchEvent(new Event('focus'));
  }, d.ids.raiz);
  await p.waitForFunction(() => lecturas.inicio > 0);
  assert.deepEqual(await p.evaluate(() => {
    const salir = new Event('beforeunload', { cancelable: true });
    salir.preventDefault();
    dispatchEvent(salir);
    const antes = lecturas.anuladas;
    dispatchEvent(new Event('beforeunload', { cancelable: true }));
    return [antes, lecturas.anuladas];
  }), [0, 1]);
  await p.waitForTimeout(700);
  assert.equal(await p.evaluate(() => lecturas.inicio), 1);
  await p.evaluate(() => dispatchEvent(new Event('focus')));
  await p.waitForFunction(() => lecturas.fin === 1);
  assert.equal(await p.evaluate(() => lecturas.inicio), 2);
  assert.ok(await p.isVisible('.tile[data-area]'));
  sinErrores(p);
});

test('al avisar de una salida durante una subida se conserva la operación', { skip: !hayFuente }, async t => {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive;
  const correo = d.archivos.get(d.ids.comu).permisos.find(r => r.role === 'writer').email;
  const p = await m.entrar(correo);
  await abrirArea(p, 'comu', 'Archivos');
  await p.click('#uploadFile');
  const elegir = p.waitForEvent('filechooser');
  await p.click('#popMenu button:has-text("Subir")');
  await p.evaluate(() => {
    const original = window.fetch;
    window.fetch = async (...args) => {
      if (args[1]?.method === 'POST' && String(args[0]).includes('uploadType=multipart')) {
        window.fetch = original;
        await new Promise(resolve => { window.continuar = resolve; });
      }
      return original(...args);
    };
  });
  const nombre = 'Apuntes.txt';
  await (await elegir).setFiles({ name: nombre, mimeType: 'text/plain', buffer: Buffer.from('Ejemplo') });
  await p.waitForFunction(() => !!window.continuar);
  assert.ok(await p.evaluate(() => {
    const salir = new Event('beforeunload', { cancelable: true });
    dispatchEvent(salir);
    window.continuar();
    return salir.defaultPrevented;
  }));
  await p.waitForSelector('.fileRow:has-text("Apuntes.txt")');
  assert.equal([...d.archivos.values()].filter(f => f.name === nombre).length, 1);
  sinErrores(p);
});
