import { init } from 'pptx-preview';
import JSZip from 'jszip';
import { servir, crear, estilo, sinSaltar, asegurarEnlaces } from './base.mjs';
const A = 'http://schemas.openxmlformats.org/drawingml/2006/main', P = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const hijo = (n, ...ruta) => ruta.reduce((x, t) => x && [...x.children].find(c => c.localName === t), n);
// Lo propio manda sobre lo heredado; de cada familia (viñeta, relleno, tipo de letra) solo queda uno.
const familia = n => /^bu(None|Char|AutoNum|Blip)$/.test(n) ? 'bu' : /^bu(Clr|ClrTx)$/.test(n) ? 'buClr' : /Fill$/.test(n) ? 'fill' : n;
function heredar(propio, base) {
  for (const a of base.attributes) if (!propio.hasAttribute(a.name)) propio.setAttribute(a.name, a.value);
  for (const b of base.children) {
    const mio = [...propio.children].find(c => familia(c.localName) === familia(b.localName));
    if (!mio) propio.append(propio.ownerDocument.importNode(b, true));
    else if (b.localName === 'defRPr' || /^lvl\dpPr$/.test(b.localName)) heredar(mio, b);
  }
}
const cuerpos = xml => [...xml.getElementsByTagNameNS(P, 'ph')].filter(ph => ['', 'obj', 'body'].includes(ph.getAttribute('type') || '') && ph.hasAttribute('idx'));
const formaDe = ph => ph.parentNode.parentNode.parentNode;
// El lector no aplica el estilo de texto del patrón a los cuadros de contenido: se copia en cada diseño.
async function completar(datos) {
  const zip = await JSZip.loadAsync(datos), leer = async n => new DOMParser().parseFromString(await zip.file(n).async('string'), 'application/xml');
  const guardar = (n, x) => zip.file(n, new XMLSerializer().serializeToString(x)), patrones = {};
  for (const n of Object.keys(zip.files)) {
    if (/^ppt\/slides\/slide\d+\.xml$/.test(n)) {
      const x = await leer(n), hay = cuerpos(x);
      hay.forEach(ph => ph.removeAttribute('type'));
      if (hay.length) guardar(n, x);
    }
    if (!/^ppt\/slideLayouts\/slideLayout\d+\.xml$/.test(n)) continue;
    const x = await leer(n), rel = zip.file(n.replace('slideLayouts/', 'slideLayouts/_rels/') + '.rels'), patron = /slideMasters\/(slideMaster\d+\.xml)/.exec(rel ? await rel.async('string') : '')?.[1];
    if (!patron || !zip.file('ppt/slideMasters/' + patron)) continue;
    const m = patrones[patron] ??= await leer('ppt/slideMasters/' + patron), estilos = m.getElementsByTagNameNS(P, 'bodyStyle')[0];
    const suyo = [...m.getElementsByTagNameNS(P, 'ph')].find(ph => ph.getAttribute('type') === 'body'), texto = suyo && hijo(formaDe(suyo), 'txBody');
    for (const ph of cuerpos(x)) {
      ph.removeAttribute('type');
      const forma = formaDe(ph);
      let t = hijo(forma, 'txBody');
      if (!t) { t = x.createElementNS(P, 'p:txBody'); forma.append(t); }
      let cuerpo = hijo(t, 'bodyPr'), lista = hijo(t, 'lstStyle');
      if (!cuerpo) { cuerpo = x.createElementNS(A, 'a:bodyPr'); t.prepend(cuerpo); }
      if (!lista) { lista = x.createElementNS(A, 'a:lstStyle'); cuerpo.after(lista); }
      const heredado = hijo(texto, 'bodyPr');
      if (heredado) for (const a of heredado.attributes) if (!cuerpo.hasAttribute(a.name)) cuerpo.setAttribute(a.name, a.value);
      if (!cuerpo.hasAttribute('anchor')) cuerpo.setAttribute('anchor', 't');
      // La posición también se busca por número, que en el patrón no siempre coincide.
      const caja = suyo && hijo(formaDe(suyo), 'spPr', 'xfrm'), zona = hijo(forma, 'spPr');
      if (caja && zona && !hijo(zona, 'xfrm')) zona.prepend(x.importNode(caja, true));
      if (hijo(texto, 'lstStyle')) heredar(lista, hijo(texto, 'lstStyle'));
      if (estilos) heredar(lista, estilos);
    }
    guardar(n, x);
  }
  return zip.generateAsync({ type: 'arraybuffer' });
}
servir(async (datos, _, raiz) => {
  const listo = await completar(datos).catch(() => datos.slice().buffer);
  estilo('main{padding:12px;overflow:hidden}main .pptx-preview-wrapper{background:none!important;margin:0 auto!important;height:auto!important;overflow:visible!important}main .pptx-preview-slide-wrapper{box-shadow:0 1px 3px #0003;margin:0 auto 12px!important}');
  const main = crear('main');
  raiz.append(main);
  // Se dibuja una sola vez a tamaño completo; al girar el móvil solo cambia la escala.
  await init(main, { width: 1100, height: 619, mode: 'list' }).preview(listo);
  const vista = main.querySelector('.pptx-preview-wrapper'), hojas = [...main.querySelectorAll('.pptx-preview-slide-wrapper')];
  if (!hojas.length) throw Error('La presentación no tiene diapositivas.');
  asegurarEnlaces(main);
  const ajustar = () => { vista.style.zoom = Math.min(1, (innerWidth - 24) / 1100); };
  ajustar();
  const quieto = sinSaltar(hojas);
  let ancho = innerWidth;
  addEventListener('resize', () => { if (innerWidth === ancho) return; ancho = innerWidth; quieto(ajustar); });
});
