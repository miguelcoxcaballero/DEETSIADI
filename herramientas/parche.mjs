// Intercambio de cambios sobre fuente/ sin publicarlos en claro.
//   node herramientas/parche.mjs crear nombre     guarda parches/nombre.cifrado con lo que has cambiado
//   node herramientas/parche.mjs ver nombre       muestra un parche
//   node herramientas/parche.mjs aplicar nombre   lo aplica sobre tu fuente/
import { mkdtempSync, mkdirSync, cpSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cifrar, descifrar, pedirClave } from './cripto.mjs';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const [accion, nombre] = process.argv.slice(2);
if (!['crear', 'ver', 'aplicar'].includes(accion) || !/^[a-z0-9-]{1,60}$/.test(nombre || '')) {
  console.error('Uso: node herramientas/parche.mjs crear|ver|aplicar nombre-en-minusculas');
  process.exit(1);
}
const archivo = join('parches', nombre + '.cifrado');
const clave = await pedirClave();
if (accion !== 'crear') {
  const diff = descifrar(readFileSync(archivo, 'utf8'), clave).toString();
  if (accion === 'ver') process.stdout.write(diff);
  else {
    if (/^(?:---|\+\+\+) (?!\/dev\/null)[ab]\/(?:.*\/)?(?:llave|\.\.)(?:\/|\s|$)/m.test(diff)) throw new Error('El parche toca archivos no permitidos.');
    const r = spawnSync('git', ['apply', '--unsafe-paths', '--directory=fuente', '--reject', '--whitespace=nowarn', '-'], { input: diff, encoding: 'utf8' });
    process.stdout.write(r.stdout + r.stderr);
    process.exit(r.status);
  }
} else {
  const tmp = mkdtempSync(join(tmpdir(), 'parche-'));
  try {
    const base = JSON.parse(descifrar(readFileSync('fuente.cifrado', 'utf8'), clave));
    mkdirSync(join(tmp, 'a'));
    for (const [ruta, b64] of Object.entries(base)) if (ruta !== 'llave') writeFileSync(join(tmp, 'a', ruta), Buffer.from(b64, 'base64'));
    cpSync('fuente', join(tmp, 'b'), { recursive: true });
    rmSync(join(tmp, 'b', 'llave'), { force: true });
    const r = spawnSync('git', ['diff', '--no-index', '--no-prefix', '--src-prefix=', '--dst-prefix=', 'a', 'b'], { cwd: tmp, encoding: 'utf8', maxBuffer: 1 << 28 });
    if (!r.stdout) { console.error('No hay cambios en fuente/.'); process.exit(1); }
    if (!existsSync('parches')) mkdirSync('parches');
    writeFileSync(archivo, cifrar(r.stdout, clave));
    console.log('Guardado ' + archivo);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}
