// Un vídeo grande se sube por partes, enseña el avance y sobrevive a un corte de red.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { montar, hayFuente } from './montaje.mjs';
import { abrirArea, abrirTarea, nuevaTarea, seguro, aviso, sinErrores } from './ayuda.mjs';
const huella = b => createHash('sha256').update(b).digest('hex');

test('un archivo de 30 MB llega entero aunque se corte la conexión', { skip: !hayFuente }, async t => {
  const m = await montar(), dir = mkdtempSync(join(tmpdir(), 'grande-'));
  t.after(async () => { rmSync(dir, { recursive: true, force: true }); await m.cerrar(); });
  const datos = randomBytes(30 * 1024 * 1024), ruta = join(dir, 'jornada.mp4');
  writeFileSync(ruta, datos);
  const c = await seguro(await m.entrar('coordina@example.com'));
  await abrirArea(c, 'comu', 'Tareas');
  await nuevaTarea(c, { titulo: 'Vídeo', gente: ['ana@example.com'], privada: false });
  await aviso(c, 'Tarea asignada');
  const a = await seguro(await m.entrar('ana@example.com', { ancho: 390, alto: 844, movil: true }));
  await abrirArea(a, 'comu', 'Tareas');
  await abrirTarea(a, 'Vídeo');
  await a.waitForSelector('[data-attach]');
  m.drive.cortes = [2]; m.drive.retraso = 60;
  const vistos = await a.evaluateHandle(() => { const v = new Set(); new MutationObserver(() => { const n = document.querySelector('.loadingFile small'); if (n) v.add(n.textContent); }).observe(document.body, { subtree: true, childList: true, characterData: true }); return v; });
  await a.click('[data-attach]');
  const elegir = a.waitForEvent('filechooser');
  await a.click('#popMenu button:has-text("Subir")');
  await (await elegir).setFiles(ruta);
  await a.waitForSelector('.attach:not(.loadingFile):has-text("jornada.mp4")', { timeout: 40000 });
  const f = [...m.drive.archivos.values()].filter(x => x.name === 'jornada.mp4');
  assert.equal(f.length, 1);
  assert.equal(huella(f[0].contenido), huella(datos));
  assert.ok((await vistos.evaluate(v => v.size)) >= 3, 'enseña el avance');
  sinErrores(a);
});
