"""Respuestas locales de Google para la intranet. Por defecto, rechaza toda escritura."""
from urllib.parse import parse_qs, urlsplit
import re

from playwright.sync_api import expect
from entorno import ORIGIN, pagina

OAUTH = """window.google = { accounts: { oauth2: {
    initTokenClient(opts) {
        return { requestAccessToken() {
            if (window.cancelLogin) return opts.error_callback();
            opts.callback({access_token:'local',expires_in:3600});
        }};
    },
    hasGrantedAllScopes(_, scope) {
        if (scope.endsWith('/drive.readonly')) return !window.noRead;
        return scope.endsWith('/drive.file') && !window.noWrite;
    }
}}};"""
HEADERS = {
    'Access-Control-Allow-Origin':ORIGIN.rstrip('/'),
    'Access-Control-Allow-Headers':'authorization,content-type',
    'Access-Control-Allow-Methods':'GET,POST,PATCH,DELETE',
}
DIR = 'application/vnd.google-apps.folder'


class Drive:
    """Curso de prueba con un área. Los identificadores son internos a cada ensayo."""
    def __init__(self):
        self.identity = 'lector'
        self.verified = True
        self.mismatch = False
        self.root_access = True
        self.owner = False
        self.grants = set()
        self.requests = []
        self.writes = []
        self.root = None
        self.folders = {
            'curso-local': ('2025-2026', None),
            'area-local': ('Área A', 'curso-local'),
            'tareas-local': ('Tareas', 'area-local'),
            'eventos-local': ('Calendario', 'area-local'),
            'avisos-local': ('Publicaciones', 'area-local'),
        }

    def folder(self, key):
        name, parent = self.folders.get(key, ('Raíz', None))
        root = key == self.root
        write = self.owner or 'todo' in self.grants or key in self.grants
        return dict(id=key, name=name, mimeType=DIR, parents=[] if root else [parent or self.root],
                    appProperties={'courseCatalog': 'local'} if key == 'curso-local' else {},
                    owners=[dict(permissionId='propietario')], ownedByMe=self.owner,
                    capabilities=dict(canListChildren=(not root or self.root_access),
                                      canAddChildren=write, canEdit=write, canShare=write, canTrash=write))

    def list_files(self, query):
        parents = re.findall("'([^']+)' in parents", query)
        if 'name contains' in query or 'appProperties has' in query:
            return []
        return [self.folder(key) for key, (_, parent) in self.folders.items()
                if (parent or self.root) in parents]

    def read(self, path, query):
        if path.endswith('/userinfo'):
            return dict(sub='cuenta', email=self.identity+'@example.invalid', email_verified=self.verified)
        if path.endswith('/about'):
            identity = 'otra' if self.mismatch else self.identity
            return dict(user=dict(permissionId=self.identity, displayName=self.identity,
                                  emailAddress=identity+'@example.invalid'))
        if path.endswith('/files'):
            q = query['q'][0]
            if self.root is None:
                self.root = re.search("'([^']+)' in parents", q).group(1)
            return dict(files=self.list_files(q))
        if path.startswith('/drive/v3/files/') and not path.endswith('/permissions'):
            key = path.split('/')[-1]
            if self.root is None:
                self.root = key
            if key == self.root or key in self.folders:
                return self.folder(key)
        raise AssertionError('La prueba no esperaba esta lectura')

    def __call__(self, route):
        request = route.request
        if request.method == 'OPTIONS':
            return route.fulfill(status=204, headers=HEADERS)
        url = urlsplit(request.url)
        assert request.headers.get('authorization') == 'Bearer local'
        self.requests.append(url.path)
        if request.method != 'GET':
            self.writes.append(request.method)
            return route.fulfill(status=403, json={}, headers=HEADERS)
        return route.fulfill(json=self.read(url.path, parse_qs(url.query)), headers=HEADERS)


def inicio(browser, build, password, drive, **options):
    page = pagina(browser, build, drive=drive, oauth=OAUTH, **options)
    page.goto(ORIGIN)
    page.locator('#clave').fill(password)
    page.locator('#clave').press('Enter')
    expect(page.locator('#googleLogin')).to_be_enabled()
    return page


def listo(page):
    expect(page.locator('main:not(.loading) .tile')).to_have_count(1)
    expect(page.locator('#postsRetry')).to_be_hidden()
