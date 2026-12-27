// Un nombre de sección puede coincidir con una carpeta que se ha renombrado en Drive.
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, crear, seguro, sinErrores } from './ayuda.mjs';

const sub = () => 'sub-' + randomUUID();
const roles = {
  'subgrupo': () => ({ subgroupId: sub() }),
  'alta sin terminar': () => ({ subgroupDraft: sub() }),
  'subgrupo retirado': () => ({ subgroupId: sub(), subgroupRemoved: '1' }),
  'carpeta interna': () => ({ intranetData: 'v1' }),
  'otra área': () => ({ areaId: 'otra' })
};

async function escenario(t) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, area = d.archivos.get(d.ids.comu), tareas = d.archivos.get(d.ids.comuTareas);
  const editor = area.permisos.find(r => r.role === 'writer').email;
  const entrar = async () => {
    const p = await seguro(await m.entrar(editor, { ancho: 390, alto: 844, movil: true }));
    await abrirArea(p, 'comu', 'Tareas');
    await p.waitForSelector('body[data-view=Tareas] main:not(.loading)');
    return p;
  };
  return { d, area, tareas, editor, entrar };
}

async function preparar(p) {
  await crear(p);
  await p.click('#composer [data-new=Tarea]');
  await p.fill('#entry [name=title]', 'Nueva tarea del área');
  await p.fill('#entry [name=date]', '2099-01-15');
}
async function publicar(p) {
  await p.click('#entry [type=submit]');
  await p.waitForFunction(() => !document.querySelector('#entry [type=submit]').disabled);
}
const tareasEn = (d, carpeta) => [...d.archivos.values()].filter(f => f.parents.includes(carpeta) && f.appProperties.deleItem === '1');

for (const [tipo, marcas] of Object.entries(roles)) {
  test('el área no usa como sección una carpeta Tareas de otro tipo: ' + tipo, { skip: !hayFuente }, async t => {
    const { d, tareas, area, editor, entrar } = await escenario(t);
    // La carpeta antigua contiene una tarea y ahora corresponde a otro espacio.
    tareas.appProperties = marcas();
    const actual = d.crear(editor, 'tareas', area.id);
    const p = await entrar();
    assert.equal(await p.locator('.row-card:has-text("Cartel de la jornada")').count(), 0);
    await preparar(p);
    await publicar(p);
    assert.equal(tareasEn(d, actual).length, 1);
    assert.equal(tareasEn(d, tareas.id).length, 1);
    sinErrores(p);
  });
}

for (const cambio of ['subgrupo', 'carpeta interna', 'sin cambios']) {
  test('al publicar con el formulario abierto se comprueba la sección: ' + cambio, { skip: !hayFuente }, async t => {
    const { d, tareas, entrar } = await escenario(t);
    const p = await entrar();
    await preparar(p);
    const cambia = cambio !== 'sin cambios';
    if (cambia) { tareas.appProperties = roles[cambio](); d.tocar(tareas); }
    await publicar(p);
    assert.equal(tareasEn(d, tareas.id).length, cambia ? 1 : 2);
    assert.equal(await p.isVisible('#editor'), cambia);
    if (cambia) {
      assert.equal(await p.inputValue('#entry [name=title]'), 'Nueva tarea del área');
      assert.ok(await p.innerText('#toast'));
    }
    sinErrores(p);
  });
}
