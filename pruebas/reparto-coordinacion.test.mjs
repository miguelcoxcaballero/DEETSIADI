// La lista de entregas del segundo navegador puede haberse leído cuando el primero aún repartía.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, abrirTarea, nuevaTarea, personales, aviso, seguro, sinErrores } from './ayuda.mjs';

async function escenario(t, quedaAbierta = false) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive;
  const area = d.archivos.get(d.ids.comu);
  const titular = area.permisos.find(x => x.role === 'owner').email;
  const coordina = area.permisos.find(x => x.role === 'writer').email;
  const gente = [...d.efectivos(area)].filter(([, p]) => p.role === 'reader').slice(0, 2).map(([email]) => email);
  const titulo = 'Preparar el aula';
  const c = await seguro(await m.entrar(coordina));
  await abrirArea(c, 'comu', 'Tareas');
  await nuevaTarea(c, { titulo, gente });
  await aviso(c, 'Tarea asignada');
  const inicial = personales(d, titulo);
  assert.equal(inicial.carpetas.length, 2);
  assert.ok(inicial.carpetas.every(f => f.limitada && f.appProperties.lista === '1'));
  const [carpeta] = inicial.carpetas;
  // La primera lectura muestra el breve intervalo entre crear la carpeta y restringirla.
  let antigua = true, lecturas = 0;
  const atender = d.atender.bind(d);
  d.atender = peticion => {
    const respuesta = atender(peticion);
    if (d.fichas.get(peticion.token)?.email !== titular || !new URL(peticion.url).searchParams.get('q')?.includes('deleCurso')) return respuesta;
    const dato = respuesta?.files?.find(f => f.id === carpeta.id);
    if (dato) {
      lecturas++;
      if (antigua) {
        dato.inheritedPermissionsDisabled = false;
        dato.appProperties = { ...dato.appProperties };
        delete dato.appProperties.lista;
      }
    }
    return respuesta;
  };
  const j = await seguro(await m.entrar(titular, { ancho: 390, alto: 844, movil: true }));
  await abrirArea(j, 'comu', 'Tareas');
  await j.waitForFunction(() => document.querySelectorAll('.row-card').length >= 2);
  await j.waitForFunction(() => performance.getEntriesByType('resource').some(e => decodeURIComponent(e.name).includes('deleCurso')));
  assert.ok(lecturas > 0);
  if (quedaAbierta) {
    carpeta.limitada = false;
    delete carpeta.appProperties.lista;
  }
  d.retraso = 220;
  antigua = false;
  const antes = lecturas;
  await abrirTarea(j, titulo);
  await j.click('[data-task-tab=work]');
  await j.waitForSelector('#task .work');
  return { c, j, d, titulo, inicial, refrescada: () => lecturas > antes };
}

test('antes de proponer otro reparto se comprueba la lectura en curso del segundo coordinador', { skip: !hayFuente }, async t => {
  const { c, j, d, titulo, inicial, refrescada } = await escenario(t);
  assert.equal(await j.locator('[data-prepare]').count(), 0, 'la tarea que ya está repartida no ofrece repetirla');
  assert.equal(await j.locator('.notice-bar').count(), 0);
  await j.click('[data-task-tab=info]');
  await j.waitForSelector('.taskPeople:has-text("Carpetas privadas")');
  assert.ok(refrescada());
  assert.deepEqual(personales(d, titulo).carpetas.map(f => f.id), inicial.carpetas.map(f => f.id));
  assert.equal(d.correos.length, 2);
  sinErrores(c, j);
});

test('si Drive confirma que falta privacidad se avisa y se puede reintentar', { skip: !hayFuente }, async t => {
  const { c, j, d, titulo, refrescada } = await escenario(t, true);
  await j.waitForSelector('#task .notice-bar.warn [data-prepare]');
  assert.ok(refrescada(), 'se ha consultado Drive de nuevo');
  assert.match(await j.locator('#task .notice-bar').innerText(), /privada/);
  assert.equal(personales(d, titulo).carpetas.length, 2);
  sinErrores(c, j);
});
