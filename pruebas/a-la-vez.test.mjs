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

// El segundo guardado ya parte del primero. No son dos ediciones a la vez.
const consulta = p => p.waitForResponse(r => new URL(r.url()).searchParams.get('q')?.includes('deleItem'));
const esperarAvisoAnterior = p => p.waitForFunction(() => !document.querySelector('#toast').matches(':popover-open'));
const tareaActual = m => [...m.drive.archivos.values()].find(f => /Doble/.test(f.name) && f.appProperties?.deleItem === '1');
const dosConsultas = async p => { await consulta(p); await consulta(p); };
test('retirar una asignación recién hecha no debe dar acceso de nuevo', { skip: !hayFuente }, async t => {
  const { m, c, j } = await dos(t);
  await editar(c);
  await c.fill('#entry [name=title]', 'Doble revisada');
  await c.click('#assignOpen');
  await c.check(`.pickList input[value="${L}"]`);
  await c.click('#assignPanel .primary');
  await esperarAvisoAnterior(c);
  await guardar(c);
  await titulo(j, 'Doble revisada');
  await aviso(c, 'Tarea asignada');
  const propia = personales(m.drive, 'Doble revisada').carpetas.find(f => f.appProperties.persona === L);
  assert.equal(m.drive.rol(propia, L), 'writer');
  await editar(j);
  assert.equal(await j.inputValue('#entry [name=title]'), 'Doble revisada');
  await j.fill('#entry [name=title]', 'Doble');
  await j.click('#assignOpen');
  const persona = j.locator(`.pickList input[value="${L}"]`);
  assert.ok(await persona.isChecked());
  await persona.uncheck();
  await j.click('#assignPanel .primary');
  await guardar(j);
  await aviso(j, 'Tarea asignada');
  await dosConsultas(c);
  assert.ok(!guardado(m).includes(L), 'se volvió a asignar la tarea');
  assert.match(guardado(m), /^Tarea: Doble\n/);
  const carpetas = [...m.drive.archivos.values()].filter(f => f.appProperties.persona === L);
  assert.ok(carpetas.length);
  assert.ok(carpetas.every(f => !f.permisos.some(p => p.email === L)), 'se devolvió el permiso en Drive');
  await titulo(c, 'Doble');
  sinErrores(c, j);
});

test('una corrección manual en Drive justo después de guardar tampoco se deshace', { skip: !hayFuente }, async t => {
  const { m, c } = await dos(t);
  const original = guardado(m);
  await editar(c);
  await c.fill('#entry [name=text]', 'cambio temporal');
  await esperarAvisoAnterior(c);
  await guardar(c);
  await aviso(c, 'Tarea asignada');
  assert.match(guardado(m), /cambio temporal/);
  const f = tareaActual(m);
  f.contenido = Buffer.from(original);
  m.drive.tocar(f);
  const version = f.version;
  await dosConsultas(c);
  assert.equal(guardado(m), original);
  assert.equal(f.version, version);
  sinErrores(c);
});

test('una tarea antigua puede volver al título anterior sin crear una tercera edición', { skip: !hayFuente }, async t => {
  const m = await montar();
  t.after(() => m.cerrar());
  const anterior = 'Cartel de la jornada', nuevo = 'Cartel para redes';
  const [c, j] = await Promise.all([C, J].map(async e => {
    const p = await seguro(await m.entrar(e));
    await abrirArea(p, 'comu', 'Tareas');
    await abrirTarea(p, anterior);
    return p;
  }));
  await editar(c);
  await c.fill('#entry [name=title]', nuevo);
  await guardar(c);
  await titulo(j, nuevo);
  await editar(j);
  assert.equal(await j.inputValue('#entry [name=title]'), nuevo);
  await j.fill('#entry [name=title]', anterior);
  await guardar(j);
  await titulo(j, anterior);
  await dosConsultas(c);
  const versiones = [...m.drive.archivos.values()].filter(f => f.appProperties.deleEdit && f.appProperties.post === m.drive.ids.tareaVieja);
  assert.equal(versiones.length, 2);
  await titulo(c, anterior);
  sinErrores(c, j);
});
