// Las respuestas anteriores al envío o con páginas incompletas no deben deshacer la entrega en pantalla.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { seguro, abrirArea, nuevaTarea, aviso, sinErrores } from './ayuda.mjs';

async function abrir(t) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive;
  const area = d.archivos.get(d.ids.comu);
  const coordina = area.permisos.find(x => x.role === 'writer').email;
  const [persona] = [...d.efectivos(area)].find(([, v]) => v.role === 'reader');
  const c = await seguro(await m.entrar(coordina));
  await abrirArea(c, 'comu', 'Tareas');
  await nuevaTarea(c, { titulo: 'Revisar el programa', gente: [persona] });
  await aviso(c, 'Tarea asignada');
  const enlace = d.correos.find(x => x.para === persona).mensaje.match(/#tarea=[\w-]+/)[0];
  const p = await seguro(await m.entrar(persona, { hash: enlace }));
  await p.waitForSelector('#task .panel [data-deliver=entregada]');
  const entregar = async () => {
    await p.click('[data-deliver=entregada]');
    await p.click('#ask .primary');
    await aviso(p, 'Entregada.');
    await p.waitForSelector('.panel [data-deliver=anulada]:enabled');
  };
  return { p, c, d, persona, entregar };
}

async function observar(p) {
  await p.evaluate(() => {
    window.retrocesos = 0;
    new MutationObserver(() => {
      if (!document.querySelector('#task .panel .state.done')) window.retrocesos++;
    }).observe(document.querySelector('#content'), { childList: true, subtree: true });
  });
}

test('una lectura iniciada antes de entregar no vuelve a ofrecer Entregar después de la confirmación', { skip: !hayFuente }, async t => {
  const { p, c, entregar } = await abrir(t);
  await p.evaluate(() => {
    const original = window.fetch;
    window.fetch = async (...args) => {
      const respuesta = await original(...args);
      if (new URL(respuesta.url).searchParams.get('q')?.includes('deleCurso')) {
        if (!window.soltarLista) await new Promise(resolve => { window.soltarLista = resolve; });
        else window.otraLista = true;
      }
      return respuesta;
    };
    dispatchEvent(new Event('focus'));
  });
  await p.waitForFunction(() => !!window.soltarLista);
  await entregar();
  await observar(p);
  await p.evaluate(() => window.soltarLista());
  await p.waitForFunction(() => window.otraLista);
  assert.equal(await p.evaluate(() => window.retrocesos), 0);
  await p.waitForSelector('.panel .state.done');
  sinErrores(p, c);
});

test('si la segunda página de Drive es incompleta se conserva la última entrega confirmada', { skip: !hayFuente }, async t => {
  const { p, c, d, persona, entregar } = await abrir(t);
  await entregar();
  await observar(p);
  const original = d.atender.bind(d);
  let parcial = false;
  d.atender = peticion => {
    const datos = original(peticion);
    const params = new URL(peticion.url).searchParams;
    if (d.fichas.get(peticion.token)?.email !== persona || !params.get('q')?.includes('deleCurso') || !datos?.files?.some(f => f.appProperties?.deleTipo === 'estado')) return datos;
    if (params.get('pageToken') === '0') {
      parcial = true;
      return { files: [], incompleteSearch: true };
    }
    if (parcial) return datos;
    return { files: datos.files.filter(f => f.appProperties?.deleTipo !== 'estado'), nextPageToken: '0' };
  };
  const segunda = p.waitForResponse(r => new URL(r.url()).searchParams.get('pageToken') === '0');
  await p.evaluate(() => dispatchEvent(new Event('focus')));
  await segunda;
  assert.ok(parcial);
  const siguiente = p.waitForResponse(r => new URL(r.url()).searchParams.get('q')?.includes('deleCurso'));
  await p.evaluate(() => dispatchEvent(new Event('focus')));
  await siguiente;
  assert.equal(await p.evaluate(() => window.retrocesos), 0);
  await p.waitForSelector('.panel .state.done');
  sinErrores(p, c);
});

test('la actualización de fondo no deshace la marca provisional mientras se está entregando', { skip: !hayFuente }, async t => {
  const { p, c } = await abrir(t);
  await p.evaluate(() => {
    const original = window.fetch;
    window.fetch = async (...args) => {
      if (args[1]?.method === 'POST' && String(args[0]).includes('/upload/drive/')) {
        await new Promise(resolve => { window.soltarEnvio = resolve; });
      }
      return original(...args);
    };
  });
  await p.click('[data-deliver=entregada]');
  await p.click('#ask .primary');
  await p.waitForFunction(() => !!window.soltarEnvio);
  await p.waitForSelector('.panel .state.done');
  await observar(p);
  for (let i = 0; i < 2; i++) {
    const lectura = p.waitForResponse(r => new URL(r.url()).searchParams.get('q')?.includes('deleCurso'));
    await p.evaluate(() => dispatchEvent(new Event('focus')));
    await lectura;
  }
  await p.evaluate(() => window.soltarEnvio());
  await aviso(p, 'Entregada.');
  assert.equal(await p.evaluate(() => window.retrocesos), 0);
  sinErrores(p, c);
});
