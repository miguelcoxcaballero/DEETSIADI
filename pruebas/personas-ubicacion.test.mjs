// Guardar nombres es útil dentro del área. Una reorganización no debe sacarlos del curso.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, sinErrores } from './ayuda.mjs';

async function abrirPersonas(t, mover, previa) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, area = d.archivos.get(d.ids.comu), curso = d.archivos.get(d.ids.curso);
  const admin = area.permisos.find(r => r.role === 'owner').email;
  const fuera = d.crear(admin, 'Otro destino', null);
  const anteriores = Buffer.from(JSON.stringify({ v: 1, auto: false, leaders: [], members: [] }));
  const internos = (previa || mover === 'archivos internos') && d.crear(admin, 'Archivos internos', area.id, { appProperties: { intranetData: 'v1' } });
  const lista = previa && d.crear(admin, 'Personas.json', internos, {
    mimeType: 'application/json', contenido: anteriores, app: new Set([admin]),
    appProperties: { deleTipo: 'personas', deleCurso: curso.id, area: 'comu' }
  });
  const p = await m.entrar(admin);
  const atender = d.atender.bind(d);
  let visto = false, movida = false;
  d.atender = pet => {
    const resultado = atender(pet);
    const url = new URL(pet.url);
    if (!visto && pet.method === 'GET' && url.pathname.endsWith('/' + area.id + '/permissions')) {
      visto = true;
      if (mover && mover !== 'archivos internos') {
        const f = mover === 'curso' ? curso : area;
        f.parents = [fuera];
        d.tocar(f);
        movida = true;
      }
    }
    const q = url.searchParams.get('q') || '';
    if (visto && !movida && mover === 'archivos internos' && q.includes(area.id) && q.includes('mimeType')) {
      const dir = d.archivos.get(internos);
      dir.parents = [fuera];
      d.tocar(dir);
      movida = true;
    }
    return resultado;
  };
  await abrirArea(p, 'comu', 'Personas');
  await p.waitForSelector('#people :is(.person,[data-people=retry])');
  // La consulta del curso y la escritura de nombres son independientes.
  // Al guardar, comprobar la respuesta con la lista ya escrita, incluso si Drive tarda.
  await p.waitForResponse(r => {
    if (!r.ok()) return false;
    if (!mover) return [...d.archivos.values()].some(f =>
      f.appProperties.deleTipo === 'personas' && (!previa || f.version > 1));
    const q = new URL(r.url()).searchParams.get('q') || '';
    return movida && q.includes('deleCurso') && !q.includes('deleTipo');
  }, { timeout: 12500 });
  assert.ok(visto);
  const todas = [...d.archivos.values()].filter(f => !f.trashed);
  const listas = todas.filter(f => f.appProperties.deleTipo === 'personas');
  const carpetas = todas.filter(f => f.appProperties.intranetData && f.parents.includes(area.id));
  if (mover) {
    assert.ok(movida);
    if (mover === 'archivos internos') {
      // Una segunda lectura puede crear otra carpeta dentro del área. Solo esa es válida.
      assert.ok(carpetas.length <= 1);
      const nuevas = listas.filter(f => f.id !== lista);
      assert.ok(nuevas.length <= 1);
      for (const f of nuevas) {
        assert.equal(carpetas.length, 1);
        assert.deepEqual(f.parents, [carpetas[0].id]);
        assert.ok(!f.parents.includes(internos));
      }
    } else {
      assert.equal(carpetas.length, previa ? 1 : 0);
      assert.deepEqual(listas.map(f => f.id), previa ? [lista] : []);
    }
    if (previa) {
      const original = d.archivos.get(lista);
      assert.ok(!original.trashed);
      assert.equal(original.version, 1);
      assert.deepEqual(original.contenido, anteriores);
    }
  } else {
    assert.equal(carpetas.length, 1);
    assert.equal(listas.length, 1);
    assert.deepEqual(listas[0].parents, [carpetas[0].id]);
    assert.ok(JSON.parse(listas[0].contenido).leaders.length);
    if (previa) assert.equal(listas[0].id, lista);
  }
  assert.equal(d.correos.length, 0);
  sinErrores(p);
}

for (const previa of [true, false]) {
  const accion = previa ? 'actualiza' : 'crea';
  for (const mover of ['curso', 'área', 'archivos internos']) {
    test('Personas no ' + accion + ' la lista si se mueve la carpeta de ' + mover + ' al abrirla',
      { skip: !hayFuente }, t => abrirPersonas(t, mover, previa));
  }
  test('Personas ' + accion + ' la lista en los archivos internos del área vigente',
    { skip: !hayFuente }, t => abrirPersonas(t, '', previa));
}
