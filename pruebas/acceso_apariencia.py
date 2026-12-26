"""Comprueba los dos pasos del acceso con recursos locales válidos e incompletos."""
from playwright.sync_api import expect

from drive_local import OAUTH
from entorno import instalacion, pagina, ORIGIN


STORE = """async ({brand, type, content}) => {
    const body = new FormData();
    body.append('brand', JSON.stringify(brand));
    if (type) body.append('media', new Blob([content], {type}), 'fondo');
    const cache = await caches.open('deetsiadi-acceso-v1');
    await cache.put('/.login-appearance', new Response(body));
}"""
WATCH = """{
    const urls = window.mediaURLs = new Set();
    const {createObjectURL, revokeObjectURL} = URL;
    URL.createObjectURL = object => {
        const url = createObjectURL(object);
        urls.add(url);
        return url;
    };
    URL.revokeObjectURL = url => { urls.delete(url); revokeObjectURL(url) };
}"""


def centered(page):
    expect(page.locator('form h1')).to_have_text('Nombre de prueba')
    expect(page.locator('main.withCover, main.illustrated, .loginMark, #loginBackground > *')).to_have_count(0)
    assert page.evaluate('mediaURLs.size') == 0
    rect = page.locator('form').bounding_box()
    assert abs(rect['x'] + rect['width']/2 - page.viewport_size['width']/2) < 1, rect


with instalacion() as (browser, build, password):
    page = pagina(browser, build, oauth=OAUTH, reduced_motion='reduce')
    page.add_init_script(WATCH)
    errors = []
    page.on('pageerror', lambda error: errors.append(error))
    page.goto(ORIGIN)
    for kind, body in [('image/svg+xml', ''), ('image/svg+xml', '<svg'),
                       ('image/png', 'incompleta'), ('video/mp4', 'incompleto')]:
        data = dict(name='Nombre de prueba', align='right', logo='data:image/png;base64,AAAA')
        page.evaluate(STORE, dict(brand=data, type=kind, content=body))
        page.reload()
        centered(page)
        page.fill('#clave', password)
        page.press('#clave', 'Enter')
        expect(page.locator('#googleLogin')).to_be_enabled()
        centered(page)
        print(kind, len(body), 'OK')

    drawing = '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100"><rect width="160" height="100"/></svg>'
    page.evaluate(STORE, dict(brand=dict(name=None, subtitle=42, accent='transparent'),
                              type='image/svg+xml', content=drawing))
    page.reload()
    expect(page.locator('#loginBackground img')).to_be_visible()
    assert page.evaluate('mediaURLs.size') == 1
    expect(page.locator('form h1')).to_have_text('Intranet')
    expect(page.locator('form > p').first).to_have_text('Delegación de Estudiantes')
    assert page.locator('[type=submit]').evaluate('b => getComputedStyle(b).backgroundColor') == 'rgb(18, 89, 148)'
    assert not errors, errors
    print('Apariencia anterior incompleta OK')
