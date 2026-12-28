"""Ejecutar con python pruebas/acceso_pantallas.py. No contacta con Google."""
from playwright.sync_api import expect
from entorno import instalacion, pagina, ORIGIN

# Ilustración de prueba sin recursos externos y una marca dibujada en memoria.
APPEARANCE = """async ([align, largo]) => {
  const logo = document.createElement('canvas');
  logo.width = largo && align === 'center' ? 640 : 120; logo.height = 96;
  logo.getContext('2d').fillRect(0, 0, 120, 96);
  const mark = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 490"><rect width="640" height="490"/></svg>';
  const cache = await caches.open('deetsiadi-acceso-v1');
  const body = new FormData();
  const name = largo ? 'Intranet de la Delegación de Estudiantes ETSIADI' : 'Intranet';
  const subtitle = largo ? 'Equipo de estudiantes de la Escuela de Ingeniería Aeroespacial y Diseño Industrial'
                         : 'Delegación de Estudiantes';
  body.append('brand', JSON.stringify({name, subtitle,
    align, accent:'#185d90', ink:'#ffffff', logo:logo.toDataURL()}));
  body.append('media', new Blob([mark], {type:'image/svg+xml'}), 'imagen.svg');
  await cache.put('/.login-appearance', new Response(body));
}"""
OAUTH = """window.google={accounts:{oauth2:{
  initTokenClient(c){ return {requestAccessToken(){c.callback({error:'access_denied'})}} },
  hasGrantedAllScopes(){ return true }
}}}"""
SIZES = [(320,568), (375,812), (568,320), (640,360), (667,375), (768,1024), (1024,600), (1366,768), (1600,900), (1920,1080), (2560,1440), (3840,2160)]


def check_layout(page, align, stage, largo):
    anchura_anterior = 0
    for w, h in SIZES:
        page.set_viewport_size(dict(width=w, height=h))
        details = (align, stage, w, h, largo)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), details
        box = page.locator('form').bounding_box()
        assert box['y'] >= 0 and box['y'] + box['height'] <= h + 1, (details, box)
        assert box['width'] >= 270, (details, box)
        if largo:
            lines = page.locator('h1.longName').evaluate('(el) => el.offsetHeight / parseFloat(getComputedStyle(el).lineHeight)')
            assert lines <= 3.1, (details, lines)
        if h <= 400:
            logo = page.locator('.loginMark').bounding_box()
            title = page.locator('h1').bounding_box()
            assert logo['x'] + logo['width'] <= title['x'], details
        pic = page.locator('#loginBackground img').bounding_box()
        assert min(pic['height'], pic['width']) >= 70, (details, pic)
        assert (pic['x'] + pic['width'] <= box['x'] + 1 or box['x'] + box['width'] <= pic['x'] + 1 or
                pic['y'] + pic['height'] <= box['y'] + 1 or box['y'] + box['height'] <= pic['y'] + 1), details
        if w >= 1366:
            # Al llegar al ancho máximo del formulario el dibujo no debe empezar a encogerse.
            assert pic['width'] + 1 >= anchura_anterior, (details, anchura_anterior, pic)
            anchura_anterior = pic['width']
            if align == 'left':
                assert box['x'] < pic['x']
            elif align == 'right':
                assert box['x'] > pic['x']
            else:
                assert abs(box['x'] + box['width'] / 2 - w / 2) <= 1
        if w <= 375:
            # Formulario abajo, al alcance del pulgar.
            assert pic['y'] + pic['height'] <= box['y'] + 1 and h - box['y'] - box['height'] <= 40, details
    print(align, stage, 'largo' if largo else 'corto', len(SIZES), 'OK')


def check_keyboard(page, stage):
    for w, h in [(320, 256), (360, 270), (568, 256), (844, 280)]:
        page.set_viewport_size(dict(width=w, height=h))
        form = page.locator('form').bounding_box()
        assert form['y'] >= 0 and form['y'] + form['height'] <= h + 1, (stage, w, h, form)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        for button in page.locator('form button:visible').all():
            # Medir en la página evita el redondeo de coordenadas entre el navegador y Playwright.
            box = button.evaluate("el => el.getBoundingClientRect().toJSON()")
            assert box['height'] >= 44 and box['width'] >= 44, (stage, w, h, box)
    print(stage, 'con el teclado abierto OK')


def check_large_title(page, position, largo):
    # Ampliar el texto al doble, también en la disposición con logo junto al título.
    for width, height in [(320, 568), (360, 900), (520, 360), (520, 502), (768, 1024), (820, 1180)]:
        page.set_viewport_size(dict(width=width, height=height))
        breaks = page.locator('h1').evaluate('''h => {
            const size = h.style.fontSize, text = h.firstChild;
            h.style.fontSize = 2 * parseFloat(getComputedStyle(h).fontSize) + 'px';
            const split = [];
            for (const word of text.data.matchAll(/[^ ]+/g)) {
                const r = document.createRange();
                r.setStart(text, word.index);
                r.setEnd(text, word.index + word[0].length);
                if (r.getClientRects().length > 1) split.push(word[0]);
            }
            h.style.fontSize = size;
            return split;
        }''')
        assert not breaks, (width, height, position, largo, breaks)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')


def check_large_actions(page):
    # Ampliar el texto o separar las letras no debe juntar los dos botones.
    for width, height, style in [
        (320, 640, 'font-size: 28px'),
        (768, 1024, 'letter-spacing: .12em; word-spacing: .16em; line-height: 1.5')
    ]:
        page.set_viewport_size(dict(width=width, height=height))
        sizes = page.locator('.loginActions').evaluate('''(row, style) => {
            const buttons = [...row.querySelectorAll('button')];
            const before = buttons.map(b => b.style.cssText);
            buttons.forEach(b => b.style.cssText = style);
            const boxes = buttons.map(b => {
                const {left, top, right, bottom} = b.getBoundingClientRect();
                return {left, top, right, bottom, overflow: b.scrollWidth - b.clientWidth};
            });
            buttons.forEach((b, i) => b.style.cssText = before[i]);
            return boxes;
        }''', style)
        a, b = sizes
        assert all(0 <= box['left'] < box['right'] <= width and box['overflow'] <= 1 for box in sizes), sizes
        assert a['right'] <= b['left'] or a['bottom'] <= b['top'], sizes
    print('Acciones separadas con texto ampliado y espaciado OK')


def check_google(page):
    # Al cancelar en Google hay que poder ver el aviso, cambiar de cuenta o volver.
    for error in (False, True):
        if error:
            page.locator('#googleLogin').click()
            expect(page.locator('#aviso')).to_contain_text('no ha autorizado')
        for w, h in [(320,216), (320,256), (320,481), (375,280), (520,216), (520,241), (520,401),
                     (568,256), (568,320), (844,280), (844,390)]:
            page.set_viewport_size(dict(width=w, height=h))
            for selector in ['#userLabel', '#googleLogin', '#goBack', '#ownerLogin'] + (['#aviso'] if error else []):
                box = page.locator(selector).bounding_box()
                assert box and box['y'] >= -1 and box['y'] + box['height'] <= h + 1, (selector, w, h, box)
                if selector not in ('#userLabel', '#aviso'):
                    # Firefox puede transmitir 43.999998 al restar bordes fraccionarios.
                    assert round(min(box['height'], box['width']), 4) >= 44, (selector, w, h, box)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            if error and h in (216, 320):
                page.keyboard.press('Tab')
                for selector in ('#goBack', '#ownerLogin', '#googleLogin'):
                    button = page.locator(selector)
                    button.focus()
                    expect_ring(button)
                    assert button.evaluate('''n => {
                      const style = getComputedStyle(n), rect = n.getBoundingClientRect();
                      const ring = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth);
                      return [...document.querySelectorAll('#stepGoogle button,#userLabel,#aviso')].every(e => {
                        if (n === e) return true;
                        const other = e.getBoundingClientRect();
                        return Math.max(rect.top-other.bottom, other.top-rect.bottom,
                                        rect.left-other.right, other.left-rect.right) >= ring;
                      });
                    }'''), (w, h, selector)
    print('Acciones, foco y aviso de Google en horizontal OK')


def expect_ring(element):
    expect(element).to_have_css('outline-style', 'solid')
    assert element.evaluate("n => parseFloat(getComputedStyle(n).outlineWidth) >= 2")


def check_compact_focus(page):
    page.set_viewport_size(dict(width=320, height=216))
    page.locator('#clave').focus()
    for selector in ['#ver', 'form button[type=submit]']:
        page.keyboard.press('Tab')
        button = page.locator(selector)
        expect(button).to_be_focused()
        expect_ring(button)
        # Ni el botón de mostrar la clave ni el de continuar deben tapar el borde del campo.
        assert button.evaluate("""el => {
            const css = getComputedStyle(el), box = el.getBoundingClientRect();
            const r = parseFloat(css.outlineOffset) + parseFloat(css.outlineWidth);
            const field = document.querySelector('.campo').getBoundingClientRect();
            return el.id === 'ver' ? box.right + r < field.right :
                parseFloat(css.outlineOffset) > 0 && box.top - r > field.bottom;
        }"""), selector


def check_forced_colors(page):
    # En los temas de contraste el sistema suprime fondos y sombras.
    for scheme in ['dark', 'light']:
        page.emulate_media(forced_colors='active', color_scheme=scheme)
        if not page.evaluate("matchMedia('(forced-colors: active)').matches"):
            continue
        page.set_viewport_size(dict(width=375, height=812))
        field = page.locator('#clave')
        field.focus()
        expect_ring(page.locator('.campo'))
        page.keyboard.press('Tab')
        expect(page.locator('#ver')).to_be_focused()
        expect(page.locator('.campo')).to_have_css('outline-style', 'none')
        expect_ring(page.locator('#ver'))
        submit = page.locator('form button[type=submit]')
        assert submit.evaluate("n => parseFloat(getComputedStyle(n).borderTopWidth) >= 1")
    page.emulate_media(forced_colors='none', color_scheme='light')


def check_warning(page):
    page.set_viewport_size(dict(width=320, height=256))
    field = page.locator('#clave')
    field.fill('incorrecta')
    field.press('Enter')
    expect(page.locator('#aviso')).not_to_be_empty()
    expect(field).to_be_focused()
    expect_ring(page.locator('.campo'))
    for w, h in [(320, 216), (320, 256), (360, 270), (520, 256), (568, 240), (812, 240), (844, 280)]:
        page.set_viewport_size(dict(width=w, height=h))
        for selector in ['.loginMark', 'h1', 'label', '#clave', '#ver', 'button[type=submit]', '#aviso']:
            box = page.locator(selector).bounding_box()
            assert box and box['y'] >= -1 and box['y'] + box['height'] <= h + 1, (selector, w, h, box)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    expect(page.locator('form p').first).to_be_visible()
    print('Nombre largo y aviso con el teclado abierto OK')


def check_overlay(page):
    # En el móvil el teclado puede desplazar la parte visible sin cambiar innerHeight.
    def visual(height=None, top=0, zoom=1):
        page.evaluate("""([height, top, zoom]) => {
          const event = visualViewport.height === height && visualViewport.scale === zoom ? 'scroll' : 'resize';
          const values = {height, offsetTop: top, scale: zoom};
          for (const [k,v] of Object.entries(values)) {
            if (height === null) delete visualViewport[k];
            else Object.defineProperty(visualViewport, k, {value:v, configurable:true});
          }
          visualViewport.dispatchEvent(new Event(event));
          return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        }""", [height, top, zoom])

    for w, h, visible, top in [(320,568,256,134), (390,844,420,0), (390,844,420,132),
                               (568,320,197,72), (844,390,248,43), (1024,768,256,106), (1024,768,438,21)]:
        page.set_viewport_size(dict(width=w, height=h))
        visual()
        normal = page.locator('form').bounding_box()
        visual(visible, 0)
        if top:
            visual(visible, top)
        for selector in ['.loginMark', 'h1', 'label', '#clave', '#ver', 'button[type=submit]', '#aviso']:
            box = page.locator(selector).bounding_box()
            assert box and box['y'] >= top - 1 and box['y'] + box['height'] <= top + visible + 1, (selector, w, top, box)
        expect(page.locator('#clave')).to_be_focused()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        visual(visible, top, 1.5)
        assert page.locator('form').bounding_box() == normal, ('zoom', w, h)
        visual()
        assert page.locator('form').bounding_box() == normal, ('cerrar', w, h)
    # Con texto al doble, la cabecera puede ocupar por sí sola el alto visible.
    field = page.locator('#clave')
    texts = page.locator('form :is(h1, p, label, input, button)')

    def check_controls(*selectors):
        visual(visible, top)
        expect(field).to_be_focused()
        for selector in selectors:
            box = page.locator(selector).bounding_box()
            assert box['y'] >= top - 1 and box['y'] + box['height'] <= top + visible + 1, (selector, box)

    for w, h, visible, top in [(390, 844, 288, 32), (568, 320, 186, 14)]:
        page.set_viewport_size(dict(width=w, height=h))
        visual()
        texts.evaluate_all("""els => {
            const sizes = els.map(el => parseFloat(getComputedStyle(el).fontSize));
            els.forEach((el, i) => el.style.fontSize = 2 * sizes[i] + 'px');
        }""")
        field.fill('prueba')
        check_controls('.campo', 'button[type=submit]')
        page.keyboard.press('Enter')
        expect(page.locator('#aviso')).not_to_be_empty()
        check_controls('.campo', 'button[type=submit]', '#aviso')
        # Quien vuelve a leer la cabecera debe poder desplazarse sin saltos.
        page.locator('main').evaluate('el => el.scrollTop = 0')
        visual(visible, top + 6)
        assert page.locator('main').evaluate('el => el.scrollTop') == 0
        texts.evaluate_all("els => els.forEach(el => el.style.removeProperty('font-size'))")
        visual()
    print('Teclado superpuesto, desplazamiento y zoom OK')


with instalacion() as (browser, build, password):
    page = pagina(browser, build, oauth=OAUTH, has_touch=True, reduced_motion='reduce')
    page.goto(ORIGIN)
    check_compact_focus(page)
    check_forced_colors(page)
    for position, largo in [('left', False), ('center', False), ('right', False), ('left', True), ('right', True), ('center', True)]:
        page.evaluate(APPEARANCE, [position, largo])
        page.reload()
        expect(page.locator('.loginMark')).to_be_visible()
        check_layout(page, position, 'clave', largo)
        if (position, largo) in [('right', False), ('left', True), ('center', True)]:
            check_large_title(page, position, largo)
        if position == 'right' and not largo:
            page.locator('#clave').focus()
            check_keyboard(page, 'clave')
            expect(page.locator('#clave')).to_be_focused()
        if position in ('right', 'center') and largo:
            check_warning(page)
            check_overlay(page)
        if position == 'center' and largo:
            page.evaluate("sessionStorage.setItem('abrir-apariencia','1')")
        page.locator('#clave').fill(password)
        page.locator('#clave').press('Enter')
        expect(page.locator('#googleLogin')).to_be_enabled()
        expect(page.locator('.loginMark')).to_be_visible()
        check_layout(page, position, 'Google', largo)
        if position == 'left' and not largo:
            check_large_actions(page)
        if position == 'right' and not largo:
            check_keyboard(page, 'Google')
        if position in ('right', 'center') and largo:
            if position == 'center':
                expect(page.locator('#userLabel')).to_contain_text('Ajustes')
            check_google(page)
