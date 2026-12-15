import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { randomBytes, createCipheriv } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { cifrar, pedirClave, ITERACIONES } from './cripto.mjs';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const clave = await pedirClave();
const leer = nombre => readFileSync(nombre, 'utf8');

// La llave del tablón viaja dentro de la web cifrada y se conserva entre versiones.
if (!existsSync('fuente/llave')) {
  if (existsSync('tablon.cifrado') || existsSync('fuente.cifrado')) {
    throw new Error('Recupera primero la fuente con descifrar.mjs.');
  }
  const llave = randomBytes(32);
  const iv = randomBytes(12);
  const aes = createCipheriv('aes-256-gcm', llave, iv);
  const inicio = JSON.stringify({items: []});
  const datos = Buffer.concat([iv, aes.update(inicio), aes.final(), aes.getAuthTag()]);
  writeFileSync('fuente/llave', llave.toString('base64'), {mode: 0o600});
  writeFileSync('tablon.cifrado', datos.toString('base64'));
}

const archivos = {};
for (const nombre of ['index.html', 'app.js', 'estilo.css', 'llave']) {
  archivos[nombre] = readFileSync('fuente/' + nombre).toString('base64');
}
const tema=html=>html.replace('{{TEMA}}',()=>leer('herramientas/apariencia.js')).replace('{{TEMA_CSS}}',()=>leer('herramientas/apariencia.css'));
const plantilla = tema(leer('herramientas/acceso.html')).replace('{{ESCUELA}}', () => leer('herramientas/escuela.js'));
function incrustar(html) {
  return html.replace(/(?:herramientas\/marca|areas)\/[a-z]+\.(png|webp)/g, (ruta, tipo) => {
    const bytes = archivos[ruta] || readFileSync(ruta).toString('base64');
    return 'data:image/' + tipo + ';base64,' + bytes;
  });
}
const pagina = incrustar(tema(leer('fuente/index.html'))
  .replace('{{ESTILO}}', () => leer('fuente/estilo.css'))
  .replace('{{APP}}', () => leer('fuente/app.js').replace('{{LLAVE}}', leer('fuente/llave').trim())));
const acceso = incrustar(plantilla).replace('{{DATOS}}', cifrar(pagina, clave)).replace('{{ITERACIONES}}', ITERACIONES);
writeFileSync('fuente.cifrado', cifrar(JSON.stringify(archivos), clave));
writeFileSync('index.html', acceso);
