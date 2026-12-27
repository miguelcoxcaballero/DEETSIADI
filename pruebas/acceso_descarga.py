"""Retrasa la segunda mitad de la página en un servidor efímero de bucle local."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Event, Thread

from playwright.sync_api import expect
from entorno import instalacion


with instalacion(simple=True) as (browser, build, password):
    html = build.read_bytes()
    cut = html.index(b"const datosBase64 = '") + 35
    deliver = Event()

    class Local(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            if self.path != '/':
                return self.send_error(404)
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(html)))
            self.end_headers()
            self.wfile.write(html[:cut])
            if deliver.wait(12):
                self.wfile.write(html[cut:])

    with ThreadingHTTPServer(('127.0.0.1', 0), Local) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        page = browser.new_page(reduced_motion='reduce')
        page.set_default_timeout(4000)
        errors = []
        page.on('pageerror', lambda error: errors.append(error))
        try:
            url = f'http://127.0.0.1:{server.server_port}/'
            page.goto(url, wait_until='commit')
            field = page.locator('#clave')
            field.fill(password)
            assert page.evaluate('document.readyState') == 'loading'
            field.press('Enter')
            expect(page.locator('[type=submit]')).to_have_attribute('aria-busy', 'true', timeout=1500)
            expect(field).to_have_js_property('readOnly', True)
            page.keyboard.press('Enter')
            deliver.set()
            expect(page.get_by_text('Segunda pantalla')).to_be_visible()
            assert page.url == url and not errors
            print('Un único envío aunque todavía se esté descargando la página OK')

            # El servidor ya entregó el formulario, pero no llega el final de la página.
            # La copia de recarga simulada caduca mientras el navegador todavía espera.
            deliver.clear()
            page.evaluate("""() => {
                const until = Date.now() + 1800;
                sessionStorage.setItem('dele:recarga:1', JSON.stringify({
                    until, expires: until + 60000, id: 'prueba', token: 'simulado', key: 'simulada'
                }));
            }""")
            page.reload(wait_until='commit')
            expect(page.locator('#resuming')).to_be_visible(timeout=1400)
            expect(page.locator('#resuming')).not_to_be_visible(timeout=3900)
            assert page.evaluate('sessionStorage.length') == 0
            assert page.evaluate('document.readyState') == 'loading'
            expect(page.locator('#aviso')).to_contain_text('descarga', ignore_case=True)
            expect(field).to_be_editable()
            deliver.set()
            page.wait_for_load_state('domcontentloaded')
            expect(page.locator('#resuming')).not_to_be_visible()
            field.fill(password)
            field.press('Enter')
            expect(page.get_by_text('Segunda pantalla')).to_be_visible()
            assert not errors
            print('La recuperación termina al caducar incluso si el servidor sigue esperando OK')

            # Detener en la barra del navegador no siempre emite DOMContentLoaded.
            page.clock.install()
            for before in (True, False):
                deliver.clear()
                page.goto(url, wait_until='commit')
                field.fill(password)
                if before:
                    page.evaluate('window.stop()')
                field.press('Enter')
                if not before:
                    expect(page.locator('[type=submit]')).to_have_attribute('aria-busy', 'true')
                    page.evaluate('window.stop()')
                if page.evaluate("document.readyState==='loading'"):
                    page.clock.fast_forward(16000)
                expect(page.locator('#aviso')).to_contain_text('Descarga incompleta')
                expect(field).to_be_editable()
                expect(field).not_to_have_attribute('aria-invalid', 'true')
                expect(page.locator('[type=submit]')).to_be_enabled()
                deliver.set()
            assert not errors
            print('Detener la página antes o después de pulsar Enter libera el formulario OK')
        finally:
            deliver.set()
            page.close()
            server.shutdown()
            thread.join()

    page = browser.new_page(reduced_motion='reduce')
    partial = html[:html.rindex(b'<script>', 0, cut)]
    page.route('**/*', lambda route: route.fulfill(body=partial, content_type='text/html'))
    page.goto('https://prueba.invalid/')
    page.fill('#clave', password)
    page.press('#clave', 'Enter')
    expect(page.locator('#aviso')).to_contain_text('Descarga incompleta')
    expect(page.locator('#clave')).not_to_have_attribute('aria-invalid', 'true')
    expect(page.locator('#clave')).to_be_editable()
    print('Una descarga interrumpida no se confunde con un error de contraseña OK')
