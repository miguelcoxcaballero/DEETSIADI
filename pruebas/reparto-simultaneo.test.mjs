// Dos coordinaciones guardan mientras Drive termina de crear una carpeta privada.
// Solo la cuenta que la creó puede cortar la herencia en Mi unidad.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, abrirTarea, nuevaTarea, aviso, personales, sinErrores } from './ayuda.mjs';

const gestion = { scopes: ['openid', 'email', ...['drive.readonly', 'drive.file', 'drive'].map(s => 'https://www.googleapis.com/auth/' + s)] };
async function abrirReparto(p, correo) {
  await p.click('#task [data-options]');
  await p.click('#commands [data-edit]');
  await p.click('#assignOpen');
  await p.check('.pickList input[value="' + correo + '"]');
  await p.click('#assignPanel .primary');
  await p.uncheck('#entry [name=notify]');
}
async function aplazarCarpeta(p, correo) {
  await p.evaluate(destino => {
    const original = window.fetch;
    window.fetch = async (...args) => {
      const respuesta = await original(...args);
      const opciones = args[1];
      if (opciones?.method === 'POST' && typeof opciones.body === 'string' && opciones.body.includes('deleTipo') &&
          JSON.parse(opciones.body).appProperties?.persona === destino) {
        window.fetch = original;
        await new Promise(resolve => { window.seguirCreacion = resolve; });
      }
      return respuesta;
    };
  }, correo);
}

async function ediciones(t) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, raiz = d.archivos.get(d.ids.raiz), area = d.archivos.get(d.ids.comu);
  const admin = raiz.permisos.find(r => r.role === 'owner').email;
  const coordina = raiz.permisos.find(r => r.role === 'reader' && d.rol(area, r.email) === 'writer').email;
  const [a, b, c] = raiz.permisos.filter(r => r.role === 'reader' && d.rol(area, r.email) === 'reader').map(r => r.email);
  const [p, q] = await Promise.all([coordina, admin].map(e => m.entrar(e, gestion)));
  await abrirArea(p, 'comu', 'Tareas');
  await nuevaTarea(p, { titulo: 'Audio', texto: 'Original', gente: [a], avisar: false });
  await aviso(p, 'Tarea asignada');
  await abrirArea(q, 'comu', 'Tareas');
  await abrirTarea(q, 'Audio');
  await abrirReparto(p, b);
  await abrirReparto(q, c);
  await p.fill('#entry [name=text]', 'Texto compartido');
  await q.fill('#entry [name=title]', 'Audio final');
  await aplazarCarpeta(p, b);
  await p.click('#entry [type=submit]');
  await p.waitForFunction(() => window.seguirCreacion);
  await q.click('#entry [type=submit]');
  await aviso(q, 'no ha permitido limitar');
  const carpetas = () => personales(d, 'Audio final').carpetas;
  const propia = carpetas().find(f => f.appProperties.persona === b);
  assert.ok(propia && d.rol(propia, coordina) === 'owner');
  assert.equal(propia.limitada, false);
  assert.notEqual(d.rol(propia, b), 'writer');
  return { p, q, d, propia, a, b, c, carpetas, coordina, area };
}

test('al juntarse dos ediciones, quien creó la carpeta completa la entrega todavía asignada', { skip: !hayFuente }, async t => {
  const { p, q, d, propia, a, b, c, carpetas } = await ediciones(t);
  await p.evaluate(() => window.seguirCreacion());
  const hasta = Date.now() + 9000;
  while (!propia.appProperties.lista && Date.now() < hasta) await new Promise(resolve => setTimeout(resolve, 100));
  const post = d.archivos.get(propia.appProperties.post).contenido.toString();
  assert.match(post, /Texto compartido/);
  assert.deepEqual(carpetas().map(f => f.appProperties.persona).sort(), [a, b, c].sort());
  for (const f of carpetas()) {
    assert.ok(post.includes(f.appProperties.persona));
    assert.ok(f.limitada);
    assert.equal(f.appProperties.lista, '1');
    assert.equal(d.rol(f, f.appProperties.persona), 'writer');
  }
  assert.equal(d.correos.length, 0);
  sinErrores(p, q);
});

for (const caso of ['retirada', 'sin coordinación', 'en la papelera']) {
  test('el cruce no concede acceso si la entrega queda ' + caso, { skip: !hayFuente }, async t => {
    const { p, q, d, propia, b, coordina, area } = await ediciones(t);
    const post = d.archivos.get(propia.appProperties.post);
    if (caso === 'retirada') {
      const texto = post.contenido.toString().replace(/^Asignada a: (.*)$/m, (_, lista) =>
        'Asignada a: ' + lista.split('; ').filter(s => !s.includes('<' + b + '>')).join('; '));
      assert.ok(!texto.includes(b));
      post.contenido = Buffer.from(texto);
      d.tocar(post);
    } else if (caso === 'sin coordinación') d.dar(area.id, coordina, 'reader');
    else { post.appProperties.binSection = post.parents[0]; d.tocar(post); }
    await p.evaluate(() => window.seguirCreacion());
    await aviso(p, 'Reintentar');
    assert.match(await p.textContent('#toast'), caso === 'sin coordinación' ? /permiso|ha cambiado/i : /ha cambiado/i);
    assert.notEqual(d.rol(propia, b), 'writer');
    assert.notEqual(propia.appProperties.lista, '1');
    assert.equal(d.correos.length, 0);
    sinErrores(p, q);
  });
}
