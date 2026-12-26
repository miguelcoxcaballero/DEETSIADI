// Compila la intranet con datos inventados y la abre contra el Drive simulado.
import { mkdtempSync, cpSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { randomBytes, createCipheriv } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Drive } from './drive.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const raiz = fileURLToPath(new URL('../', import.meta.url));
export const hayFuente = existsSync(join(raiz, 'fuente/app.js'));
export const GENTE = {
  'direccion@example.com': 'Marta Soler', 'coordina@example.com': 'Diego Ferrer', 'ana@example.com': 'Ana Navarro', 'luis@example.com': 'Luis Ortega',
  'carla@example.com': 'Carla Ibáñez', 'nuria@example.com': 'Nuria Vidal', 'fuera@example.com': 'Pablo Reig'
};
export async function montar({ instancia = {}, portada, preparar } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'intranet-'));
  cpSync(join(raiz, 'herramientas'), join(dir, 'herramientas'), { recursive: true });
  cpSync(join(raiz, 'fuente'), join(dir, 'fuente'), { recursive: true });
  cpSync(join(raiz, 'visor'), join(dir, 'visor'), { recursive: true });
  // La portada de la organización no entra en las pruebas, salvo la que se indique.
  for (const n of ['portada.json', 'portada.svg']) rmSync(join(dir, 'fuente', n), { force: true });
  if (portada) { writeFileSync(join(dir, 'fuente/portada.json'), JSON.stringify(portada.datos)); writeFileSync(join(dir, 'fuente/portada.svg'), portada.svg); }
  const llave = randomBytes(32);
  writeFileSync(join(dir, 'fuente/llave'), llave.toString('base64'));
  writeFileSync(join(dir, 'fuente/instancia.json'), JSON.stringify({ organizacion: 'Asociación Prueba', subtitulo: 'Espacio de trabajo', cliente: 'cliente-de-prueba',
    carpeta: 'raizDePrueba0001', enlaces: [{ id: 'ejemplo', name: 'Revista', url: 'https://example.com/', photo: '', folder: '' }], ...instancia }));
  execFileSync(process.execPath, ['herramientas/cifrar.mjs'], { cwd: dir, env: { ...process.env, DEETSIADI_CLAVE: 'prueba' } });
  const html = readFileSync(join(dir, 'index.html'));
  rmSync(dir, { recursive: true, force: true });
  const servidor = createServer((q, r) => {
    const lector = /^\/visor\/(\w+\.js)(\?|$)/.exec(q.url)?.[1];
    if (lector) { r.setHeader('content-type', 'text/javascript; charset=utf-8'); return r.end(readFileSync(join(raiz, 'visor', lector))); }
    r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(q.url === '/favicon.ico' ? '' : html); });
  await new Promise(ok => servidor.listen(0, ok));
  const web = 'http://localhost:' + servidor.address().port + '/';
  const drive = new Drive(GENTE);
  drive.cifrar = datos => { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', llave, iv); return Buffer.from(Buffer.concat([iv, c.update(JSON.stringify(datos)), c.final(), c.getAuthTag()]).toString('base64')); };
  drive.ids = sembrar(drive);
  preparar?.(drive);
  const navegador = await chromium.launch();
  const abiertas = [];
  return {
    drive, web, navegador,
    async entrar(email, { ancho = 1280, alto = 800, movil = false, scopes, ...extra } = {}) {
      const contexto = await navegador.newContext({ viewport: { width: ancho, height: alto }, locale: 'es-ES', timezoneId: 'Europe/Madrid', hasTouch: movil, isMobile: movil, reducedMotion: 'reduce', ...extra });
      const estado = { email, scopes, errores: [] };
      await drive.conectar(contexto, () => estado);
      const p = await contexto.newPage();
      p.on('pageerror', e => estado.errores.push(e.message));
      p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) estado.errores.push(m.text()); });
      p.estado = estado;
      abiertas.push(contexto);
      await p.goto(web + (extra.hash || ''));
      await p.fill('#clave', 'prueba');
      await p.click('[type=submit]');
      await p.waitForSelector('#googleLogin:not([disabled])', { timeout: 20000 });
      await p.click('#googleLogin');
      if (extra.esperar !== false) await p.waitForSelector('main:not(.loading) .tile:not(.skeleton *), #task, #retry', { timeout: 20000 });
      return p;
    },
    async cerrar() { for (const c of abiertas) await c.close().catch(() => {}); await navegador.close(); servidor.close(); }
  };
}
// Un curso con dos áreas, gente y algunas publicaciones creadas antes de esta versión.
function sembrar(d) {
  const jefa = 'direccion@example.com', y = new Date(), inicio = y.getFullYear() - (y.getMonth() < 8 ? 1 : 0);
  const ids = { raiz: d.crear(jefa, 'Intranet', null, { id: 'raizDePrueba0001' }) };
  for (const e of ['coordina', 'ana', 'luis', 'carla']) d.dar(ids.raiz, e + '@example.com', 'reader');
  ids.curso = d.crear(jefa, inicio + '-' + (inicio + 1), ids.raiz);
  const grupos = [];
  for (const [k, name, color] of [['comu', 'Comunicación', '#cceafa'], ['depo', 'Deportes', '#1b7953'], ['acti', 'Actividades', '#f9dc8f'], ['acad', 'Académicas', '#d9d2f5']]) {
    ids[k] = d.crear(jefa, name, ids.curso, { appProperties: { areaId: k } });
    for (const s of ['Publicaciones', 'Tareas', 'Calendario']) ids[k + s] = d.crear(jefa, s, ids[k]);
    grupos.push({ id: k, name, color, photo: '', hidden: false, directories: { [ids.curso]: ids[k] } });
  }
  d.dar(ids.comu, 'coordina@example.com', 'writer');
  const internos = d.crear(jefa, 'Archivos internos', ids.raiz, { appProperties: { intranetData: 'v1' } });
  d.crear(jefa, 'subgrupos-2026-01-01T00-00-00.000Z-00000000.cifrado', internos, { mimeType: 'application/octet-stream', contenido: d.cifrar({ kind: 'groups', groups: grupos }) });
  const dia = n => { const x = new Date(Date.now() + n * 864e5); return [x.getFullYear(), String(x.getMonth() + 1).padStart(2, '0'), String(x.getDate()).padStart(2, '0')].join('-'); };
  const post = (sec, type, title, f, text, done) => d.crear(jefa, title + '.txt', ids[sec], { mimeType: 'text/plain', appProperties: { deleItem: '1' },
    contenido: Buffer.from([type + ': ' + title, 'Creación: ' + dia(-2), ...(f ? ['Fecha: ' + f, 'Hora: '] : []), ...(type === 'Tarea' ? ['Estado: ' + (done ? 'Hecha' : 'Pendiente')] : []), 'Responsable: ', 'Enlace: ', '', text].join('\n')) });
  ids.tareaVieja = post('comuTareas', 'Tarea', 'Cartel de la jornada', dia(4), 'Versión para imprenta y para redes.');
  post('comuPublicaciones', 'Aviso', 'Reunión los martes', '', 'Quedamos a las 13:30 en el despacho.');
  post('depoCalendario', 'Evento', 'Torneo interescuelas', dia(9), 'Pabellón 2.');
  post('actiTareas', 'Tarea', 'Presupuesto del sonido', dia(-1), 'Pedir tres ofertas.');
  return ids;
}
