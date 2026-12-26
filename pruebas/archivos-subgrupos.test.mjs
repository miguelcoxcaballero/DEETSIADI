// Cada subgrupo tiene sus propias secciones. Una carpeta personal del mismo nombre sigue siendo editable.
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, seguro, sinErrores } from './ayuda.mjs';

const secciones = ['Tareas', 'Publicaciones', 'Calendario'];
const equipo = 'Vídeo';
const propia = 'Recursos del equipo';
const cambios = /Eliminar|Cambiar nombre/;

async function escenario(t, usuario, movil = false) {
  const cuenta = usuario + '@example.com';
  const m = await montar({ preparar: d => {
    const titular = 'direccion@example.com';
    const sub = d.crear(titular, equipo, d.ids.comu, { appProperties: { subgroupId: 'sub-' + randomUUID() } });
    const libre = d.crear(titular, propia, sub);
    for (const nombre of secciones) {
      d.crear(titular, nombre, sub);
      d.crear(titular, nombre, libre);
    }
    if (usuario === 'ana') d.dar(sub, cuenta, 'writer');
  } });
  t.after(() => m.cerrar());
  const p = await seguro(await m.entrar(cuenta, movil ? { ancho: 390, alto: 844, movil } : {}));
  await abrirArea(p, 'comu', 'Archivos');
  const menu = async nombre => {
    const row = p.locator('.fileRow').filter({ has: p.getByText(nombre, { exact: true }) });
    if (movil) await row.locator('.fileMore').tap();
    else await row.locator('.fileMore').click();
    const opciones = await p.locator('#popMenu button').allTextContents();
    await p.keyboard.press('Escape');
    return opciones.join('|');
  };
  const entrar = async nombre => {
    await p.locator('.fileOpen').filter({ has: p.getByText(nombre, { exact: true }) }).click();
    await p.waitForSelector('.fileRow:has-text("Tareas")');
    await p.waitForFunction(n => document.querySelector('#trail h2')?.textContent === n, nombre);
  };
  return { p, menu, entrar };
}

test('al entrar al subgrupo desde Archivos del área se protegen las tres secciones', { skip: !hayFuente }, async t => {
  const { p, menu, entrar } = await escenario(t, 'direccion');
  assert.doesNotMatch(await menu(equipo), cambios);
  await entrar(equipo);
  for (const nombre of secciones) assert.doesNotMatch(await menu(nombre), cambios, nombre);
  assert.match(await menu(propia), /Cambiar nombre/);
  await entrar(propia);
  for (const nombre of secciones) {
    const opciones = await menu(nombre);
    assert.match(opciones, /Cambiar nombre/);
    assert.match(opciones, /Eliminar/);
  }
  sinErrores(p);
});

test('en móvil quien solo coordina el subgrupo puede subir allí sin renombrar las secciones', { skip: !hayFuente }, async t => {
  const { p, menu, entrar } = await escenario(t, 'ana', true);
  await p.waitForSelector('.fileRow');
  assert.equal(await p.isVisible('#uploadFile'), false);
  await entrar(equipo);
  assert.equal(await p.isVisible('#uploadFile'), true);
  for (const nombre of secciones) assert.doesNotMatch(await menu(nombre), cambios, nombre);
  assert.match(await menu(propia), /Cambiar nombre/);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  sinErrores(p);
});

test('quien lee el área y el subgrupo tiene los mismos límites en ambas carpetas', { skip: !hayFuente }, async t => {
  const { p, menu, entrar } = await escenario(t, 'luis');
  await p.waitForSelector('.fileRow');
  assert.equal(await p.isVisible('#uploadFile'), false);
  await entrar(equipo);
  assert.equal(await p.isVisible('#uploadFile'), false);
  assert.doesNotMatch(await menu(propia), cambios);
  await entrar(propia);
  assert.doesNotMatch(await menu('Calendario'), cambios);
  sinErrores(p);
});
