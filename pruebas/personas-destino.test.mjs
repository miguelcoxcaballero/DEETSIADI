// Una segunda persona puede reorganizar el curso mientras la primera confirma un cambio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, aceptarGestion, sinErrores } from './ayuda.mjs';

async function preparar(t) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, raiz = d.archivos.get(d.ids.raiz);
  const area = d.archivos.get(d.ids.comu), curso = d.archivos.get(d.ids.curso);
  const cuenta = raiz.permisos.find(p => p.role === 'owner').email;
  const externa = [...d.cuentas.keys()].find(email => !d.rol(raiz, email));
  const coordina = area.permisos.find(p => p.role === 'writer').email;
  const miembro = raiz.permisos.find(p => p.role === 'reader' && d.rol(area, p.email) === 'reader').email;
  const p = await m.entrar(cuenta);
  await abrirArea(p, 'comu', 'Personas');
  await p.waitForSelector('#people .person');
  return { p, d, cuenta, raiz, area, curso, externa, coordina, miembro };
}

async function confirmarEnOtraUbicacion(datos, accion, cambio) {
  const { p, d, cuenta, raiz, area, curso, externa, coordina, miembro } = datos;
  if (accion === 'invitar') {
    await p.click('[data-people=invite][data-leader="1"]');
    await p.fill('#invitePanel .chips input', externa);
    await p.press('#invitePanel .chips input', 'Enter');
    await p.click('#invitePanel [type=submit]');
  } else {
    const subir = accion === 'promover';
    await p.click(`[data-person="${subir ? miembro : coordina}"]`);
    const texto = subir ? 'Hacer coordinador' : accion === 'retirar' ? 'Quitar del área' : 'Pasar a miembro';
    await p.click(`#popMenu button:has-text("${texto}")`);
    await p.click('#ask .primary');
  }
  await p.waitForSelector('#manageAccess[open]');
  const permisos = () => [raiz, area].map(f => f.permisos.map(({ email, role }) => [email, role]));
  const antes = permisos(), avisos = d.correos.length;
  if (cambio === 'curso') curso.parents = [d.crear(cuenta, 'Archivo', null)];
  if (cambio === 'área') area.parents = [d.ids.depo];
  if (cambio === 'papelera') area.trashed = true;
  d.tocar(cambio === 'curso' ? curso : area);
  await aceptarGestion(p);
  await p.waitForSelector('#people.working', { state: 'detached', timeout: 16000 });
  assert.deepEqual(permisos(), antes);
  assert.equal(d.correos.length, avisos);
  await p.waitForFunction(() => /carpeta|curso|área|subgrupo/i.test(document.querySelector('#toast').textContent));
  sinErrores(p);
}

for (const [accion, cambio] of [
  ['invitar', 'área'], ['invitar', 'curso'], ['invitar', 'papelera'],
  ['promover', 'área'], ['retirar', 'curso'], ['pasar a miembro', 'área']
]) {
  test('Personas detiene el cambio de acceso si se mueve la carpeta al confirmar (' + accion + ', ' + cambio + ')',
    { skip: !hayFuente }, async t => confirmarEnOtraUbicacion(await preparar(t), accion, cambio));
}

test('al salir de Personas durante la comprobación se completa el cambio solo en el área de origen',
  { skip: !hayFuente }, async t => {
    const { p, d, area, cuenta, miembro, raiz } = await preparar(t);
    const otra = d.archivos.get(d.ids.depo);
    area.app.add(cuenta);
    await p.click('[data-person="' + miembro + '"]');
    await p.click('#popMenu button:has-text("Hacer coordinador")');
    d.retraso = 300;
    await p.click('#ask .primary');
    await p.click('#home');
    await p.waitForSelector('#course:disabled');
    await p.click('.tile[data-area=depo]');
    await p.waitForSelector('#course:disabled', { state: 'detached', timeout: 25000 });
    assert.equal(d.rol(area, miembro), 'writer');
    assert.equal(d.rol(otra, miembro), 'reader');
    assert.equal(d.rol(raiz, miembro), 'reader');
    assert.equal(d.correos.length, 0);
    sinErrores(p);
  });
