// Otras sesiones pueden cambiar el área mientras Drive prepara cada entrega.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, nuevaTarea, personales, aviso, sinErrores } from './ayuda.mjs';

async function preparar(t) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, raiz = d.archivos.get(d.ids.raiz), area = d.archivos.get(d.ids.comu);
  const admin = raiz.permisos.find(r => r.role === 'owner').email;
  const coordinacion = raiz.permisos.find(r => r.role === 'reader' && d.rol(area, r.email) === 'writer').email;
  const [titular, otra] = raiz.permisos.filter(r => r.role === 'reader' && d.rol(area, r.email) === 'reader').map(r => r.email);
  const p = await m.entrar(admin);
  await abrirArea(p, 'comu', 'Tareas');
  return { p, d, raiz, area, coordinacion, titular, otra, admin };
}

function duranteLaEntrega(d, titular, limitada, cambiar) {
  const atender = d.atender.bind(d);
  let accion = false;
  const permisos = [];
  d.atender = pet => {
    const ruta = new URL(pet.url).pathname, respuesta = atender(pet);
    const propia = personales(d, 'Plano').carpetas.find(f => f.appProperties.persona === titular);
    if (propia && ruta.endsWith('/' + propia.id + '/permissions')) {
      if (pet.method === 'POST' && accion) permisos.push(JSON.parse(pet.body.toString()).emailAddress);
      if (pet.method === 'GET' && propia.limitada === limitada && !accion) {
        accion = true;
        cambiar(propia);
      }
    }
    return respuesta;
  };
  return () => {
    assert.ok(accion, 'No se llegó al cambio de permisos');
    return permisos;
  };
}

for (const [privada, limitada] of [[false, false], [true, false], [true, true]]) {
  test('una baja al asignar una entrega ' + (!privada ? 'visible' : limitada ? 'ya limitada' : 'todavía abierta') +
    ' impide compartirla y avisar', { skip: !hayFuente }, async t => {
      const { p, d, raiz, titular, otra } = await preparar(t);
      const permisos = duranteLaEntrega(d, titular, limitada, () => {
        raiz.permisos = raiz.permisos.filter(r => r.email !== titular);
        d.tocar(raiz);
      });
      await nuevaTarea(p, { titulo: 'Plano', gente: [titular, otra], privada });
      await p.waitForFunction(() => /Tarea asignada|acceso al área|Falta la carpeta/.test(document.querySelector('#toast').textContent));
      const carpetas = personales(d, 'Plano').carpetas;
      const propia = carpetas.find(f => f.appProperties.persona === titular);
      const pendiente = carpetas.find(f => f.appProperties.persona === otra);
      assert.ok(!permisos().includes(titular));
      assert.equal(d.rol(propia, titular), undefined);
      assert.notEqual(propia.appProperties.lista, '1');
      assert.equal(d.rol(pendiente, otra), 'writer');
      assert.equal(pendiente.appProperties.lista, '1');
      assert.deepEqual(d.correos.map(c => c.para), [otra]);
      await aviso(p, 'acceso al área');
      sinErrores(p);
    });
}

for (const limitada of [false, true]) {
  test('al dejar de coordinar ' + (limitada ? 'después' : 'antes') +
    ' de limitar la entrega no se conserva acceso a ella', { skip: !hayFuente }, async t => {
      const { p, d, area, titular, coordinacion } = await preparar(t);
      const permisos = duranteLaEntrega(d, titular, limitada, () => {
        d.dar(area.id, coordinacion, 'reader');
        d.tocar(area);
      });
      await nuevaTarea(p, { titulo: 'Plano', gente: [titular] });
      await aviso(p, 'Tarea asignada');
      const propia = personales(d, 'Plano').carpetas[0];
      assert.ok(!permisos().includes(coordinacion));
      assert.ok(propia.limitada);
      assert.equal(d.rol(propia, coordinacion), undefined);
      assert.equal(d.rol(propia, titular), 'writer');
      assert.deepEqual(d.correos.map(c => c.para), [titular]);
      sinErrores(p);
    });
}

for (const limitada of [false, true]) {
  test('el relevo de coordinación ' + (limitada ? 'al cerrar' : 'al preparar') +
    ' la carpeta mantiene la entrega privada disponible para el equipo actual', { skip: !hayFuente }, async t => {
      const { p, d, area, titular, coordinacion, otra } = await preparar(t);
      const permisos = duranteLaEntrega(d, titular, limitada, () => {
        d.dar(area.id, coordinacion, 'reader');
        d.dar(area.id, otra, 'writer');
        d.tocar(area);
      });
      await nuevaTarea(p, { titulo: 'Plano', gente: [titular] });
      await aviso(p, 'Tarea asignada');
      const propia = personales(d, 'Plano').carpetas[0];
      assert.equal(permisos().filter(e => e === otra).length, 1);
      assert.equal(d.rol(propia, coordinacion), undefined);
      assert.equal(d.rol(propia, otra), 'writer');
      assert.equal(d.rol(propia, titular), 'writer');
      assert.deepEqual(d.correos.map(c => c.para), [titular]);
      sinErrores(p);
    });
}

for (const [nivel, privada, limitada] of [
  ['entrega', false, false], ['tarea', true, true], ['sección', true, false],
  ['área', true, true], ['curso', true, false], ['papelera', true, true]
]) {
  test('el reparto de una tarea se detiene si cambia el destino en Drive al tocar la carpeta de ' + nivel,
    { skip: !hayFuente }, async t => {
      const { p, d, admin, titular } = await preparar(t);
      const externa = d.crear(admin, 'Otra carpeta', null);
      let entrega, version;
      const permisos = duranteLaEntrega(d, titular, limitada, propia => {
        entrega = propia;
        if (nivel === 'papelera') {
          propia.trashed = true;
          d.tocar(propia);
        } else {
          let destino = propia;
          for (const paso of ['entrega', 'tarea', 'sección', 'área', 'curso']) {
            if (nivel === paso) break;
            destino = d.archivos.get(destino.parents[0]);
          }
          destino.parents = [externa];
          d.tocar(destino);
        }
        version = propia.version;
      });
      await nuevaTarea(p, { titulo: 'Plano', gente: [titular], privada });
      await p.waitForFunction(() => /Tarea asignada|acceso al área|Falta la carpeta|ha cambiado|ha movido/.test(document.querySelector('#toast').textContent));
      assert.deepEqual(permisos(), [], 'Se compartió una carpeta después de moverla');
      assert.equal(entrega.version, version);
      assert.notEqual(entrega.appProperties.lista, '1');
      assert.equal(d.correos.length, 0);
      assert.match(await p.locator('#toast').textContent(), /ha cambiado|ha movido/);
      sinErrores(p);
    });
}

for (const quitar of [false, true]) {
  test('editar la tarea no altera una entrega trasladada al ' + (quitar ? 'retirar a su titular' : 'hacerla visible'),
    { skip: !hayFuente }, async t => {
      const { p, d, admin, titular, otra } = await preparar(t);
      await nuevaTarea(p, { titulo: 'Plano', gente: [titular, otra], avisar: false });
      await aviso(p, 'Tarea asignada');
      const externa = d.crear(admin, 'Carpeta compartida', null);
      d.dar(externa, otra, 'reader');
      await p.click('#task [data-options]');
      await p.click('#commands [data-edit]');
      if (quitar) {
        await p.click('#assignOpen');
        await p.uncheck('.pickList input[value="' + titular + '"]');
        await p.click('#assignPanel .primary');
      } else await p.uncheck('[name=private]');
      await p.waitForFunction(() => !document.querySelector('#toast').matches(':popover-open'));
      let entrega, version;
      const permisos = duranteLaEntrega(d, titular, true, propia => {
        entrega = propia;
        entrega.parents = [externa];
        d.tocar(entrega);
        version = entrega.version;
      });
      await p.click('#entry [type=submit]');
      await p.waitForFunction(() => document.querySelector('#toast').matches(':popover-open') &&
        /Tarea asignada|acceso al área|Falta la carpeta|ha cambiado|ha movido/.test(document.querySelector('#toast').textContent));
      assert.deepEqual(permisos(), []);
      assert.equal(entrega.version, version);
      assert.ok(entrega.limitada);
      assert.equal(d.rol(entrega, titular), 'writer');
      assert.equal(d.rol(entrega, otra), undefined);
      assert.match(await p.locator('#toast').textContent(), /ha cambiado|ha movido/);
      sinErrores(p);
    });
}

// El listado de Drive puede tardar en incluir una carpeta recién creada.
// Su ficha y sus permisos ya existen y se pueden consultar por identificador.
for (const caso of ['tarea', 'entrega', 'dos entregas', 'sin acceso', 'en la papelera']) {
  test('el reparto comprueba una carpeta que aún no figura en el listado: ' + caso,
    { skip: !hayFuente }, async t => {
      const { p, d, titular, otra, raiz } = await preparar(t);
      const atender = d.atender.bind(d);
      const asignados = caso === 'dos entregas' ? [titular, otra] : [titular];
      let omitidas = 0, consultada = false;
      d.atender = pet => {
        const url = new URL(pet.url), respuesta = atender(pet);
        if (pet.method !== 'GET') return respuesta;
        const { tareas, carpetas } = personales(d, 'Plano');
        const ausentes = caso === 'tarea' ? tareas : carpetas;
        if (respuesta.files && url.searchParams.get('q')?.includes(' in parents or ')) {
          respuesta.files = respuesta.files.filter(f => {
            if (!ausentes.some(c => c.id === f.id)) return true;
            omitidas++;
            return false;
          });
        }
        if (!consultada && ausentes.some(c => url.pathname.endsWith('/files/' + c.id))) {
          consultada = true;
          if (caso === 'sin acceso') {
            raiz.permisos = raiz.permisos.filter(r => r.email !== titular);
            d.tocar(raiz);
          }
          if (caso === 'en la papelera') {
            ausentes[0].trashed = true;
            d.tocar(ausentes[0]);
            respuesta.trashed = true;
          }
        }
        return respuesta;
      };
      await nuevaTarea(p, { titulo: 'Plano', gente: asignados });
      await p.waitForFunction(() => /Tarea asignada|acceso al área|Falta la carpeta|ha cambiado/.test(document.querySelector('#toast').textContent));
      assert.ok(omitidas > 0);
      assert.ok(consultada, 'Falta verificar la carpeta directamente en Drive');
      const detiene = caso === 'en la papelera' || caso === 'sin acceso';
      const { tareas, carpetas } = personales(d, 'Plano');
      assert.equal(tareas.length, 1);
      assert.equal(carpetas.length, asignados.length);
      assert.deepEqual(d.correos.map(c => c.para).sort(), detiene ? [] : [...asignados].sort());
      for (const dir of carpetas) {
        const email = dir.appProperties.persona;
        assert.equal(dir.appProperties.lista === '1', !detiene);
        if (!detiene) {
          assert.equal(dir.limitada, true);
          assert.equal(d.rol(dir, email), 'writer');
        } else assert.ok(!dir.permisos.some(r => r.email === email));
      }
      sinErrores(p);
    });
}

// Drive también deja coordinar mediante un grupo de Google.
for (const relevo of [false, true]) {
  test('el grupo de Google ' + (relevo ? 'que deja de coordinar pierde' : 'que sigue coordinando conserva') +
    ' el acceso al cerrar la entrega privada', { skip: !hayFuente }, async t => {
      const { p, d, area, titular, coordinacion, otra } = await preparar(t);
      const mostrar = d.permisoVista.bind(d);
      d.permisoVista = (email, rol) => {
        const permiso = mostrar(email, rol);
        if (email === coordinacion) permiso.type = 'group';
        return permiso;
      };
      const permisos = duranteLaEntrega(d, titular, true, carpeta => {
        assert.equal(d.rol(carpeta, coordinacion), 'writer');
        if (relevo) {
          d.dar(area.id, coordinacion, 'reader');
          d.dar(area.id, otra, 'writer');
          d.tocar(area);
        }
      });
      await nuevaTarea(p, { titulo: 'Plano', gente: [titular] });
      await aviso(p, 'Tarea asignada');
      const propia = personales(d, 'Plano').carpetas[0];
      assert.ok(propia.limitada);
      assert.ok(!permisos().includes(coordinacion));
      assert.equal(d.rol(propia, coordinacion), relevo ? undefined : 'writer');
      assert.equal(d.rol(propia, otra), relevo ? 'writer' : undefined);
      assert.equal(d.rol(propia, titular), 'writer');
      assert.deepEqual(d.correos.map(c => c.para), [titular]);
      sinErrores(p);
    });
}

// Una regla colectiva ajena al reparto no acredita la pertenencia de una cuenta.
for (const [tipo, alEditar] of [['group', false], ['domain', false], ['anyone', false], ['group', true]]) {
  test('un permiso compartido no repone el individual al ' + (alEditar ? 'editar' : 'asignar') + ': ' + tipo,
    { skip: !hayFuente }, async t => {
      const { p, d, raiz, titular, otra, coordinacion } = await preparar(t);
      const mostrar = d.permisoVista.bind(d);
      d.permisoVista = (email, rol) => {
        const permiso = mostrar(email, rol);
        if (email === coordinacion) {
          permiso.type = tipo;
          if (tipo !== 'group') {
            delete permiso.emailAddress;
            permiso.role = 'reader';
          }
        }
        return permiso;
      };
      const retirar = carpeta => {
        for (const f of [raiz, carpeta]) {
          f.permisos = f.permisos.filter(r => r.email !== titular);
          d.tocar(f);
        }
      };
      let comprobar;
      if (alEditar) {
        await nuevaTarea(p, { titulo: 'Plano', gente: [titular, otra], avisar: false });
        await aviso(p, 'Tarea asignada');
        const carpeta = personales(d, 'Plano').carpetas.find(f => f.appProperties.persona === titular);
        assert.equal(d.rol(carpeta, titular), 'writer');
        retirar(carpeta);
        await p.click('#task [data-options]');
        await p.click('#commands [data-edit]');
        await p.locator('#toast').evaluate(n => { if (n.matches(':popover-open')) n.hidePopover(); });
        await p.fill('#entry [name=text]', 'Texto corregido');
        await p.click('#entry [type=submit]');
      } else {
        comprobar = duranteLaEntrega(d, titular, true, retirar);
        await nuevaTarea(p, { titulo: 'Plano', gente: [titular, otra] });
      }
      await p.waitForFunction(() => document.querySelector('#toast').matches(':popover-open') &&
        /Tarea asignada|acceso al área|Falta la carpeta/.test(document.querySelector('#toast').textContent));
      const { carpetas } = personales(d, 'Plano');
      const propia = carpetas.find(f => f.appProperties.persona === titular);
      const vigente = carpetas.find(f => f.appProperties.persona === otra);
      assert.equal(d.rol(propia, titular), undefined);
      if (comprobar) assert.ok(!comprobar().includes(titular));
      assert.equal(d.rol(vigente, otra), 'writer');
      assert.deepEqual(d.correos.map(c => c.para), alEditar ? [] : [otra]);
      assert.match(await p.locator('#toast').textContent(), /acceso al área/);
      sinErrores(p);
    });
}
