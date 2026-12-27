// Las instrucciones solo necesitan la carpeta de quien está viendo su propio trabajo.
// Al abrir las entregas, cada lista debe corresponder al permiso actual.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, aviso, nuevaTarea, personales, sinErrores } from './ayuda.mjs';

for (const propia of [false, true]) {
  test('Instrucciones no pide los archivos de otras personas' + (propia ? ' aunque coordine y participe' : ''), { skip: !hayFuente }, async t => {
    const m = await montar(), d = m.drive;
    t.after(() => m.cerrar());
    const area = d.archivos.get(d.ids.comu);
    const coordina = area.permisos.find(x => x.role === 'writer').email;
    const titular = d.archivos.get(d.ids.raiz).permisos.find(x => x.role === 'reader' && d.rol(area, x.email) === 'reader').email;
    const c = await m.entrar(coordina);
    await abrirArea(c, 'comu', 'Tareas');
    const titulo = 'Preparar la reunión';
    await nuevaTarea(c, { titulo, gente: propia ? [titular, coordina] : [titular], avisar: false });
    await aviso(c, 'Tarea asignada');
    sinErrores(c);
    await c.context().close();

    const lista = personales(d, titulo).carpetas;
    const carpeta = quien => lista.find(f => f.appProperties.persona === quien);
    const poner = (cuenta, nombre) => d.crear(cuenta, nombre, carpeta(cuenta).id, { mimeType: 'text/plain', contenido: Buffer.from(nombre) });
    const ajeno = poner(titular, 'Plano.txt'), propio = propia && poner(coordina, 'Programa.txt');
    const inicio = d.registro.length;
    const p = await m.entrar(coordina, { hash: '#tarea=' + carpeta(titular).appProperties.post });
    p.setDefaultTimeout(16000);
    await p.waitForSelector('[data-task-tab="info"][aria-selected="true"]');
    const refrescar = async () => {
      for (let i = 0; i < 2; i++) {
        const leido = p.waitForResponse(r => new URL(r.url()).searchParams.get('q')?.includes('deleCurso'));
        await p.evaluate(() => dispatchEvent(new Event('focus')));
        await leido;
      }
    };
    const lecturas = desde => d.registro.slice(desde).filter(r => r.method === 'GET' && r.q?.includes("'" + carpeta(titular).id + "' in parents")).length;
    await refrescar();
    if (propia) await p.waitForSelector('.panel [data-file="' + propio + '"]');
    const alAbrir = lecturas(inicio);
    await p.click('[data-task-tab="work"]');
    await p.waitForSelector('.work [data-file="' + ajeno + '"]');
    const abierta = lecturas(inicio);
    if (propia) await p.waitForSelector('.work [data-file="' + propio + '"]');
    await p.click('[data-task-tab="info"]');
    await refrescar();
    const vuelta = d.registro.length;
    await refrescar();
    assert.equal(await p.locator('[data-file="' + ajeno + '"]').count(), 0);
    if (propia) await p.waitForSelector('.panel [data-file="' + propio + '"]');
    assert.deepEqual({ alAbrir, alVolver: lecturas(vuelta) }, { alAbrir: 0, alVolver: 0 });
    assert.ok(abierta > alAbrir);
    sinErrores(p);
  });
}
