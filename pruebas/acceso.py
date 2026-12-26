"""Ejecutar con Python y Playwright. Usa una instalación efímera sin datos reales."""
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect
import os, secrets, shutil, subprocess

root = Path(__file__).resolve().parents[1]
with TemporaryDirectory() as tmp, sync_playwright() as pw:
    path = Path(tmp)
    shutil.copytree(root / 'herramientas', path / 'herramientas')
    source = path / 'fuente'
    source.mkdir()
    (source / 'index.html').write_text("""<style id="gateStyle"></style><style id="appStyle"></style>
        <body><template id="inside"></template><p>Segunda pantalla</p>
        <script type="module">delete window.deleResume</script></body>""")
    for name in ['estilo.css', 'app.js']:
        (source / name).touch()
    password = secrets.token_hex(16)
    subprocess.run(['node', 'herramientas/cifrar.mjs'], cwd=path, check=True,
                   env={**os.environ, 'DEETSIADI_CLAVE':password})
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
    for width, height in [(320,568),(375,812),(812,375),(1366,768)]:
        page = browser.new_page(viewport=dict(width=width,height=height), reduced_motion='reduce')
        page.route('**/*',lambda route:route.fulfill(path=path/'index.html',content_type='text/html'))
        page.goto('https://prueba.invalid/')
        field = page.locator('#clave')
        expect(field).to_be_visible()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.locator('#ver').click()
        expect(field).to_have_attribute('type','text')
        field.fill('incorrecta')
        field.press('Enter')
        expect(page.locator('#aviso')).not_to_be_empty()
        expect(field).to_have_attribute('aria-invalid','true')
        expect(field).to_be_focused()
        field.fill(password)
        expect(page.locator('#aviso')).to_be_empty()
        expect(field).not_to_have_attribute('aria-invalid','true')
        field.press('Enter')
        expect(page.get_by_text('Segunda pantalla')).to_be_visible()
        page.close()
        print(width, 'OK')
