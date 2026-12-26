"""Comprueba los dos pasos del acceso con recursos locales válidos e incompletos."""
import re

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


def luminance(rgb):
    channels = [v / 255 for v in rgb]
    light = [v / 12.92 if v <= .04045 else ((v + .055)/1.055)**2.4 for v in channels]
    return sum(a*b for a, b in zip(light, (.2126, .7152, .0722)))


def check_contrast(page, accent, ink):
    page.evaluate(STORE, dict(brand=dict(name='Prueba de color', accent=accent, ink=ink)))
    page.reload()
    expect(page.locator('form h1')).to_have_text('Prueba de color')
    page.evaluate('document.activeElement.blur()')
    styles = page.locator('[type=submit]').evaluate('''button => {
        const s = getComputedStyle(button);
        return [s.backgroundColor, s.color, s.outlineWidth];
    }''')
    bg, text = [bytes(map(int, re.findall(r'\d+', s))) for s in styles[:2]]
    assert bg == bytes.fromhex(accent[1:]), (accent, styles)
    dark, light = sorted([luminance(bg), luminance(text)])
    assert (light+.05)/(dark+.05) >= 4.5, (accent, styles)
    if 1.05/(luminance(bg)+.05) < 3:
        assert styles[2] != '0px', (accent, styles)


def check_motion(page, password):
    shapes = [
        '<circle cx="170" cy="245" r="95"><animate attributeName="cx" values="170;470;170" '
        'dur="2.75s" repeatCount="indefinite"/></circle>',
        '<style>@keyframes salto{to{transform:translateX(300px)}}'
        'circle{animation:salto 1.65s linear infinite alternate}</style><circle cx="170" cy="245" r="95"/>',
        '<style>@keyframes entrada{from{opacity:0}to{opacity:1}}'
        'circle{opacity:0;animation:entrada 2s .5s forwards}</style><circle cx="170" cy="245" r="95"/>'
    ]
    for shape, (width, height) in zip(shapes, [(1066, 650), (375, 812), (812, 375)]):
        drawing = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 490">' + shape + '</svg>'
        page.set_viewport_size(dict(width=width, height=height))
        page.evaluate(STORE, dict(brand=dict(align='right'), type='image/svg+xml', content=drawing))
        page.reload()
        for step in ('clave', 'cuenta'):
            if step == 'cuenta':
                page.fill('#clave', password)
                page.press('#clave', 'Enter')
                expect(page.locator('#googleLogin')).to_be_enabled()
            frame = page.locator('#loginBackground img')
            expect(frame).to_be_visible()
            assert frame.evaluate("""async img => {
                await img.decode();
                const c = document.createElement('canvas');
                const ctx = c.getContext('2d');
                ctx.drawImage(img, 0, 0, c.width, c.height);
                return ctx.getImageData(c.width*.26, c.height*.5, 1, 1).data[3];
            }""") == 255
            assert frame.evaluate("c => getComputedStyle(c).objectFit") == 'contain'
            snapshot = frame.screenshot()
            page.wait_for_timeout(300)
            assert snapshot == frame.screenshot()
            url = frame.get_attribute('src')
            page.emulate_media(reduced_motion='no-preference')
            expect(frame).not_to_have_attribute('src', url)
            expect(frame).to_be_visible()
            assert page.evaluate('mediaURLs.size') == 1
            url = frame.get_attribute('src')
            page.emulate_media(reduced_motion='reduce')
            expect(frame).not_to_have_attribute('src', url)
            expect(frame).to_be_visible()
            assert page.evaluate('mediaURLs.size') == 1
            assert snapshot == frame.screenshot()
    print('SVG con movimiento reducido y cambio de preferencia en ambos pasos OK')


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
    expect(page.locator('form > p').first).to_have_text('Espacio de prueba')
    assert page.locator('[type=submit]').evaluate('b => getComputedStyle(b).backgroundColor') == 'rgb(11, 87, 208)'
    assert not errors, errors
    print('Apariencia anterior incompleta OK')
    for accent, ink in [('#125994','#ffffff'), ('#808080','#ffffff'), ('#777777',None),
                        ('#888888','#10283e'), ('#ff0000','#ffffff'), ('#ffffff','#10283e'),
                        ('#ffe7e0','#ffffff'), ('#000000','#10283e')]:
        check_contrast(page, accent, ink)
    assert not errors, errors
    print('Contraste AA con ocho colores de marca OK')
    check_motion(page, password)
    assert not errors, errors
