"""Verifica en Chromium que la sesión no se transfiere fuera de una recarga autorizada."""
import os
import secrets
import subprocess

from playwright.sync_api import expect

from entorno import instalacion, ORIGIN, GOOGLE
from drive_local import Drive, inicio, listo

# Mide fotogramas reales. No inspecciona el valor de las credenciales.
FRAMES = """(() => {
  window.loginFrames = 0;
  function observe() {
    if (document.body?.dataset.view) return;
    if (document.querySelector('main form')?.checkVisibility({visibilityProperty:true}))
      window.loginFrames++;
    requestAnimationFrame(observe);
  }
  requestAnimationFrame(observe);
})();"""


def login(browser, build, password, drive, owner=False):
    page = inicio(browser, build, password, drive, viewport=dict(width=1366, height=800))
    page.add_init_script(FRAMES)
    page.locator('#ownerLogin' if owner else '#googleLogin').click()
    listo(page)
    return page


def logged_out(page):
    expect(page.locator('#clave')).to_be_visible()
    expect(page.locator('#sidebar')).to_have_count(0)
    assert page.evaluate('sessionStorage.length === 0')


def publicar(build, password):
    """Vuelve a generar la copia de prueba, sin escribir en el repositorio."""
    subprocess.run(['node', 'herramientas/cifrar.mjs'], cwd=build.parent, check=True,
                   env={**os.environ, 'DEETSIADI_CLAVE': password})


with instalacion() as (browser, build, password):
    drive = Drive()
    page = login(browser, build, password, drive)
    page.locator('.tile').click()
    page.locator('#classHead [data-tab="Tareas"]').click()
    previous = build.read_bytes()
    publicar(build, password)
    assert previous != build.read_bytes()
    for width in [1366, 375]:
        page.set_viewport_size(dict(width=width, height=810))
        before = len(drive.requests)
        page.reload()
        expect(page.locator('body[data-view="Tareas"] main:not(.loading)')).to_be_visible()
        expect(page.locator('h1')).to_have_text('Área A')
        assert page.evaluate('loginFrames') == 0
        assert page.evaluate('sessionStorage.length === 0 && !window.deleResume')
        assert any(p.endswith('/userinfo') for p in drive.requests[before:])
    print('Actualización en escritorio y móvil con nueva verificación y sin destellos OK')
    drive.root_access = False
    page.reload()
    logged_out(page)
    page.close()
    print('Acceso revocado OK')

    drive = Drive()
    page = login(browser, build, password, drive)
    page.route(GOOGLE, lambda route: route.abort('failed'))
    # Acorta solo la vigencia de la copia de recarga, sin adelantar el reloj de Google.
    page.evaluate("""window.addEventListener('pagehide', () => {
        const key = 'dele:recarga:1', saved = JSON.parse(sessionStorage.getItem(key));
        saved.until = Date.now() + 3000;
        sessionStorage.setItem(key, JSON.stringify(saved));
    }, {once:true})""")
    page.reload()
    expect(page.locator('#aviso')).to_contain_text('reintentar')
    page.wait_for_function('() => sessionStorage.length === 0')
    expect(page.locator('#sidebar')).to_have_count(0)
    page.unroute(GOOGLE)
    page.locator('#googleLogin').click()
    listo(page)
    assert not drive.writes
    page.close()
    print('La copia de recarga caduca aunque falle la carga de Google. Reintento OK')

    drive = Drive()
    page = login(browser, build, password, drive)
    page.route(GOOGLE, lambda route: route.abort('failed'))
    page.reload()
    expect(page.locator('#aviso')).to_contain_text('reintentar')
    page.unroute(GOOGLE)
    page.reload()
    listo(page)
    assert page.evaluate('sessionStorage.length === 0 && !window.deleResume && loginFrames === 0')
    page.close()
    print('Segunda recarga antes de que termine el acceso de Google OK')

    for reason in ('cuenta distinta', 'pérdida de propiedad', 'caducidad', 'bloqueo', 'navegación'):
        drive = Drive()
        drive.owner = reason == 'pérdida de propiedad'
        if drive.owner:
            drive.identity = 'propietario'
        page = login(browser, build, password, drive, drive.owner)
        if reason == 'cuenta distinta':
            drive.identity = 'otra'
        if reason == 'pérdida de propiedad':
            drive.owner = False
        if reason == 'caducidad':
            page.evaluate('''() => {
                const future = Date.now() + 7200000;
                Date.now = () => future;
            }''')
        if reason == 'bloqueo':
            page.locator('#profile').click()
            page.locator('#lock').click()
            logged_out(page)
        if reason == 'navegación':
            page.goto(ORIGIN)
        else:
            page.reload()
        logged_out(page)
        assert not drive.writes
        page.close()
        print(reason, 'OK')

    drive = Drive()
    page = login(browser, build, password, drive)
    replacement = secrets.token_urlsafe(24)
    publicar(build, replacement)
    n = len(drive.requests)
    page.reload()
    logged_out(page)
    expect(page.locator('#aviso')).to_contain_text('versión actual')
    assert not any(path.endswith('/userinfo') for path in drive.requests[n:])
    page.fill('#clave', replacement)
    page.press('#clave', 'Enter')
    expect(page.locator('#googleLogin')).to_be_enabled()
    page.close()
    print('El cambio de contraseña interrumpe la recarga antes de consultar Google OK')
