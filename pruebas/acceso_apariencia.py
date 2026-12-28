"""Comprueba los dos pasos del acceso con recursos locales válidos e incompletos."""
import re
from base64 import b64encode
from struct import pack
from zlib import compress, crc32

from playwright.sync_api import expect

from drive_local import OAUTH
from entorno import instalacion, pagina, ORIGIN


STORE = """async ({brand, type, content}) => {
    const body = new FormData();
    body.append('brand', JSON.stringify(brand));
    const data = content?.base64 ? Uint8Array.from(atob(content.base64), c => c.charCodeAt(0)) : content;
    if (type) body.append('media', new Blob([data], {type}), 'fondo');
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


def check_loaded(frame):
    assert frame.evaluate("""async img => {
        await img.decode();
        return mediaURLs.size === 1 && mediaURLs.has(img.src);
    }""")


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
            # El fondo ya puede ocupar su sitio mientras se está leyendo el SVG.
            frame = page.locator('#loginBackground img[src^="blob:"]')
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
            check_loaded(frame)
            url = frame.get_attribute('src')
            page.emulate_media(reduced_motion='reduce')
            expect(frame).not_to_have_attribute('src', url)
            expect(frame).to_be_visible()
            check_loaded(frame)
            assert snapshot == frame.screenshot()
    print('SVG con movimiento reducido y cambio de preferencia en ambos pasos OK')


def png(animado, relleno=0):
    # Dos fotogramas de un píxel y distinto color. Los metadatos pueden preceder a acTL.
    def bloque(tipo, datos):
        return pack('>I', len(datos)) + tipo + datos + pack('>I', crc32(tipo + datos))

    def control(indice):
        return bloque(b'fcTL', pack('>IIIIIHHBB', indice, 1, 1, 0, 0, 1, 3, 0, 0))

    imagen = b'\x89PNG\r\n\x1a\n' + bloque(b'IHDR', pack('>IIBBBBB', 1, 1, 8, 2, 0, 0, 0))
    if relleno:
        imagen += bloque(b'tEXt', b'Description\0acTL' + b'x' * relleno)
    if animado:
        imagen += bloque(b'acTL', pack('>II', 2, 0)) + control(0)
    imagen += bloque(b'IDAT', compress(b'\0\x0b\x57\xd0'))
    if animado:
        imagen += control(1) + bloque(b'fdAT', pack('>I', 2) + compress(b'\0\xdc\x51\x34'))
    return dict(base64=b64encode(imagen + bloque(b'IEND', b'')).decode('ascii'))


def check_png(page, password):
    page.set_viewport_size(dict(width=1066, height=650))
    for animado, relleno in ((False, 70000), (True, 0), (True, 70000)):
        page.evaluate(STORE, dict(brand=dict(align='right'), type='image/png', content=png(animado, relleno)))
        page.reload()
        fondo = page.locator('#loginBackground')
        for step in ('clave', 'cuenta'):
            if step == 'cuenta':
                page.fill('#clave', password)
                page.press('#clave', 'Enter')
                expect(page.locator('#googleLogin')).to_be_enabled()
            if animado:
                expect(fondo.locator('canvas')).to_be_visible()
                assert page.evaluate('mediaURLs.size') == 0
            else:
                expect(fondo.locator('img')).to_be_visible()
                assert fondo.locator('img').evaluate('async i => {await i.decode(); return i.naturalWidth}') == 1
                assert page.evaluate('mediaURLs.size') == 1
    print('PNG estático y animado con metadatos largos y movimiento reducido OK')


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
    frame = page.locator('#loginBackground img[src^="blob:"]')
    expect(frame).to_be_visible()
    check_loaded(frame)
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
    check_png(page, password)
    assert not errors, errors
