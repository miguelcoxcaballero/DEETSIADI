// Dos personas cambian lo mismo a la vez: nada de lo que escribe cada una se pierde sin avisar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, abrirTarea, nuevaTarea, seguro, aviso, sinErrores, personales } from './ayuda.mjs';
const J = 'direccion@example.com', C = 'coordina@example.com', A = 'ana@example.com', L = 'luis@example.com', X = 'carla@example.com';
const manage = { scopes: ['openid', 'email', ...['drive.readonly', 'drive.file', 'drive'].map(s => 'https://www.googleapis.com/auth/' + s)] };

async function dos(t) {
  const m = await montar();
  t.after(() => m.cerrar());
  const [c, j] = await Promise.all([C, J].map(async e => seguro(await m.entrar(e, manage))));
  await abrirArea(c, 'comu', 'Tareas');
  await nuevaTarea(c, { titulo: 'Doble', gente: [A], texto: 'uno' });
  await aviso(c, 'Tarea asignada');
  await abrirArea(j, 'comu', 'Tareas');
  await abrirTarea(j, 'Doble');
  return { m, c, j };
}
const editar = async p => { await p.click('#task [data-options]'); await p.click('#commands [data-edit]'); await p.waitForSelector('#entry [name=text]'); };
const guardar = p => p.click('#entry [type=submit]');
const guardado = m => [...m.drive.archivos.values()].find(f => /Doble/.test(f.name) && f.appProperties?.deleItem === '1').contenido.toString();
const titulo = (p, texto) => p.waitForSelector(`#task :is(h1,h2):text-is("${texto}")`);

test('campos distintos: el segundo en guardar conserva los dos cambios', { skip: !hayFuente }, async t => {
  const { m, c, j } = await dos(t);
  await editar(c); await editar(j);
  await c.fill('#entry [name=text]', 'texto de Diego');
  await guardar(c); await aviso(c, 'Tarea asignada');
  await j.fill('#entry [name=title]', 'Doble de Marta');
  await guardar(j);
  await titulo(j, 'Doble de Marta'); await titulo(c, 'Doble de Marta');
  assert.match(guardado(m), /texto de Diego/);
  sinErrores(c, j);
});

test('el mismo campo: pregunta, y al cancelar sigue el formulario con lo escrito', { skip: !hayFuente }, async t => {
  const { m, c, j } = await dos(t);
  await editar(c); await editar(j);
  await c.fill('#entry [name=text]', 'versión de Diego');
  await guardar(c); await aviso(c, 'Tarea asignada');
  await j.fill('#entry [name=text]', 'versión de Marta');
  await guardar(j);
  await j.waitForSelector('#ask:has-text("Otra persona ha cambiado el texto")');
  await j.keyboard.press('Escape');
  await j.waitForSelector('#ask', { state: 'hidden' });
  assert.equal(await j.inputValue('#entry [name=text]'), 'versión de Marta');
  assert.match(guardado(m), /versión de Diego/);
  await guardar(j);
  await j.click('#ask .primary');
  await j.waitForSelector('#editor', { state: 'hidden' });
  assert.match(guardado(m), /versión de Marta/);
  sinErrores(c, j);
});

test('en el mismo instante: se juntan los textos y las personas asignadas', { skip: !hayFuente }, async t => {
  const { m, c, j } = await dos(t);
  await editar(c); await editar(j);
  for (const [p, quien] of [[c, L], [j, X]]) {
    await p.click('#assignOpen'); await p.check(`.pickList input[value="${quien}"]`); await p.click('#assignPanel .primary');
  }
  await c.fill('#entry [name=text]', 'texto de Diego');
  await j.fill('#entry [name=title]', 'Doble de Marta');
  await Promise.all([guardar(c), guardar(j)]);
  await titulo(c, 'Doble de Marta'); await titulo(j, 'Doble de Marta');
  const limite = Date.now() + 15000;
  const dentro = () => personales(m.drive, 'Doble de Marta').carpetas.filter(f => f.permisos.some(p => p.email === f.appProperties.persona && p.role === 'writer')).map(f => f.appProperties.persona).sort();
  while (dentro().length < 3 && Date.now() < limite) await new Promise(ok => setTimeout(ok, 200));
  assert.match(guardado(m), /texto de Diego/);
  for (const e of [A, L, X]) assert.ok(guardado(m).includes(e), e);
  assert.deepEqual(dentro(), [A, X, L].sort());
  sinErrores(c, j);
});

test('si otra persona la ha llevado a la papelera, lo dice y no borra lo escrito', { skip: !hayFuente }, async t => {
  const { m, c, j } = await dos(t);
  await editar(j);
  await j.fill('#entry [name=text]', 'casi listo');
  const f = [...m.drive.archivos.values()].find(x => /Doble/.test(x.name) && x.appProperties?.deleItem === '1');
  f.appProperties.binSection = f.parents[0]; m.drive.tocar(f);
  await guardar(j);
  await aviso(j, 'papelera');
  assert.equal(await j.inputValue('#entry [name=text]'), 'casi listo');
  sinErrores(c, j);
});
