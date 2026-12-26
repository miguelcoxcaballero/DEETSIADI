import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { randomBytes, createCipheriv, createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { cifrar, descifrar, pedirClave, ITERACIONES } from './cripto.mjs';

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
// Los módulos opcionales se añaden a la aplicación en este orden.
const modulos = ['clase.js', 'zip.js'], estilos = ['estilo.css', 'clase.css', 'zip.css'];
for (const nombre of ['index.html', 'app.js', 'estilo.css', 'llave', 'clase.js', 'clase.css', 'zip.js', 'zip.css', 'instancia.json', 'portada.json', 'portada.svg']) {
  if (existsSync('fuente/' + nombre)) archivos[nombre] = readFileSync('fuente/' + nombre).toString('base64');
}
// Los lectores de documentos se cargan aparte; su huella impide usar uno que no sea el de esta versión.
const visores = Object.fromEntries((existsSync('visor') ? readdirSync('visor') : []).filter(n => n.endsWith('.js')).map(n => [n.slice(0, -3), 'sha256-' + createHash('sha256').update(readFileSync('visor/' + n)).digest('base64')]));
const unir = nombres => nombres.filter(n => existsSync('fuente/' + n)).map(n => leer('fuente/' + n)).join('\n');
// Solo el nombre visible de la organización sale del código cifrado.
const instancia = existsSync('fuente/instancia.json') ? JSON.parse(leer('fuente/instancia.json')) : {};
const seguro = texto => String(texto || '').replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
const letra = readFileSync('herramientas/google-sans.woff2').toString('base64');
// Lo que se ve en el acceso antes de iniciar sesión. Va sin cifrar: es la pantalla pública.
const portada = existsSync('fuente/portada.json') ? { ...JSON.parse(leer('fuente/portada.json')), ...(existsSync('fuente/portada.svg') ? { svg: leer('fuente/portada.svg') } : {}) } : null;
const enPagina = datos => JSON.stringify(datos).replaceAll('<', '\\u003c');
const tema=html=>html.replace('{{TEMA}}',()=>leer('herramientas/apariencia.js')).replace('{{TEMA_CSS}}',()=>leer('herramientas/apariencia.css'))
  .replaceAll('{{LETRA}}',()=>letra).replaceAll('{{ORGANIZACION}}',()=>seguro(instancia.organizacion||'Intranet')).replaceAll('{{SUBTITULO}}',()=>seguro(instancia.subtitulo));
const plantilla = tema(leer('herramientas/acceso.html')).replace('/*{{PORTADA}}*/null',()=>enPagina(portada));
const pagina = tema(leer('fuente/index.html'))
  .replace('{{ESTILO}}', () => unir(estilos))
  .replace('{{APP}}', () => leer('fuente/app.js').replace('/*{{MODULOS}}*/', () => unir(modulos)).replace('/*{{VISORES}}*/{}', () => JSON.stringify(visores))
    .replace('{{INSTANCIA}}', () => JSON.stringify(instancia)).replace('{{LLAVE}}', leer('fuente/llave').trim()));
// Un icono que no existe se nota aquí y no en la pantalla de nadie.
const iconos = new Set([...(/const icons = \{([\s\S]*?)\n\};/.exec(pagina)?.[1] || '').matchAll(/^  (\w+):/gm)].map(m => m[1]));
const pedidos = [...pagina.matchAll(/\bicon\('(\w+)'\)|data-(?:icon|glyph)="?(\w+)|\bempty\('[^']*',('?)([^',)]*)\3/g)];
const sueltos = [...new Set(pedidos.map(m => m[1] || m[2] || (m[3] ? m[4] : '')).filter(n => n && !iconos.has(n)))];
if (iconos.size && sueltos.length) throw new Error('Faltan iconos: ' + sueltos.join(', '));
// La pestaña conserva brevemente la clave derivada, nunca la contraseña.
// Reutilizamos la sal de esta instalación solo si la clave sigue siendo válida.
// Cada publicación usa un IV nuevo y el archivo de fuentes tiene su propia sal.
function salDeAcceso() {
  if (!existsSync('index.html')) return;
  const anterior = leer('index.html').match(/const (?:datosBase64 = |datos = Uint8Array\.from\(atob\()'([A-Za-z0-9+/=]+)'/)?.[1];
  if (!anterior) return;
  try {
    descifrar(anterior, clave);
    return Buffer.from(anterior, 'base64').subarray(0, 16);
  } catch {
    // Al cambiar la contraseña se inicia una nueva sesión.
    return;
  }
}
const acceso = plantilla.replace('{{DATOS}}', cifrar(pagina, clave, salDeAcceso())).replace('{{ITERACIONES}}', ITERACIONES);
writeFileSync('fuente.cifrado', cifrar(JSON.stringify(archivos), clave));
writeFileSync('index.html', acceso);
