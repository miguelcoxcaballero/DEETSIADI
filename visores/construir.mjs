// Empaqueta cada lector en un solo archivo de ../visor. Uso: npm install && npm run construir
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
// pptx-preview no conoce «sin viñeta» y cambia por un cuadrado las viñetas que no espera.
const vinetas = { name: 'vinetas', setup(b) {
  b.onLoad({ filter: /pptx-preview\.es\.js$/ }, ({ path }) => {
    let s = readFileSync(path, 'utf8');
    const cambiar = (de, a, veces) => { if (s.split(de).length - 1 !== veces) throw Error('pptx-preview ha cambiado: revisar ' + de); s = s.replaceAll(de, a); };
    cambiar('c(t,["a:buChar","attrs","char"])&&(', 'c(t,["a:buNone"])&&(e.buChar="",e.buAutoNum=""),c(t,["a:buChar","attrs","char"])&&(', 2);
    cambiar('[e.buChar]||"■"', '[e.buChar]||(e.buChar==="§"||e.buChar.charCodeAt(0)>=0xf000?"▪":e.buChar)', 1);
    // Los archivos exportados desde LibreOffice pueden no traer el estilo de texto general.
    cambiar('e=this.pptx.defaultTextStyleSource;', 'e=this.pptx.defaultTextStyleSource||{};', 1);
    return { contents: s, loader: 'js' };
  });
} };
await build({
  absWorkingDir: fileURLToPath(new URL('./', import.meta.url)),
  entryPoints: { pdf: './pdf.mjs', texto: './texto.mjs', hoja: './hoja.mjs', diapositivas: './diapositivas.mjs', imagen: './imagen.mjs' },
  outdir: '../visor', plugins: [vinetas], bundle: true, minify: true, format: 'iife', platform: 'browser', target: ['chrome103', 'safari16.4', 'firefox113'],
  legalComments: 'inline', loader: { '.css': 'text' }, define: { 'process.env.NODE_ENV': '"production"' }, external: ['fs', 'path', 'crypto', 'node:*'], logLevel: 'warning'
});
