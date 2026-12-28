// El menú y el cuadro de nombre pueden llevar abiertos mientras se actualiza Drive.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, seguro, sinErrores, aceptarGestion } from './ayuda.mjs';

const nombre = 'Boceto.txt', nuevo = 'Proyecto.txt', corregido = 'Corrección.txt';
async function abrir(t, carpeta = false) {
  const m = await montar(), d = m.drive;
  t.after(() => m.cerrar());
  const area = d.archivos.get(d.ids.comu);
  const usuario = area.permisos.find(r => r.role === 'writer').email;
  const fuera = d.crear(usuario, 'Curso anterior', null);
  const dir = d.archivos.get(d.crear(usuario, 'Trabajo', area.id));
  const ficha = d.archivos.get(d.crear(usuario, nombre, dir.id, carpeta ? {} : { mimeType: 'text/plain', contenido: Buffer.from('Versión inicial') }));
  ficha.app.add(usuario);
  const p = await seguro(await m.entrar(usuario, { ancho: 390, alto: 844, movil: true }));
  await abrirArea(p, 'comu', 'Archivos');
  await p.click('.fileOpen:has-text("Trabajo")');
  await p.locator('.fileRow').filter({ hasText: nombre }).locator('.fileMore').tap();
  return { p, d, usuario, fuera, dir, ficha };
}

async function intentar(p, d, ficha, accion) {
  const tocar = d.tocar.bind(d);
  let escrituras = 0, notificar;
  const escritura = new Promise(resolve => { notificar = resolve; });
  d.tocar = f => {
    tocar(f);
    if (f.id === ficha.id) { escrituras++; notificar(); }
  };
  await accion();
  await Promise.race([escritura, p.waitForSelector('#toast:popover-open:not(:has(button))', { timeout: 8000 })]);
  return escrituras;
}

for (const accion of ['cambiar el nombre', 'mandar a la papelera']) {
  const editar = accion === 'cambiar el nombre';
  const casos = ['archivo movido', 'carpeta movida', 'otro nombre', 'otra versión', 'subgrupo', 'sin cambios', 'movido al autorizar', 'sin cambios al autorizar'];
  if (editar) casos.push('nombre ocupado');
  for (const caso of casos) test('antes de ' + accion + ' desde Archivos: ' + caso, { skip: !hayFuente }, async t => {
    const { p, d, usuario, fuera, dir, ficha } = await abrir(t, caso === 'subgrupo');
    if (editar) {
      await p.click('#popMenu button:has-text("Cambiar nombre")');
      await p.fill('#askName input', nuevo);
    }
    const confirmar = () => p.click(editar ? '#askName .primary' : '#popMenu button:has-text("Eliminar")');
    const autorizar = caso.endsWith('al autorizar'), vigente = caso.startsWith('sin cambios');
    if (autorizar) {
      ficha.app.delete(usuario);
      await confirmar();
      await p.waitForSelector('#manageAccess[open]');
    }
    if (caso === 'archivo movido' || caso === 'movido al autorizar') ficha.parents = [fuera];
    if (caso === 'carpeta movida') dir.parents = [fuera];
    if (caso === 'otro nombre') ficha.name = corregido;
    if (caso === 'otra versión') ficha.contenido = Buffer.from('Revisión de otro equipo');
    if (caso === 'subgrupo') ficha.appProperties.subgroupId = 'sub-nuevo';
    if (caso === 'nombre ocupado') d.crear(usuario, nuevo, dir.id);
    if (caso === 'otra versión') d.tocar(ficha);
    const escrituras = await intentar(p, d, ficha, autorizar ? () => aceptarGestion(p) : confirmar);
    assert.equal(escrituras, Number(vigente));
    assert.equal(ficha.name, caso === 'otro nombre' ? corregido : editar && vigente ? nuevo : nombre);
    assert.equal(!!ficha.trashed, !editar && vigente);
    sinErrores(p);
  });
}

for (const caso of ['sin cambios', 'otra carpeta', 'sin permiso para restaurar', 'solo permiso de restaurar']) {
  test('Deshacer en Archivos: ' + caso, { skip: !hayFuente }, async t => {
    const { p, d, fuera, ficha } = await abrir(t);
    await p.click('#popMenu button:has-text("Eliminar")');
    await p.waitForSelector('#toast button');
    assert.equal(ficha.trashed, true);
    if (caso === 'otra carpeta') ficha.parents = [fuera];
    const permitir = caso === 'sin cambios' || caso === 'solo permiso de restaurar';
    // Drive puede distinguir la edición del permiso para sacar de la papelera.
    if (caso.includes('permiso')) {
      const vista = d.vista.bind(d);
      d.vista = (f, usuario) => {
        const dato = vista(f, usuario);
        if (f.id === ficha.id && f.trashed) {
          dato.capabilities.canEdit = !permitir;
          dato.capabilities.canUntrash = permitir;
        }
        return dato;
      };
    }
    const escrituras = await intentar(p, d, ficha, () => p.click('#toast button'));
    assert.equal(escrituras, Number(permitir));
    assert.equal(ficha.trashed, !permitir);
    sinErrores(p);
  });
}
