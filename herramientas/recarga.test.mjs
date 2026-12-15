import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, cpSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { descifrar } from './cripto.mjs';

test('La recarga sobrevive a una publicación y caduca al cambiar la contraseña', t => {
  const root = mkdtempSync(join(tmpdir(), 'recarga-'));
  t.after(() => rmSync(root, {recursive:true, force:true}));
  cpSync(new URL('./', import.meta.url), join(root, 'herramientas'), {recursive:true});
  mkdirSync(join(root, 'fuente'));
  for (const file of ['app.js', 'estilo.css']) writeFileSync(join(root, 'fuente', file), '');
  function publicar(texto, clave) {
    writeFileSync(join(root, 'fuente/index.html'), texto);
    execFileSync(process.execPath, ['herramientas/cifrar.mjs'], {
      cwd:root, env:{...process.env, DEETSIADI_CLAVE:clave}
    });
    const html = readFileSync(join(root, 'index.html'), 'utf8');
    const data = html.match(/const datos = Uint8Array\.from\(atob\('([^']+)'/)[1];
    assert.equal(descifrar(data, clave).toString(), texto);
    const bytes = Buffer.from(data, 'base64');
    return {salt:bytes.subarray(0,16), iv:bytes.subarray(16,28), data};
  }
  const first = publicar('primera', 'prueba');
  const next = publicar('segunda', 'prueba');
  assert.deepEqual(next.salt, first.salt);
  assert.notDeepEqual(next.iv, first.iv);
  const rotated = publicar('tercera', 'otra');
  assert.notDeepEqual(rotated.salt, next.salt);
  assert.throws(() => descifrar(rotated.data, 'prueba'));
});
