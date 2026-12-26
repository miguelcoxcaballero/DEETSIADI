import * as XLSX from '@e965/xlsx';
import { servir, crear, estilo, enlaceSeguro } from './base.mjs';
// El lector avisa por consola de formatos de número raros; no afecta a lo que se ve.
console.error = () => {};
servir(async (datos, { nombre }, raiz) => {
  estilo(`body{background:#fff;height:100%;display:flex;flex-direction:column;overflow:hidden}
.tabla{flex:1;overflow:auto;min-height:0}
table{width:max-content;border-collapse:separate;border-spacing:0;font-size:13px;line-height:1.35}
td,th{border:solid #e1e3e1;border-width:0 1px 1px 0;padding:4px 8px;max-width:420px;min-width:64px;vertical-align:bottom;white-space:pre-wrap;overflow-wrap:anywhere}
td.n{text-align:right;white-space:nowrap}
th{position:sticky;background:#f8f9fa;color:#444746;font-weight:400;text-align:center;z-index:1}thead th{top:0;z-index:2}tbody th,thead th:first-child{left:0;min-width:44px}thead th:first-child{z-index:3}
nav{display:flex;gap:4px;overflow-x:auto;padding:6px 8px max(6px,env(safe-area-inset-bottom));background:#f0f4f9;flex:none}
nav button{border:0;background:none;border-radius:16px;padding:8px 16px;white-space:nowrap;color:#444746;cursor:pointer}nav button:hover{background:#0000000d}nav [aria-selected=true]{background:#d3e3fd;color:#0842a0;font-weight:500}
.vacia{display:grid;place-items:center;height:100%;color:#444746}`);
  let libro;
  if (/\.(csv|tsv)$/i.test(nombre)) {
    let texto;
    try { texto = new TextDecoder('utf-8', { fatal: true }).decode(datos); } catch { texto = new TextDecoder('windows-1252').decode(datos); }
    libro = XLSX.read(texto.replace(/^\uFEFF/, ''), { type: 'string', raw: true });
  } else libro = XLSX.read(datos, { type: 'array', cellDates: false, cellHTML: false });
  const caja = crear('div', 'tabla');
  caja.tabIndex = 0; caja.dataset.flechas = '';
  raiz.append(caja);
  const visibles = libro.SheetNames.filter((_, i) => !libro.Workbook?.Sheets?.[i]?.Hidden);
  if (!visibles.length) throw Error('El libro no tiene hojas visibles.');
  let fin = null;
  function mostrar(cual) {
    fin?.disconnect();
    const hoja = libro.Sheets[cual];
    caja.replaceChildren(); caja.scrollTo(0, 0);
    if (!hoja?.['!ref']) return caja.append(crear('div', 'vacia', 'Hoja vacía'));
    const r = XLSX.utils.decode_range(hoja['!ref']), hasta = Math.min(r.e.c, 255), tapadas = new Set(), juntas = new Map();
    for (const m of hoja['!merges'] || []) {
      juntas.set(m.s.r + ',' + m.s.c, m);
      // Solo hacen falta las celdas que caben en la tabla.
      for (let f = m.s.r; f <= Math.min(m.e.r, m.s.r + 2000); f++) for (let c = m.s.c; c <= Math.min(m.e.c, hasta); c++) if (f !== m.s.r || c !== m.s.c) tapadas.add(f + ',' + c);
    }
    const tabla = crear('table'), cabeza = crear('thead'), cuerpo = crear('tbody'), letras = crear('tr');
    letras.append(crear('th'));
    for (let c = 0; c <= hasta; c++) if (!hoja['!cols']?.[c]?.hidden) { const th = crear('th', '', XLSX.utils.encode_col(c)); const px = hoja['!cols']?.[c]?.wpx; if (px) th.style.minWidth = Math.min(420, px) + 'px'; letras.append(th); }
    cabeza.append(letras); tabla.append(cabeza, cuerpo); caja.append(tabla);
    const pie = crear('div'); pie.style.height = '1px'; caja.append(pie);
    let f = 0;
    function mas() {
      const trozo = document.createDocumentFragment();
      for (const tope = Math.min(r.e.r + 1, f + 200); f < tope; f++) {
        if (hoja['!rows']?.[f]?.hidden) continue;
        const tr = crear('tr');
        tr.append(crear('th', '', String(f + 1)));
        for (let c = 0; c <= hasta; c++) {
          if (hoja['!cols']?.[c]?.hidden || tapadas.has(f + ',' + c)) continue;
          const celda = hoja[XLSX.utils.encode_cell({ r: f, c })], td = crear('td', celda?.t === 'n' ? 'n' : ''), m = juntas.get(f + ',' + c);
          const texto = celda ? celda.w ?? (celda.v === undefined ? '' : String(celda.v)) : '', url = enlaceSeguro(celda?.l?.Target || '');
          if (url) { const a = crear('a', '', texto); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; td.append(a); } else td.textContent = texto;
          if (m) { td.colSpan = Math.min(m.e.c, hasta) - m.s.c + 1; td.rowSpan = m.e.r - m.s.r + 1; }
          tr.append(td);
        }
        trozo.append(tr);
      }
      cuerpo.append(trozo);
      if (f > r.e.r) fin?.disconnect();
    }
    mas();
    if (f <= r.e.r) { fin = new IntersectionObserver(v => { if (v.some(x => x.isIntersecting)) { mas(); if (f <= r.e.r) { fin.unobserve(pie); fin.observe(pie); } } }, { root: caja, rootMargin: '1200px' }); fin.observe(pie); }
  }
  if (visibles.length > 1) {
    const nav = crear('nav');
    nav.setAttribute('role', 'tablist');
    for (const n of visibles) {
      const b = crear('button', '', n);
      b.setAttribute('role', 'tab');
      b.onclick = () => { for (const x of nav.children) x.setAttribute('aria-selected', String(x === b)); mostrar(n); };
      b.setAttribute('aria-selected', String(n === visibles[0]));
      nav.append(b);
    }
    raiz.append(nav);
  }
  mostrar(visibles[0]);
});
