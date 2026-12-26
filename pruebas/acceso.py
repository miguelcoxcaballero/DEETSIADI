"""Ejecutar con Python y Playwright. Usa una instalación efímera sin datos reales."""
from playwright.sync_api import expect
from entorno import instalacion, pagina, ORIGIN

with instalacion(simple=True) as (browser, build, password):
    for width, height in [(320,568),(375,812),(812,375),(1366,768)]:
        page = pagina(browser, build, viewport=dict(width=width,height=height), reduced_motion='reduce')
        page.goto(ORIGIN)
        field = page.locator('#clave')
        expect(field).to_be_visible()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.locator('#ver').click()
        expect(field).to_have_attribute('type','text')
        expect(field).to_have_js_property('spellcheck', False)
        expect(field).to_have_attribute('autocapitalize', 'none')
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
