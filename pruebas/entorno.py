"""Compila una copia temporal y aísla las pruebas de la red y de las cuentas reales."""
from contextlib import contextmanager
import base64
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://prueba.invalid/"
GOOGLE = "https://accounts.google.com/gsi/client"


@contextmanager
def instalacion(*, simple=False):
    """Usa una segunda pantalla ficticia o recupera la aplicación en privado."""
    with TemporaryDirectory() as work, sync_playwright() as pw:
        path = Path(work)
        shutil.copytree(ROOT / 'herramientas', path / 'herramientas')
        if not simple and (ROOT / 'visor').is_dir():
            shutil.copytree(ROOT / 'visor', path / 'visor')
        if simple:
            source = path / 'fuente'
            source.mkdir()
            (source / 'index.html').write_text("""<style id="gateStyle"></style><style id="appStyle"></style>
                <body><template id="inside"></template><p>Segunda pantalla</p>
                <script type="module">delete window.deleResume</script></body>""")
            for name in ['estilo.css', 'app.js']:
                (source / name).touch()
        elif (ROOT / 'fuente/app.js').is_file():
            (path / 'fuente').mkdir()
            for name in ['index.html', 'app.js', 'estilo.css', 'clase.js', 'clase.css', 'zip.js', 'zip.css']:
                if (ROOT / 'fuente' / name).is_file():
                    shutil.copyfile(ROOT / 'fuente' / name, path / 'fuente' / name)
        else:
            if not os.environ.get('DEETSIADI_CLAVE'):
                raise SystemExit('Recupera fuente/ o configura DEETSIADI_CLAVE para esta prueba.')
            shutil.copyfile(ROOT / 'fuente.cifrado', path / 'fuente.cifrado')
            subprocess.run(['node', 'herramientas/descifrar.mjs'], cwd=path, check=True)
        # La página efímera nunca contiene la configuración ni la llave de la organización.
        (path / 'fuente/llave').write_bytes(base64.b64encode(secrets.token_bytes(32)))
        (path / 'fuente/instancia.json').write_text(json.dumps({
            'organizacion': 'Organización de prueba', 'subtitulo': 'Espacio de prueba',
            'cliente': 'cliente-local', 'carpeta': 'raiz-de-pruebas', 'enlaces': []
        }))
        password = secrets.token_urlsafe(24)
        subprocess.run(['node', 'herramientas/cifrar.mjs'], cwd=path, check=True,
                       env={**os.environ, 'DEETSIADI_CLAVE': password})
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
        try:
            yield browser, path / 'index.html', password
        finally:
            browser.close()


def pagina(browser, build, *, oauth=None, drive=None, **options):
    """Una pestaña sin acceso a red, con respuestas controladas por cada prueba."""
    page = browser.new_page(service_workers='block', **options)
    page.set_default_timeout(5000)

    def serve(route):
        url = route.request.url
        if url == ORIGIN:
            return route.fulfill(path=build, content_type='text/html')
        if url == GOOGLE and oauth:
            return route.fulfill(content_type='application/javascript', body=oauth)
        if urlsplit(url).hostname == 'www.googleapis.com' and drive:
            return drive(route)
        return route.abort()

    page.route('**/*', serve)
    return page
