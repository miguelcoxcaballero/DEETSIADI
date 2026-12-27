// Si el primer adjunto se subió, solo se puede reutilizar en el segundo intento mientras siga en su carpeta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, seguro, sinErrores } from './ayuda.mjs';

for (const caso of ['misma área', 'otra área', 'archivo retirado', 'archivo trasladado',
  'carpeta trasladada', 'sección trasladada', 'área trasladada', 'otra área tras mover el archivo',
  'falló el aviso', 'falló el aviso y se retiró el archivo', 'falló el aviso y se movió Material']) {
  test('tras un fallo parcial se comprueba lo que ya se había subido: ' + caso, { skip: !hayFuente }, async t => {
    const m = await montar();
    t.after(() => m.cerrar());
    const d = m.drive;
    const titular = d.archivos.get(d.ids.curso).permisos.find(r => r.role === 'owner').email;
    const p = await seguro(await m.entrar(titular));
    const fuera = d.crear(titular, 'Otro espacio', null);
    await abrirArea(p, 'comu');
    await p.click('.announce');
    const titulo = 'Preparar el viaje';
    await p.fill('#entry [name=title]', titulo);
    const archivos = nombre => [...d.archivos.values()].filter(f => f.name === nombre);
    const adjunto = name => ({ name, mimeType: 'text/plain', buffer: Buffer.from('Prueba') });
    await p.setInputFiles('#materialInput', [adjunto('Plano.txt'), adjunto('Ruta.txt')]);

    const alGuardar = caso.startsWith('falló el aviso');
    let corte = false;
    const atender = d.atender.bind(d);
    d.atender = pet => {
      if (!corte && pet.method === 'POST' && pet.body?.includes(alGuardar ? '"deleItem"' : 'Ruta.txt')) {
        corte = true;
        throw Object.assign(new Error('Subida rechazada'), { status: 400, reason: 'invalid' });
      }
      return atender(pet);
    };
    const publicar = async () => {
      await p.click('#entry [type=submit]');
      await p.waitForFunction(() => !document.querySelector('#entry').inert);
    };
    await publicar();
    if (!alGuardar) await p.waitForSelector('#materialList li.failed');
    assert.ok(corte);
    assert.equal(archivos('Plano.txt').length, 1);
    assert.equal(archivos('Ruta.txt').length, alGuardar ? 1 : 0);
    const [primero] = archivos('Plano.txt');
    const carpeta = d.archivos.get(primero.parents[0]);
    const mover = f => { f.parents = [fuera]; d.tocar(f); };
    if (caso === 'archivo retirado' || caso.endsWith('se retiró el archivo')) { primero.trashed = true; d.tocar(primero); }
    if (caso.startsWith('otra área')) await p.selectOption('#entry [name=area]', 'depo');
    if (caso === 'archivo trasladado' || caso === 'otra área tras mover el archivo') mover(primero);
    if (caso === 'carpeta trasladada' || caso.endsWith('se movió Material')) mover(carpeta);
    if (caso === 'sección trasladada') mover(d.archivos.get(d.ids.comuPublicaciones));
    if (caso === 'área trasladada') mover(d.archivos.get(d.ids.comu));
    const origen = primero.parents[0];
    await publicar();
    assert.equal(archivos('Plano.txt').length, 1);
    if (caso === 'misma área' || caso === 'otra área' || caso === 'falló el aviso') {
      await p.waitForSelector('#editor', { state: 'hidden' });
      const [segundo] = archivos('Ruta.txt');
      assert.equal(archivos('Ruta.txt').length, 1);
      assert.equal(primero.parents[0], segundo.parents[0]);
      const seccion = caso === 'otra área' ? d.ids.depoPublicaciones : d.ids.comuPublicaciones;
      assert.equal(d.archivos.get(primero.parents[0]).parents[0], seccion);
    } else {
      assert.equal(primero.parents[0], origen);
      assert.equal(archivos('Ruta.txt').length, alGuardar ? 1 : 0);
      assert.equal(await p.isVisible('#editor'), true);
      assert.equal(await p.inputValue('#entry [name=title]'), titulo);
      assert.equal(await p.locator('#materialList li').count(), 2);
    }
    sinErrores(p);
  });
}
