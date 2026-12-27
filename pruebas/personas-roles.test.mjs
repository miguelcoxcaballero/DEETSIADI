// La segunda coordinación puede cambiar el acceso durante la confirmación o la vuelta de Google.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, aceptarGestion, aviso, nuevaTarea, personales, sinErrores } from './ayuda.mjs';

async function abrir(t, seccion, accion) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, raiz = d.archivos.get(d.ids.raiz), area = d.archivos.get(d.ids.comu);
  const admin = raiz.permisos.find(r => r.role === 'owner').email;
  const email = raiz.permisos.find(r => r.role === 'reader' && d.rol(area, r.email) === 'reader').email;
  const carpeta = seccion === 'área' ? area : raiz;
  if (accion === 'rebajar') d.dar(carpeta.id, email, 'writer');
  if (seccion === 'área' && accion === 'quitar') d.dar(carpeta.id, email, 'reader');
  const p = await m.entrar(admin);
  if (seccion === 'área') await abrirArea(p, 'comu', 'Personas');
  else await p.click('#membersLink');
  await p.click('[data-person="' + email + '"]');
  const texto = accion === 'subir' ? (seccion === 'área' ? 'Hacer coordinador' : 'Hacer administrador') :
    accion === 'rebajar' ? 'Pasar a miembro' : seccion === 'área' ? 'Quitar del área' : 'Quitar de la intranet';
  await p.click('#popMenu button:has-text("' + texto + '")');
  await p.click('#ask .primary');
  await p.waitForSelector('#manageAccess[open]');
  return { p, d, raiz, area, carpeta, email };
}

for (const seccion of ['área', 'intranet']) {
  for (const [accion, cambio] of [['subir', 'baja'], ['quitar', 'promoción'], ['rebajar', 'baja']]) {
    test('se respeta la ' + cambio + ' de otra persona al ' + accion + ' un permiso de ' + seccion,
      { skip: !hayFuente }, async t => {
        const { p, d, raiz, area, carpeta, email } = await abrir(t, seccion, accion);
        if (cambio === 'promoción') d.dar(carpeta.id, email, 'writer');
        else for (const f of [raiz, area]) f.permisos = f.permisos.filter(r => r.email !== email);
        d.tocar(raiz);
        d.tocar(area);
        const roles = () => [raiz, area].map(f => f.permisos.filter(r => r.email === email).map(r => r.role));
        const antes = roles();
        let cambios = 0;
        const atender = d.atender.bind(d);
        d.atender = pet => {
          if (pet.method !== 'GET' && new URL(pet.url).pathname.includes('/permissions')) cambios++;
          return atender(pet);
        };
        await aceptarGestion(p);
        await p.waitForSelector('#people.working', { state: 'detached', timeout: 16000 });
        assert.deepEqual(roles(), antes);
        assert.equal(cambios, 0);
        assert.equal(d.correos.length, 0);
        await aviso(p, 'ha cambiado');
        await p.waitForSelector('[data-person="' + email + '"][data-leader="1"]', {
          state: cambio === 'promoción' ? 'visible' : 'detached'
        });
        sinErrores(p);
      });
  }
}

for (const baja of [true, false]) {
  test('el segundo permiso de una tarea privada ' + (baja ? 'respeta la baja posterior' : 'continúa el cambio ya hecho en Drive'),
    { skip: !hayFuente }, async t => {
      const m = await montar();
      t.after(() => m.cerrar());
      const d = m.drive, raiz = d.archivos.get(d.ids.raiz), area = d.archivos.get(d.ids.comu);
      const admin = raiz.permisos.find(r => r.role === 'owner').email;
      const [email, estudiante] = raiz.permisos.filter(r => r.role === 'reader' && d.rol(area, r.email) === 'reader').map(r => r.email);
      const p = await m.entrar(admin);
      await abrirArea(p, 'comu', 'Tareas');
      await nuevaTarea(p, { titulo: 'Material', gente: [estudiante] });
      await aviso(p, 'Tarea asignada');
      const privada = personales(d, 'Material').carpetas[0];
      area.app.add(admin);
      privada.app.delete(admin);
      await p.click('#classHead [data-tab=Personas]');
      await p.click('[data-person="' + email + '"]');
      await p.click('#popMenu button:has-text("Hacer coordinador")');
      await p.click('#ask .primary');
      await p.waitForSelector('#manageAccess[open]');
      assert.equal(d.rol(area, email), 'writer');
      assert.equal(d.rol(privada, email), undefined);
      if (baja) {
        area.permisos = area.permisos.filter(r => r.email !== email);
        d.tocar(area);
      }
      await aceptarGestion(p);
      await p.waitForSelector('#people.working', { state: 'detached', timeout: 16000 });
      assert.equal(d.rol(area, email), baja ? 'reader' : 'writer');
      assert.equal(d.rol(privada, email), baja ? undefined : 'writer');
      await aviso(p, baja ? 'ha cambiado' : 'ya coordina');
      sinErrores(p);
    });
}

for (const sigue of [false, true]) {
  test('la lectura heredada ' + (sigue ? 'permite promover a quien sigue en el área' : 'no basta para promover a quien ya salió del área'),
    { skip: !hayFuente }, async t => {
      const { p, d, area, email } = await abrir(t, 'área', 'subir');
      const lista = [...d.archivos.values()].find(f => f.appProperties?.deleTipo === 'personas' && f.appProperties.area === 'comu');
      assert.ok(lista);
      const actualizado = JSON.parse(lista.contenido);
      actualizado.auto = false;
      actualizado.members = actualizado.members.filter(r => (r.email === email) === sigue);
      lista.contenido = Buffer.from(JSON.stringify(actualizado));
      d.tocar(lista);
      assert.equal(d.rol(area, email), 'reader');
      await aceptarGestion(p);
      await p.waitForSelector('#people.working', { state: 'detached', timeout: 16000 });
      assert.equal(d.rol(area, email), sigue ? 'writer' : 'reader');
      await aviso(p, sigue ? 'ya coordina' : 'ha cambiado');
      if (!sigue) await p.waitForSelector('[data-person="' + email + '"]', { state: 'detached' });
      sinErrores(p);
    });
}

test('el identificador de otra cuenta con el mismo correo no recibe el permiso anterior',
  { skip: !hayFuente }, async t => {
    const { p, d, email, raiz } = await abrir(t, 'intranet', 'subir');
    const vista = d.permisoVista.bind(d);
    d.permisoVista = (e, rol) => {
      const r = vista(e, rol);
      return e === email ? { ...r, id: r.id + 'nueva' } : r;
    };
    await aceptarGestion(p);
    await p.waitForSelector('#people.working', { state: 'detached', timeout: 16000 });
    assert.equal(d.rol(raiz, email), 'reader');
    assert.equal(d.correos.length, 0);
    await aviso(p, 'ha cambiado');
    sinErrores(p);
  });
