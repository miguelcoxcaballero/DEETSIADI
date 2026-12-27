// Una entrega durante un diálogo debe reflejarse después sin recargar la página.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, aviso, crear, nuevaTarea, personales, sinErrores } from './ayuda.mjs';

const titulo = 'Documento para la reunión';
async function preparar(t, movil = false) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive;
  const coordina = d.archivos.get(d.ids.comu).permisos.find(x => x.role === 'writer').email;
  const persona = d.archivos.get(d.ids.raiz).permisos.find(x => x.role === 'reader' && x.email !== coordina).email;
  const p = await m.entrar(coordina, movil ? { movil, ancho: 390, alto: 844 } : {});
  p.setDefaultTimeout(15500);
  await abrirArea(p, 'comu', 'Tareas');
  await nuevaTarea(p, { titulo, gente: [persona], avisar: false });
  await aviso(p, 'Tarea asignada', 22000);
  await p.goBack();
  await p.waitForSelector('body[data-view=Tareas]');
  const fila = p.locator('.row-card').filter({ hasText: titulo });
  await fila.locator('[data-unfold]').click();
  const estado = fila.locator('.tally b').first();
  await estado.waitFor({ state: 'visible' });
  assert.equal(await estado.textContent(), '0');
  const carpeta = personales(d, titulo).carpetas[0];
  const entregar = async (cambio = 'entregada', lecturas = 2) => {
    const id = d.crear(persona, 'Estado de la entrega.json', carpeta.id, {
      mimeType: 'application/json', contenido: Buffer.from(JSON.stringify({ estado: cambio })),
      appProperties: { deleTipo: 'estado', deleCurso: d.ids.curso, persona, estado: cambio, post: carpeta.appProperties.post }
    });
    const visto = async r => {
      if (!(new URL(r.url()).searchParams.get('q') || '').includes('deleCurso')) return false;
      return (await r.json()).files?.some(f => f.id === id);
    };
    // Tras dos consultas sabemos que la primera ya se ha procesado con el diálogo abierto.
    for (let i = 0; i < lecturas; i++) await p.waitForResponse(visto);
  };
  return { p, estado, entregar, persona };
}

for (const movil of [false, true]) {
  test('la lista recoge la entrega al cerrar Crear ' + (movil ? 'en móvil' : 'en escritorio'), { skip: !hayFuente }, async t => {
    const { p, estado, entregar } = await preparar(t, movil);
    await crear(p);
    await p.waitForSelector('#composer[open]');
    await entregar();
    assert.ok(await p.isVisible('#composer[open]'));
    await p.keyboard.press('Escape');
    await estado.filter({ hasText: '1' }).waitFor({ state: 'visible', timeout: 5000 });
    sinErrores(p);
  });
}

test('cerrar el selector de personas mantiene la edición hasta cerrar el formulario', { skip: !hayFuente }, async t => {
  const { p, estado, entregar, persona } = await preparar(t, true);
  await crear(p);
  await p.click('#composer [data-new=Tarea]');
  await p.fill('[name=title]', 'Preparar la siguiente reunión');
  await p.fill('[name=text]', 'Reservar un aula');
  await p.click('#assignOpen');
  await p.check('.pickList input[value="' + persona + '"]');
  const inicial = await estado.elementHandle();
  await entregar();
  await p.click('#assignPanel .primary');
  assert.equal(await p.inputValue('[name=title]'), 'Preparar la siguiente reunión');
  assert.equal(await p.inputValue('[name=text]'), 'Reservar un aula');
  await p.click('#assignOpen');
  assert.ok(await p.isChecked('.pickList input[value="' + persona + '"]'));
  await p.click('#assignPanel .primary');
  assert.ok(await inicial.evaluate(el => el.isConnected));
  await p.click('#editor .close');
  await estado.filter({ hasText: '1' }).waitFor({ state: 'visible', timeout: 5000 });
  sinErrores(p);
});

test('si se anula la entrega con Crear abierto se refleja el último estado al volver', { skip: !hayFuente }, async t => {
  const { p, estado, entregar } = await preparar(t);
  await entregar('entregada', 1);
  await estado.filter({ hasText: '1' }).waitFor({ state: 'visible' });
  await crear(p);
  await p.waitForSelector('#composer[open]');
  await entregar('anulada', 1);
  await entregar('entregada', 1);
  await entregar('anulada');
  assert.equal(await estado.textContent(), '1');
  await p.keyboard.press('Escape');
  await estado.filter({ hasText: '0' }).waitFor({ state: 'visible', timeout: 5000 });
  sinErrores(p);
});

test('sin novedades se conserva la fila desplegada al cerrar Crear', { skip: !hayFuente }, async t => {
  const { p, estado, entregar } = await preparar(t);
  await entregar('entregada', 1);
  await estado.filter({ hasText: '1' }).waitFor({ state: 'visible' });
  await crear(p);
  await p.waitForSelector('#composer[open]');
  const fila = await estado.elementHandle();
  await p.keyboard.press('Escape');
  await p.waitForSelector('#composer[open]', { state: 'detached' });
  await p.waitForResponse(r => (new URL(r.url()).searchParams.get('q') || '').includes('deleCurso'));
  assert.ok(await fila.evaluate(el => el.isConnected));
  assert.equal(await estado.textContent(), '1');
  sinErrores(p);
});
