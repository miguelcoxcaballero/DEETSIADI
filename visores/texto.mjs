// Word y sus parientes: docx con su diseño; odt y odp con lo esencial; doc, ppt y rtf, solo el texto.
import { renderAsync } from 'docx-preview';
import JSZip from 'jszip';
import * as CFB from 'cfb';
import { servir, crear, estilo, conZoom, sinSaltar, asegurarEnlaces, enlaceSeguro } from './base.mjs';

const HOJA = '.folio{background:#fff;max-width:820px;margin:12px auto;padding:clamp(20px,6vw,72px);box-shadow:0 1px 3px #0003;overflow-wrap:anywhere}.folio p{margin:0 0 .6em;white-space:pre-wrap;min-height:1em}.folio table{border-collapse:collapse;max-width:100%;margin:.6em 0}.folio td{border:1px solid #c4c7c5;padding:4px 8px;vertical-align:top}.folio img{max-width:100%;height:auto}.folio h1,.folio h2,.folio h3{line-height:1.25;margin:1em 0 .4em}';
const folio = raiz => { const f = crear('article', 'folio'); raiz.append(f); return f; };
function parrafos(raiz, bloques) {
  estilo(HOJA);
  if (!bloques.some(b => b.some(t => t.trim()))) throw Error('No se ha encontrado texto.');
  for (const b of bloques) { const f = folio(raiz); for (const t of b) f.append(crear('p', '', t)); }
}
async function docx(datos, raiz) {
  estilo('.docx-wrapper{background:none!important;padding:12px 0!important;display:block!important;width:max-content;margin:0 auto}.docx-wrapper>section.docx{margin:0 auto 12px!important;box-shadow:0 1px 3px #0003!important}');
  const main = crear('main');
  raiz.append(main);
  const estilos = crear('div');
  main.before(estilos);
  await renderAsync(datos, main, estilos, { inWrapper: true, breakPages: true, useBase64URL: true, renderAltChunks: false, experimental: true, renderComments: false });
  asegurarEnlaces(main);
  const envoltorio = main.querySelector('.docx-wrapper') || main;
  const natural = Math.max(...[...envoltorio.children].map(s => s.offsetWidth), 1);
  const ajustar = z => { envoltorio.style.zoom = Math.min(1, (innerWidth - 16) / natural) * z; };
  const quieto = sinSaltar([...envoltorio.children]);
  conZoom(z => quieto(() => ajustar(z)));
  ajustar(1);
}
// OpenDocument
const local = n => n.localName;
async function opendocument(datos, raiz, porPaginas) {
  const zip = await JSZip.loadAsync(datos), fuente = await zip.file('content.xml')?.async('string');
  if (!fuente) throw Error('Documento no válido.');
  const xml = new DOMParser().parseFromString(fuente, 'application/xml');
  if (xml.querySelector('parsererror')) throw Error('Documento no válido.');
  estilo(HOJA);
  const formatos = new Map();
  for (const s of xml.getElementsByTagName('style:style')) {
    const p = s.getElementsByTagName('style:text-properties')[0];
    if (p) formatos.set(s.getAttribute('style:name'), { fontWeight: p.getAttribute('fo:font-weight') === 'bold' ? '700' : '', fontStyle: p.getAttribute('fo:font-style') === 'italic' ? 'italic' : '', textDecoration: p.getAttribute('style:text-underline-style') && p.getAttribute('style:text-underline-style') !== 'none' ? 'underline' : '' });
  }
  const imagenes = [];
  function pasar(nodo, destino) {
    for (const n of nodo.childNodes) {
      if (n.nodeType === 3) { destino.append(n.data); continue; }
      if (n.nodeType !== 1) continue;
      const tipo = local(n);
      let e = null;
      if (['annotation', 'tracked-changes', 'notes', 'forms', 'sequence-decls'].includes(tipo)) continue;
      if (tipo === 's') { destino.append(' '.repeat(Math.min(200, Number(n.getAttribute('text:c')) || 1))); continue; }
      if (tipo === 'tab') { destino.append('\t'); continue; }
      if (tipo === 'line-break') { destino.append(crear('br')); continue; }
      if (tipo === 'p') e = crear('p');
      else if (tipo === 'h') e = crear('h' + Math.min(3, Number(n.getAttribute('text:outline-level')) || 1));
      else if (tipo === 'span') e = crear('span');
      else if (tipo === 'list') e = crear('ul');
      else if (tipo === 'list-item') e = crear('li');
      else if (tipo === 'table') e = crear('table');
      else if (tipo === 'table-row') e = crear('tr');
      else if (tipo === 'table-cell') { e = crear('td'); e.colSpan = Math.min(100, Number(n.getAttribute('table:number-columns-spanned')) || 1); }
      else if (tipo === 'a') { e = crear('a'); const u = enlaceSeguro(n.getAttribute('xlink:href') || ''); if (u) { e.href = u; e.target = '_blank'; e.rel = 'noopener noreferrer'; } }
      else if (tipo === 'image') { const f = zip.file((n.getAttribute('xlink:href') || '').replace(/^\.\//, '')); if (f) { const i = crear('img'); i.alt = ''; imagenes.push(f.async('blob').then(b => { i.src = URL.createObjectURL(f.name.endsWith('.svg') ? new Blob([b], { type: 'image/svg+xml' }) : b); })); destino.append(i); } continue; }
      const f = formatos.get(n.getAttribute('text:style-name'));
      if (e && f) Object.assign(e.style, f);
      pasar(n, e || destino);
      if (e) destino.append(e);
    }
  }
  if (porPaginas) for (const p of xml.getElementsByTagName('draw:page')) pasar(p, folio(raiz));
  else pasar(xml.getElementsByTagName('office:text')[0] || xml.documentElement, folio(raiz));
  await Promise.all(imagenes);
}
// Word 97-2003: el texto se reparte en trozos que indica la tabla de piezas.
const latino = new TextDecoder('windows-1252'), ancho = new TextDecoder('utf-16le');
function doc(datos) {
  const libro = CFB.read(datos, { type: 'array' }), flujo = n => { const f = CFB.find(libro, n)?.content; return f && Uint8Array.from(f); };
  const w = flujo('WordDocument');
  if (!w) throw Error('Documento no válido.');
  const v = new DataView(w.buffer);
  if (v.getUint16(0xA, true) & 0x100) throw Error('El documento tiene contraseña.');
  const t = flujo(v.getUint16(0xA, true) & 0x200 ? '1Table' : '0Table'), vt = new DataView(t.buffer);
  let p = v.getUint32(0x1A2, true);
  const fin = p + v.getUint32(0x1A6, true);
  while (p < fin && t[p] === 1) p += 3 + vt.getUint16(p + 1, true);
  if (t[p] !== 2) throw Error('Documento no válido.');
  const largo = vt.getUint32(p + 1, true), n = (largo - 4) / 12, base = p + 5;
  let texto = '', quedan = v.getUint32(0x4C, true);
  for (let i = 0; i < n && quedan > 0; i++) {
    const letras = Math.min(quedan, vt.getUint32(base + 4 * (i + 1), true) - vt.getUint32(base + 4 * i, true)), fc = vt.getUint32(base + 4 * (n + 1) + 8 * i + 2, true), corto = fc & 0x40000000, desde = corto ? (fc & 0x3FFFFFFF) / 2 : fc;
    texto += (corto ? latino : ancho).decode(w.subarray(desde, desde + letras * (corto ? 1 : 2)));
    quedan -= letras;
  }
  // Los códigos de campo se quitan y queda su resultado.
  let salida = '', nivel = [];
  for (const c of texto) {
    if (c === '\x13') nivel.push(true); else if (c === '\x14') nivel[nivel.length - 1] = false; else if (c === '\x15') nivel.pop();
    else if (!nivel.includes(true)) salida += c;
  }
  return salida.replace(/\x07/g, '\t').replace(/\x0B/g, '\n').replace(/[\x00-\x06\x08\x0E-\x1F]/g, '').split('\f').map(s => s.split('\r'));
}
function ppt(datos) {
  const f = CFB.find(CFB.read(datos, { type: 'array' }), 'PowerPoint Document')?.content;
  if (!f) throw Error('Presentación no válida.');
  const d = Uint8Array.from(f), v = new DataView(d.buffer), hojas = [];
  let bloque = null, listas = [];
  const recorrer = (desde, hasta, enHoja) => {
    for (let p = desde; p + 8 <= hasta;) {
      const cab = v.getUint16(p, true), tipo = v.getUint16(p + 2, true), largo = v.getUint32(p + 4, true), a = p + 8, b = Math.min(hasta, a + largo);
      if (tipo === 1006) { bloque = []; hojas.push(bloque); recorrer(a, b, true); bloque = null; }
      // La lista de diapositivas guarda los textos de los marcadores, separados por diapositiva.
      else if (tipo === 4080 && cab >> 4 === 0) { let actual = null; for (let q = a; q + 8 <= b;) { const t = v.getUint16(q + 2, true), l = v.getUint32(q + 4, true), c = d.subarray(q + 8, q + 8 + l); if (t === 1011) listas.push(actual = []); else if (t === 4000) actual?.push(ancho.decode(c)); else if (t === 4008) actual?.push(latino.decode(c)); q += 8 + l; } }
      else if ((cab & 15) === 15) { if (tipo !== 1016 && tipo !== 1008) recorrer(a, b, enHoja); }
      else if (enHoja && tipo === 4000) bloque.push(ancho.decode(d.subarray(a, b)));
      else if (enHoja && tipo === 4008) bloque.push(latino.decode(d.subarray(a, b)));
      p = a + largo;
    }
  };
  recorrer(0, d.length, false);
  return Array.from({ length: Math.max(hojas.length, listas.length) }, (_, i) => [...listas[i] || [], ...hojas[i] || []].flatMap(t => t.split(/[\r\x0B]/)));
}
function rtf(datos) {
  const s = latino.decode(datos), pila = [];
  let salida = '', fuera = false, saltar = 1, pendientes = 0;
  const mudos = /^(fonttbl|colortbl|stylesheet|info|pict|object|header[lrf]?|footer[lrf]?|listtable|listoverridetable|generator|themedata|colorschememapping|latentstyles|datastore|xmlnstbl|rsidtbl|fldinst|mmathPr)$/;
  const poner = c => { if (pendientes) { pendientes--; return; } if (!fuera) salida += c; };
  for (const m of s.matchAll(/\\([a-z]+)(-?\d+)? ?|\\'([0-9a-f]{2})|\\([^a-z])|([{}])|[\r\n]+|([^\\{}\r\n]+)/gi)) {
    if (m[5] === '{') pila.push([fuera, saltar]);
    else if (m[5] === '}') [fuera, saltar] = pila.pop() || [false, 1];
    else if (m[1]) {
      const [, , num] = m;
      if (mudos.test(m[1])) fuera = true;
      else if (m[1] === 'bin') continue;
      else if (['par', 'line', 'row'].includes(m[1])) poner('\n'); else if (['tab', 'cell'].includes(m[1])) poner('\t'); else if (m[1] === 'page') poner('\f');
      else if (m[1] === 'uc') saltar = Number(num); else if (m[1] === 'u') { pendientes = 0; poner(String.fromCharCode((Number(num) + 65536) % 65536)); pendientes = saltar; }
      else if (['emdash', 'endash', 'bullet', 'lquote', 'rquote', 'ldblquote', 'rdblquote'].includes(m[1])) poner({ emdash: '—', endash: '–', bullet: '•', lquote: '‘', rquote: '’', ldblquote: '“', rdblquote: '”' }[m[1]]);
    } else if (m[3]) poner(latino.decode(Uint8Array.of(parseInt(m[3], 16))));
    else if (m[4]) { if (m[4] === '*') fuera = true; else if (m[4] === '~') poner('\u00a0'); else if ('\\{}'.includes(m[4])) poner(m[4]); }
    else if (m[6]) for (const c of m[6]) poner(c);
  }
  return salida.split('\f').map(h => h.split('\n'));
}
servir(async (datos, { nombre }, raiz) => {
  const ext = nombre.split('.').pop().toLowerCase(), inicio = latino.decode(datos.subarray(0, 5));
  // Muchos .doc son en realidad docx o rtf con otro nombre.
  if (inicio === '{\\rtf') parrafos(raiz, rtf(datos));
  else if (ext === 'odt' || ext === 'ott' || ext === 'odp') await opendocument(datos, raiz, ext === 'odp');
  else if (inicio.startsWith('PK')) await docx(datos, raiz);
  else if (ext === 'ppt' || ext === 'pps') parrafos(raiz, ppt(datos));
  else parrafos(raiz, doc(datos));
});
