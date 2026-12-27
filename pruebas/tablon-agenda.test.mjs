
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, sinErrores } from './ayuda.mjs';

async function iniciar(t) {
  const m = await montar();
  t.after(() => m.cerrar());
  const d = m.drive, raiz = d.archivos.get(d.ids.raiz);
  const admin = raiz.permisos.find(r => r.role === 'owner').email;
  const [quien, otra] = raiz.permisos.filter(r => r.role === 'reader' &&
    d.rol(d.archivos.get(d.ids.comu), r.email) === 'reader').map(r => r.email);
  return { m, d, admin, quien, otra };
}

test('al perder la asignación desde Calendario se retira también el título del tablón anterior', { skip: !hayFuente }, async t => {
  const { m, d, quien, otra } = await iniciar(t);
  const tarea = d.archivos.get(d.ids.tareaVieja);
  const cabecera = tarea.contenido.toString().split('\n\n')[0];
  const con = correo => {
    tarea.contenido = Buffer.from(cabecera +
      '\nAsignada a: Estudiante <' + correo + '>\nCarpetas: privadas\n\nInstrucciones');
    d.tocar(tarea);
  };
  con(quien);
  const p = await m.entrar(quien);
  await abrirArea(p, 'comu');
  const aviso = p.locator('#soon [data-task]');
  await aviso.waitFor({ state: 'attached' });
  assert.match(await aviso.textContent(), /Cartel de la jornada/);
  await p.click('#classHead [data-tab=Calendario]');
  const dia = p.locator('.grid button').filter({ hasText: 'Cartel de la jornada' });
  if (!await dia.count()) await p.click('[data-month="1"]');
  await dia.waitFor({ state: 'attached' });
  await dia.click();
  const enlace = p.locator('.agenda [data-task]');
  await enlace.waitFor({ state: 'attached' });
  con(otra);
  await enlace.waitFor({ state: 'detached', timeout: 10000 });
  assert.equal(await dia.count(), 0);
  assert.equal(await aviso.count(), 0);
  await p.click('#classHead [data-tab=Tablón]');
  assert.equal(await aviso.count(), 0);
  sinErrores(p);
});

test('Próximas entregas deja fuera las horas pasadas de hoy sin quitar esas entradas del calendario', { skip: !hayFuente }, async t => {
  const { m, d, admin, quien } = await iniciar(t);
  const fecha = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  for (const [tipo, hora, nombre] of [['Evento', '08:00', 'Ya terminó'], ['Tarea', '09:59', 'Ya venció'],
    ['Tarea', '10:00', 'En plazo'], ['Evento', '10:05', 'En breve'], ['Tarea', '', 'Sin hora']]) {
    const carpeta = tipo === 'Tarea' ? d.ids.comuTareas : d.ids.comuCalendario;
    d.crear(admin, nombre + '.txt', carpeta, { mimeType: 'text/plain', appProperties: { deleItem: '1' },
      contenido: Buffer.from([tipo + ': ' + nombre, 'Creación: ' + fecha, 'Fecha: ' + fecha, 'Hora: ' + hora,
        'Responsable: ', 'Enlace: ', '', 'Texto'].join('\n')) });
  }
  const p = await m.entrar(quien);
  // Misma hora en la zona del navegador, con independencia del reloj del servidor.
  const instante = await p.evaluate(dia => new Date(dia + 'T10:00:30').getTime(), fecha);
  await p.clock.setFixedTime(instante);
  await abrirArea(p, 'comu');
  await p.locator('#soon button', { hasText: 'En plazo' }).waitFor({ state: 'attached' });
  const textos = await p.locator('#soon :is([data-task],[data-day])').evaluateAll(botones => botones.map(b => b.lastChild.textContent));
  assert.deepEqual(textos, ['En plazo', 'En breve', 'Sin hora', 'Cartel de la jornada']);
  await p.clock.setFixedTime(instante + 60000);
  await p.evaluate(() => dispatchEvent(new Event('focus')));
  await p.locator('#soon button', { hasText: 'En plazo' }).waitFor({ state: 'detached', timeout: 8000 });
  await p.locator('#soon button', { hasText: 'En breve' }).click();
  assert.equal(await p.locator('.agenda .row-card').count(), 5);
  sinErrores(p);
});

for (const evento of [false, true]) {
  const destino = evento ? 'dos eventos el mismo día' : 'una entrega pendiente';
  test('una actualización conserva el foco del tablón con ' + destino, { skip: !hayFuente }, async t => {
    const { m, d, admin, quien } = await iniciar(t);
    const fecha = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    if (evento) for (const [hora, titulo] of [['10:00', 'Preparar el aula'], ['11:00', 'Abrir las puertas']]) {
      d.crear(admin, titulo + '.txt', d.ids.comuCalendario, { mimeType: 'text/plain', appProperties: { deleItem: '1' },
        contenido: Buffer.from(['Evento: ' + titulo, 'Creación: ' + fecha, 'Fecha: ' + fecha, 'Hora: ' + hora,
          'Responsable: ', 'Enlace: ', '', 'Texto'].join('\n')) });
    }
    const p = await m.entrar(quien);
    await abrirArea(p, 'comu');
    const aviso = p.locator('#soon button', { hasText: evento ? 'Abrir las puertas' : 'Cartel de la jornada' });
    await aviso.focus();
    assert.ok(await aviso.evaluate(el => el === document.activeElement));
    d.crear(admin, 'Sala.txt', d.ids.comuPublicaciones, { mimeType: 'text/plain', appProperties: { deleItem: '1' },
      contenido: Buffer.from(['Aviso: Cambio de sala', 'Creación: ' + fecha, 'Responsable: ', 'Enlace: ', '', 'Texto'].join('\n')) });
    await p.waitForSelector('#content .notice:has-text("Cambio de sala")', { timeout: 10000 });
    assert.ok(await aviso.evaluate(el => el === document.activeElement));
    await p.keyboard.press('Enter');
    await p.waitForSelector(evento ? '.agenda .row-card:has-text("Abrir las puertas")' : '#task h1:has-text("Cartel de la jornada")');
    sinErrores(p);
  });
}
