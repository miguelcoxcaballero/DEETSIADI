"""Identidad y permisos efectivos. Ejecutar con python pruebas/acceso_permisos.py."""
from playwright.sync_api import expect

from entorno import instalacion
from drive_local import Drive, inicio, listo


def denegado(page, text, button='#googleLogin'):
    page.locator(button).click()
    expect(page.locator('#aviso')).to_contain_text(text)
    expect(page.locator('#googleLogin')).to_be_enabled()
    expect(page.locator('#ownerLogin')).to_be_enabled()
    expect(page.locator('#sidebar')).to_have_count(0)


with instalacion() as (browser, build, password):
    drive = Drive()
    page = inicio(browser, build, password, drive)
    page.evaluate('window.cancelLogin = true')
    denegado(page, 'cerrado')
    page.evaluate('window.cancelLogin = false; window.noRead = true')
    denegado(page, 'lectura')
    assert not drive.requests
    page.evaluate('window.noRead = false')
    drive.verified = False
    denegado(page, 'verificada')
    drive.verified = True
    drive.mismatch = True
    denegado(page, 'no coincide')
    drive.mismatch = False
    drive.root_access = False
    denegado(page, 'carpeta')
    drive.root_access = True
    drive.grants = {'todo'}
    denegado(page, 'propietaria', '#ownerLogin')
    assert not drive.writes
    print('Cancelación, lectura, verificación, cuenta, carpeta y propiedad OK')

    # Ningún intento previo debe conferir permisos al acceso que tiene éxito.
    drive.grants.clear()
    page.locator('#googleLogin').click()
    listo(page)
    for selector in ['#create', '#account', '#membersLink', '#removed']:
        expect(page.locator(selector)).to_be_hidden()
    page.locator('.tile').click()
    expect(page.locator('#editGroup')).to_be_hidden()
    expect(page.locator('#create:visible, .createPill:visible')).to_have_count(0)
    assert not drive.writes
    page.close()
    print('Lector tras varios reintentos OK')

    for mode in ('editor', 'propietario', 'sin escritura', 'solo tareas'):
        drive = Drive()
        drive.identity = mode.split()[0]
        drive.owner = mode == 'propietario'
        drive.grants = {'tareas-local'} if mode == 'solo tareas' else {'todo'}
        page = inicio(browser, build, password, drive, viewport=dict(width=1366, height=800))
        if mode == 'sin escritura':
            page.evaluate('window.noWrite = true')
        page.locator('#ownerLogin' if drive.owner else '#googleLogin').click()
        listo(page)
        admin = mode in ('editor', 'propietario')
        for selector in ['#create', '#account', '#membersLink', '#removed']:
            assert page.locator(selector).evaluate('el => !el.hidden') == admin, (mode, selector)
        page.locator('.tile').click()
        expect(page.locator('h1')).to_have_text('Área A')
        if mode == 'solo tareas':
            expect(page.locator('.announce')).to_have_count(0)
            page.locator('#classHead [data-tab="Tareas"]').click()
            page.locator('#create:visible, .createPill:visible').first.click()
            expect(page.locator('#composer [data-new=Tarea]')).to_be_visible()
            for selector in ['#composer [data-new=Aviso]', '#composer [data-new=Evento]', '#newSubgroup']:
                expect(page.locator(selector)).to_be_hidden()
        elif mode == 'sin escritura':
            expect(page.locator('#create:visible, .createPill:visible')).to_have_count(0)
        assert not drive.writes
        page.close()
        print(mode, 'OK')
