// Fotos que el navegador no sabe abrir: HEIC del iPhone y TIFF de los escáneres.
import UTIF from 'utif2';
import libheif from 'libheif-js/libheif/libheif.js';
import { servir, crear, estilo } from './base.mjs';
servir(async (datos, { nombre }, raiz) => {
  estilo('main{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;min-height:100vh;padding:12px}canvas{max-width:100%;max-height:calc(100vh - 24px);object-fit:contain}canvas:not(:only-child){max-height:none}');
  const main = crear('main');
  const lienzo = (ancho, alto) => { if (!ancho || !alto || ancho * alto > 2e8) throw Error('Imagen no válida.'); const c = crear('canvas'); c.width = ancho; c.height = alto; c.setAttribute('role', 'img'); c.setAttribute('aria-label', nombre); return c; };
  if (/\.tiff?$/i.test(nombre)) {
    const copia = datos.slice().buffer;
    for (const p of UTIF.decode(copia).slice(0, 60)) {
      UTIF.decodeImage(copia, p);
      if (!p.width) continue;
      const c = lienzo(p.width, p.height);
      c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(UTIF.toRGBA8(p)), p.width, p.height), 0, 0);
      main.append(c);
    }
  } else {
    const lib = typeof libheif === 'function' ? await libheif() : libheif, foto = new lib.HeifDecoder().decode(datos)[0];
    if (!foto) throw Error('Imagen no válida.');
    const c = lienzo(foto.get_width(), foto.get_height()), g = c.getContext('2d'), pixeles = g.createImageData(c.width, c.height);
    await new Promise((bien, mal) => foto.display(pixeles, x => x ? bien() : mal(Error('No se pudo leer la foto.'))));
    g.putImageData(pixeles, 0, 0);
    main.append(c);
  }
  if (!main.childElementCount) throw Error('Imagen no válida.');
  raiz.append(main);
});
