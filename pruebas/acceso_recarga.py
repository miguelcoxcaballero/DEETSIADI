"""Verifica en Chromium que la sesión no se transfiere fuera de una recarga autorizada."""
from playwright.sync_api import expect

from entorno import instalacion, ORIGIN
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


with instalacion() as (browser, build, password):
    drive = Drive()
    page = login(browser, build, password, drive)
    page.locator('.tile').click()
    page.locator('[data-tab="Tareas"]').click()
    for width in [1366, 375]:
        page.set_viewport_size(dict(width=width, height=810))
        before = len(drive.requests)
        page.reload()
        expect(page.locator('body[data-view="Tareas"] main:not(.loading)')).to_be_visible()
        expect(page.locator('h1')).to_have_text('Área A')
        assert page.evaluate('loginFrames') == 0
        assert page.evaluate('sessionStorage.length === 0 && !window.deleResume')
        assert any(p.endswith('/userinfo') for p in drive.requests[before:])
    print('Recarga en escritorio y móvil con nueva verificación y sin destellos OK')
    drive.root_access = False
    page.reload()
    logged_out(page)
    page.close()
    print('Acceso revocado OK')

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
