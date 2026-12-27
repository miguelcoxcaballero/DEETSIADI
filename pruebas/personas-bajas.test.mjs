// Una segunda persona puede volver a dar acceso mientras se localizan los permisos de otros cursos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { sinErrores } from './ayuda.mjs';

async function baja(t, solicitud) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, raiz = d.archivos.get(d.ids.raiz), area = d.archivos.get(d.ids.comu);
  const admin = raiz.permisos.find(r => r.role === 'owner').email;
  const email = [...d.cuentas.keys()].find(e => !d.rol(raiz, e));
  const coordina = area.permisos.find(r => r.role === 'writer').email;
  d.dar(area.id, email, 'reader');
  if (solicitud) {
    const destino = d.crear(coordina, 'Archivos internos', area.id, { appProperties: { intranetData: 'v1' } });
    d.crear(coordina, 'Alta pendiente.json', destino, {
      mimeType: 'application/json', contenido: Buffer.from('{}'), appProperties: {
        deleTipo: 'alta', deleCurso: d.ids.curso, area: 'comu', persona: email
      }
    });
  } else d.dar(raiz.id, email, 'reader');
  const carpetas = Array.from({ length: 11 }, (_, i) => {
    const id = d.crear(admin, 'Equipo ' + i, area.id, { limitada: true });
    d.dar(id, email, 'writer');
    return d.archivos.get(id);
  });
  for (const f of d.archivos.values()) f.app.add(admin);
  const p = await m.entrar(admin);
  if (solicitud) await p.waitForSelector('#membersLink .count');
  await p.click('#membersLink');
  if (solicitud) await p.click('[data-request][data-accept=""]');
  else {
    await p.click('[data-person="' + email + '"]');
    await p.click('#popMenu button:has-text("Quitar de la intranet")');
  }
  return { p, d, raiz, area, email, carpetas };
}

for (const solicitud of [false, true]) {
  for (const momento of ['al buscar', 'a mitad', 'sin alta posterior']) {
    test((solicitud ? 'Rechazar la solicitud' : 'Quitar de la intranet') + ' con otra sesión, ' + momento,
      { skip: !hayFuente }, async t => {
        const { p, d, raiz, area, email, carpetas } = await baja(t, solicitud);
        const atender = d.atender.bind(d);
        let buscando = false, alta = false, cambios = 0;
        const volver = () => {
          assert.equal(d.rol(raiz, email), undefined);
          alta = true;
          d.dar(raiz.id, email, 'reader');
          d.dar(area.id, email, 'writer');
          for (const f of carpetas) d.dar(f.id, email, 'writer');
          d.tocar(raiz);
          d.tocar(area);
        };
        d.atender = pet => {
          const url = new URL(pet.url), respuesta = atender(pet);
          if (!buscando && pet.method === 'GET' && url.searchParams.get('q')?.includes('in writers')) {
            buscando = true;
            if (momento === 'al buscar') volver();
          }
          if (buscando && pet.method === 'DELETE' && url.pathname.includes('/permissions/')) {
            cambios++;
            if (!alta && momento === 'a mitad') volver();
          }
          return respuesta;
        };
        await p.click('#ask .primary');
        await p.waitForFunction(() => /Solicitud rechazada|ya no está en|ha cambiado/.test(document.querySelector('#toast').textContent),
          null, { timeout: 24000 });
        assert.ok(buscando);
        assert.equal(alta, momento !== 'sin alta posterior');
        assert.equal(d.rol(raiz, email), alta ? 'reader' : undefined);
        if (alta) {
          if (momento === 'al buscar') assert.equal(cambios, 0);
          else assert.ok(cambios >= 1 && cambios <= 5, 'solo las operaciones en curso');
          assert.ok(carpetas.filter(f => d.rol(f, email) === 'writer').length >= carpetas.length - 4);
          assert.match(await p.locator('#toast').textContent(), /ha cambiado/);
        } else {
          assert.ok(carpetas.every(f => !d.rol(f, email)));
          assert.equal(d.rol(area, email), undefined);
        }
        assert.equal(d.correos.length, 0);
        sinErrores(p);
      });
  }
}

for (const solicitud of [false, true]) {
  for (const traslado of ['carpeta', 'archivo', 'carpeta superior']) {
    test((solicitud ? 'Rechazar la solicitud' : 'Quitar de la intranet') + ' deja intactos los permisos fuera de la intranet al mover la ' +
      (traslado === 'archivo' ? 'ficha' : traslado), { skip: !hayFuente }, async t => {
        const { p, d, raiz, email, carpetas } = await baja(t, solicitud);
        const admin = raiz.permisos.find(r => r.role === 'owner').email;
        const carpeta = carpetas.at(-1), fuera = d.crear(admin, 'Archivo aparte', null);
        const id = traslado === 'carpeta' ? carpeta.id : d.crear(admin, 'Informe.txt', carpeta.id, {
          mimeType: 'text/plain', contenido: Buffer.from('Ejemplo'), app: new Set([admin])
        });
        d.dar(id, email, 'writer');
        const destino = d.archivos.get(id);
        const atender = d.atender.bind(d);
        let movido = false, cambios = 0;
        d.atender = pet => {
          const url = new URL(pet.url), respuesta = atender(pet);
          if (!movido && pet.method === 'GET' && url.pathname.endsWith('/' + id + '/permissions')) {
            const trasladado = traslado === 'carpeta superior' ? carpeta : destino;
            trasladado.parents = [fuera];
            d.tocar(trasladado);
            movido = true;
          }
          if (movido && pet.method === 'DELETE' && url.pathname.includes('/' + id + '/permissions/')) cambios++;
          return respuesta;
        };
        await p.click('#ask .primary');
        await p.waitForFunction(() => /Solicitud rechazada|ya no está en/.test(document.querySelector('#toast').textContent),
          null, { timeout: 24000 });
        assert.ok(movido);
        assert.equal(cambios, 0);
        assert.equal(d.rol(destino, email), 'writer');
        assert.equal(d.rol(raiz, email), undefined);
        assert.ok(carpetas.slice(0, -1).every(f => !d.rol(f, email)));
        assert.equal(d.correos.length, 0);
        sinErrores(p);
      });
  }
}
