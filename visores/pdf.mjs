import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.min.mjs';
import * as trabajador from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs';
import { servir, crear, estilo, conZoom, enlaceSeguro } from './base.mjs';
globalThis.pdfjsWorker = trabajador;

const CSS = `main{display:flex;flex-direction:column;align-items:center;gap:12px;padding:12px;min-width:max-content}
.pagina{position:relative;background:#fff;box-shadow:0 1px 3px #0003;flex:none;overflow:hidden}
.pagina canvas{position:absolute;inset:0;width:100%;height:100%}
.pagina a{position:absolute;z-index:3}
.textLayer{position:absolute;inset:0;overflow:clip;opacity:1;line-height:1;text-size-adjust:none;forced-color-adjust:none;transform-origin:0 0;z-index:2}
.textLayer :is(span,br){color:transparent;position:absolute;white-space:pre;cursor:text;transform-origin:0 0}
.textLayer span.markedContent{top:0;height:0}.textLayer ::selection{background:#1a73e84d}
form{display:grid;gap:14px;max-width:320px;margin:20vh auto 0;padding:0 20px;text-align:center}
form input{height:48px;padding:0 14px;border:1px solid #747775;border-radius:8px;font:inherit}form button{height:40px;border:0;border-radius:20px;background:#0b57d0;color:#fff;font-weight:500}`;

servir(async (datos, _, raiz) => {
  estilo(CSS);
  const carga = pdfjs.getDocument({ data: datos, isEvalSupported: false, useSystemFonts: true, enableXfa: false, disableFontFace: false });
  carga.onPassword = (seguir, motivo) => {
    raiz.querySelector('form')?.remove();
    const f = crear('form'), campo = crear('input'), boton = crear('button', '', 'Abrir');
    campo.type = 'password'; campo.required = true; campo.setAttribute('aria-label', 'Contraseña del PDF'); campo.placeholder = motivo === 2 ? 'Contraseña incorrecta' : 'Contraseña del PDF';
    boton.type = 'button';
    const abrir = () => { if (campo.value) { f.remove(); seguir(campo.value); } };
    boton.onclick = abrir;
    campo.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); abrir(); } };
    f.append(campo, boton); raiz.append(f);
    parent.postMessage({ visor: 'hecho' }, '*');
  };
  const doc = await carga.promise;
  const main = crear('main'), hojas = [];
  raiz.append(main);
  const primera = (await doc.getPage(1)).getViewport({ scale: 1 });
  const util = () => Math.min(1100, innerWidth - 24);
  const zoom = conZoom(e => medir(e, true));
  const ver = new IntersectionObserver(cambios => { for (const c of cambios) { const h = hojas[c.target.dataset.n - 1]; h.cerca = c.isIntersecting; if (h.cerca) pintar(h); else soltar(h); } }, { rootMargin: '900px 0px' });
  function medir(escala, conservar) {
    const alto = document.scrollingElement.scrollHeight, sitio = scrollY / alto;
    for (const h of hojas) {
      const f = util() / h.ancho * escala;
      h.escala = f;
      h.caja.style.width = h.ancho * f + 'px'; h.caja.style.height = h.alto * f + 'px';
      h.caja.style.setProperty('--scale-factor', f);
      if (conservar) { soltar(h); if (h.cerca) pintar(h); }
    }
    if (conservar) scrollTo(scrollX, sitio * document.scrollingElement.scrollHeight);
  }
  function soltar(h) { h.turno++; h.tarea?.cancel(); h.tarea = null; h.caja.replaceChildren(); h.pintada = false; }
  async function pintar(h) {
    if (h.pintada) return;
    h.pintada = true;
    const turno = h.turno;
    try {
      const pagina = await doc.getPage(h.n), v1 = pagina.getViewport({ scale: 1 });
      if (turno !== h.turno) return;
      if (v1.width !== h.ancho || v1.height !== h.alto) { h.ancho = v1.width; h.alto = v1.height; h.escala = util() / h.ancho * zoom(); h.caja.style.width = h.ancho * h.escala + 'px'; h.caja.style.height = h.alto * h.escala + 'px'; h.caja.style.setProperty('--scale-factor', h.escala); }
      const vista = pagina.getViewport({ scale: h.escala });
      // Un lienzo demasiado grande deja la página en blanco en algunos móviles.
      const denso = Math.min(devicePixelRatio || 1, 2, Math.sqrt(14e6 / (vista.width * vista.height)));
      const lienzo = crear('canvas');
      lienzo.width = Math.floor(vista.width * denso); lienzo.height = Math.floor(vista.height * denso);
      h.caja.append(lienzo);
      h.tarea = pagina.render({ canvasContext: lienzo.getContext('2d'), viewport: vista, transform: denso === 1 ? null : [denso, 0, 0, denso, 0, 0] });
      await h.tarea.promise;
      if (turno !== h.turno) return;
      const capa = crear('div', 'textLayer');
      h.caja.append(capa);
      await new pdfjs.TextLayer({ textContentSource: pagina.streamTextContent(), container: capa, viewport: vista }).render();
      const notas = await pagina.getAnnotations();
      if (turno !== h.turno) return;
      for (const nota of notas) {
        if (nota.subtype !== 'Link') continue;
        const url = enlaceSeguro(nota.url || ''), a = crear('a'), [x1, y1, x2, y2] = vista.convertToViewportRectangle(nota.rect);
        if (!url && !nota.dest) continue;
        Object.assign(a.style, { left: Math.min(x1, x2) + 'px', top: Math.min(y1, y2) + 'px', width: Math.abs(x2 - x1) + 'px', height: Math.abs(y2 - y1) + 'px' });
        a.setAttribute('aria-label', url || 'Ir a la página');
        if (url) { a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; }
        else { a.href = '#'; a.onclick = async e => { e.preventDefault(); const d = typeof nota.dest === 'string' ? await doc.getDestination(nota.dest) : nota.dest; if (d) hojas[typeof d[0] === 'number' ? d[0] : await doc.getPageIndex(d[0])]?.caja.scrollIntoView(); }; }
        h.caja.append(a);
      }
    } catch (error) { if (error?.name !== 'RenderingCancelledException' && turno === h.turno) h.caja.append(crear('p', '', 'No se pudo dibujar esta página.')); }
  }
  for (let n = 1; n <= doc.numPages; n++) {
    const caja = crear('section', 'pagina');
    caja.dataset.n = n; caja.setAttribute('aria-label', `Página ${n} de ${doc.numPages}`);
    hojas.push({ n, caja, ancho: primera.width, alto: primera.height, turno: 0 });
    main.append(caja);
  }
  medir(1);
  hojas.forEach(h => ver.observe(h.caja));
});
