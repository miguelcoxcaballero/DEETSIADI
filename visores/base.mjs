// Cada lector vive en un marco aislado: recibe los bytes por mensaje y no puede ver la intranet ni la sesión.
export const crear = (tipo, clase = '', texto) => {
  const e = document.createElement(tipo);
  if (clase) e.className = clase;
  if (texto !== undefined) e.textContent = texto;
  return e;
};
export const enlaceSeguro = url => { try { return /^(https?|mailto|tel):$/.test(new URL(url).protocol) ? url : ''; } catch { return ''; } };
// Los enlaces de un documento solo pueden abrir páginas en otra pestaña.
export function asegurarEnlaces(raiz) {
  for (const a of raiz.querySelectorAll('a')) {
    const href = a.getAttribute('href') || a.getAttribute('xlink:href') || '';
    if (href.startsWith('#')) continue;
    if (enlaceSeguro(href)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    else { a.removeAttribute('href'); a.removeAttribute('xlink:href'); }
  }
}
export function estilo(css) { const e = crear('style'); e.textContent = css; document.head.append(e); }
export function servir(dibujar) {
  estilo('*{box-sizing:border-box}html{height:100%}body{margin:0;min-height:100%;background:#f0f4f9;color:#1f1f1f;font:15px/1.5 "Google Sans",Roboto,Arial,sans-serif}button{font:inherit}');
  addEventListener('message', async e => {
    if (e.source !== parent || !(e.data?.datos instanceof ArrayBuffer)) return;
    try {
      await dibujar(new Uint8Array(e.data.datos), e.data, document.body);
      parent.postMessage({ visor: 'hecho' }, '*');
    } catch (error) { parent.postMessage({ visor: 'fallo', texto: String(error?.message || error) }, '*'); }
  });
  // Escape y las flechas también funcionan con el teclado dentro del documento.
  addEventListener('keydown', e => {
    if (e.key === 'Escape' || (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.target.closest?.('input,[data-flechas]') && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) parent.postMessage({ visor: 'tecla', tecla: e.key }, '*');
  });
  parent.postMessage({ visor: 'listo' }, '*');
}
// Cambia el tamaño de las páginas sin perder la que se está leyendo ni la parte por la que se iba.
// El sitio se anota al desplazarse: cuando llega el aviso de giro, la ventana ya mide otra cosa.
export function sinSaltar(paginas) {
  let sitio, ancho = innerWidth;
  const anotar = () => {
    if (innerWidth !== ancho) return;
    const punto = innerHeight / 3, vista = paginas.find(p => p.getBoundingClientRect().bottom > punto) || paginas.at(-1), c = vista?.getBoundingClientRect();
    sitio = scrollY > 0 && c?.height ? { vista, parte: (punto - c.top) / c.height } : null;
  };
  addEventListener('scroll', anotar, { passive: true });
  return cambiar => {
    anotar();
    cambiar();
    ancho = innerWidth;
    if (!sitio) return;
    const c = sitio.vista.getBoundingClientRect();
    scrollTo(scrollX, scrollY + c.top + sitio.parte * c.height - innerHeight / 3);
  };
}
// Ajusta el ancho de una página fija al de la pantalla y añade los botones de zoom.
export function conZoom(aplicar) {
  let escala = 1;
  const caja = crear('div', 'zoom');
  estilo('.zoom{position:fixed;right:16px;bottom:max(16px,env(safe-area-inset-bottom));z-index:5;display:flex;background:#fff;border-radius:24px;box-shadow:0 1px 3px #0003,0 2px 8px 2px #0001}.zoom button{width:44px;height:44px;border:0;background:none;font-size:22px;line-height:1;color:#444746;border-radius:50%;cursor:pointer}.zoom button:hover{background:#0000000d}@media print{.zoom{display:none}}');
  for (const [signo, nombre, paso] of [['−', 'Reducir', 1 / 1.25], ['+', 'Ampliar', 1.25]]) {
    const b = crear('button', '', signo);
    b.setAttribute('aria-label', nombre);
    b.onclick = () => { escala = Math.min(5, Math.max(.4, escala * paso)); aplicar(escala); };
    caja.append(b);
  }
  document.body.append(caja);
  let ancho = innerWidth, espera;
  addEventListener('resize', () => { if (innerWidth === ancho) return; ancho = innerWidth; clearTimeout(espera); espera = setTimeout(() => aplicar(escala), 120); });
  return () => escala;
}
