// Google Drive simulado en memoria, con cuentas, herencia de permisos, acceso limitado
// y la autorización por archivo del permiso drive.file. No se conecta a Google.
import { randomUUID } from 'node:crypto';

export const DIR = 'application/vnd.google-apps.folder';
const RANGO = { reader: 1, commenter: 2, writer: 3, owner: 4 };
const COMPLETO = 'https://www.googleapis.com/auth/drive';
const error = (status, reason, message = reason) => Object.assign(new Error(message), { status, reason });

export class Drive {
  constructor(cuentas) {
    this.cuentas = new Map(Object.entries(cuentas).map(([email, nombre], i) => [email, { email, nombre, id: 'perm' + String(i + 1).padStart(8, '0') }]));
    this.archivos = new Map();
    this.fichas = new Map();
    this.correos = [];
    this.registro = [];
    this.reloj = Date.now() - 3600000;
    this.fallos = [];
    this.retraso = 0;
  }
  ahora() { this.reloj = Math.max(this.reloj + 1, Date.now()); return new Date(this.reloj).toISOString(); }
  ficha(email, scopes) {
    const t = 'ficha-' + randomUUID();
    this.fichas.set(t, { email, scopes });
    return t;
  }
  // Alta directa, sin pasar por la aplicación.
  crear(duenyo, name, parent, extra = {}) {
    const id = extra.id || 'f' + randomUUID().replaceAll('-', '');
    const t = this.ahora();
    this.archivos.set(id, { id, name, mimeType: DIR, parents: parent ? [parent] : [], createdTime: t, modifiedTime: t, version: 1, appProperties: {}, trashed: false,
      limitada: false, app: new Set(), contenido: null, permisos: [{ email: duenyo, role: 'owner' }], ...extra, ...(extra.id ? {} : { id }) });
    return id;
  }
  dar(id, email, role) {
    const f = this.archivos.get(id);
    f.permisos = f.permisos.filter(p => p.email !== email || p.role === 'owner');
    f.permisos.push({ email, role });
  }
  // Permisos efectivos: email -> {role, directo, heredado}
  efectivos(f, visto = new Set()) {
    const mapa = new Map();
    if (visto.has(f.id)) return mapa;
    visto.add(f.id);
    const padre = f.parents[0] && this.archivos.get(f.parents[0]);
    if (padre && !f.limitada) for (const [email, p] of this.efectivos(padre, visto)) {
      mapa.set(email, { role: p.role === 'owner' ? 'writer' : p.role, heredado: p.role === 'owner' ? 'writer' : p.role });
    }
    for (const p of f.permisos) {
      const previo = mapa.get(p.email);
      mapa.set(p.email, { role: !previo || RANGO[p.role] >= RANGO[previo.role] ? p.role : previo.role, directo: p.role, heredado: previo?.heredado });
    }
    return mapa;
  }
  rol(f, email) { return this.efectivos(f).get(email)?.role; }
  soloMetadatos(f, email) {
    const padre = f.parents[0] && this.archivos.get(f.parents[0]);
    return !!(f.limitada && !this.rol(f, email) && padre && this.rol(padre, email));
  }
  vista(f, email) {
    const rol = this.rol(f, email), n = RANGO[rol] || 0, dir = f.mimeType === DIR;
    const duenyo = this.cuentas.get(f.permisos.find(p => p.role === 'owner').email);
    const padre = f.parents[0] && this.archivos.get(f.parents[0]);
    const verPadre = padre && (this.rol(padre, email) || this.soloMetadatos(padre, email));
    return {
      id: f.id, name: f.name, mimeType: f.mimeType, createdTime: f.createdTime, modifiedTime: f.modifiedTime, version: String(f.version), trashed: f.trashed,
      ...(verPadre ? { parents: f.parents } : {}), ...(Object.keys(f.appProperties).length ? { appProperties: { ...f.appProperties } } : {}),
      ...(f.contenido ? { size: String(f.contenido.length) } : {}), isAppAuthorized: f.app.has(email), ownedByMe: duenyo.email === email,
      owners: [{ permissionId: duenyo.id, emailAddress: duenyo.email, displayName: duenyo.nombre }], inheritedPermissionsDisabled: f.limitada,
      webViewLink: 'https://drive.google.com/' + f.id,
      capabilities: { canEdit: n >= 3, canCopy: !dir && n >= 1, canDownload: n >= 1, canTrash: n >= 3 && (n === 4 || this.rol(padre || f, email) === 'writer' || this.rol(padre || f, email) === 'owner'),
        canListChildren: dir && n >= 1, canAddChildren: dir && n >= 3, canShare: n >= 3, canMoveItemWithinDrive: n >= 3, canDisableInheritedPermissions: dir && n === 4, canEnableInheritedPermissions: dir && n === 4 }
    };
  }
  cumple(q, f, email) {
    const piezas = q.match(/'(?:\\'|[^'])*'|[(){}]|!=|=|[\w.]+/g);
    let i = 0;
    const texto = () => piezas[i++].slice(1, -1).replaceAll("\\'", "'");
    const o = () => { let v = y(); while (piezas[i] === 'or') { i++; const w = y(); v = v || w; } return v; };
    const y = () => { let v = uno(); while (piezas[i] === 'and') { i++; const w = uno(); v = v && w; } return v; };
    const uno = () => {
      const p = piezas[i];
      if (p === '(') { i++; const v = o(); if (piezas[i++] !== ')') throw error(400, 'invalid'); return v; }
      if (p === 'not') { i++; return !uno(); }
      if (p[0] === "'") { const v = texto(); if (piezas[i++] !== 'in') throw error(400, 'invalid');
        const lista = piezas[i++], rol = this.rol(f, v);
        if (lista === 'parents') return f.parents.includes(v);
        if (lista === 'writers') return RANGO[rol] >= 3;
        if (lista === 'readers') return rol === 'reader';
        throw error(400, 'invalid'); }
      i++;
      const op = piezas[i++];
      if (p === 'trashed') return f.trashed === (piezas[i++] === 'true');
      if (p === 'mimeType') { const v = texto(); return op === '=' ? f.mimeType === v : f.mimeType !== v; }
      if (p === 'name') { const v = texto(); return op === 'contains' ? f.name.toLowerCase().includes(v.toLowerCase()) : f.name === v; }
      if (p === 'appProperties') { i += 3; const k = texto(); i += 3; const v = texto(); i++; return f.appProperties[k] === v; }
      throw error(400, 'invalid', 'Consulta no admitida: ' + q);
    };
    return o();
  }
  exigir(id, email, minimo, scopes, escribir = false) {
    const f = this.archivos.get(id);
    if (!f || (!this.rol(f, email) && !this.soloMetadatos(f, email))) throw error(404, 'notFound');
    if ((RANGO[this.rol(f, email)] || 0) < minimo) throw error(403, 'insufficientFilePermissions');
    if (escribir && !scopes.includes(COMPLETO) && !f.app.has(email)) throw error(403, 'appNotAuthorizedToFile');
    return f;
  }
  tocar(f) { f.version++; f.modifiedTime = this.ahora(); }
  permisoVista(email, p) {
    const c = this.cuentas.get(email) || { id: 'ext' + Buffer.from(email).toString('hex'), nombre: email };
    return { id: c.id, type: 'user', role: p.role, displayName: c.nombre, emailAddress: email, deleted: false, pendingOwner: false };
  }
  emailDe(id) {
    for (const c of this.cuentas.values()) if (c.id === id) return c.email;
    return id.startsWith('ext') ? Buffer.from(id.slice(3), 'hex').toString() : '';
  }
  atender({ method, url, token, body, tipo }) {
    const u = new URL(url), s = this.fichas.get(token);
    if (!s) throw error(401, 'authError');
    const { email, scopes } = s, yo = this.cuentas.get(email), p = u.searchParams;
    const ruta = u.pathname.replace('/upload/drive/v3/', '/').replace('/drive/v3/', '/');
    this.registro.push({ method, ruta, email, q: p.get('q') });
    const fallo = this.fallos.findIndex(x => x.cuando({ method, ruta, email, q: p.get('q') || '', body }));
    if (fallo >= 0) { const x = this.fallos[fallo]; if (!--x.veces) this.fallos.splice(fallo, 1); throw error(x.status, x.reason || 'backendError'); }
    if (u.pathname === '/oauth2/v3/userinfo') return { sub: yo.id, email, email_verified: true };
    if (ruta === '/about') return { user: { displayName: yo.nombre, emailAddress: email, permissionId: yo.id } };
    if (method !== 'GET' && !scopes.some(x => /\/drive(\.file)?$/.test(x))) throw error(403, 'insufficientPermissions');
    if (ruta === '/files' && method === 'GET') {
      const q = p.get('q'), n = Math.min(Number(p.get('pageSize') || 100), 1000), desde = Number(p.get('pageToken') || 0);
      let rows = [...this.archivos.values()].filter(f => (this.rol(f, email) || this.soloMetadatos(f, email)) && this.cumple(q, f, email));
      if (p.get('orderBy') === 'createdTime desc') rows.sort((a, b) => b.createdTime.localeCompare(a.createdTime));
      const total = rows.length;
      rows = rows.slice(desde, desde + n);
      return { files: rows.map(f => this.vista(f, email)), incompleteSearch: false, ...(desde + n < total ? { nextPageToken: String(desde + n) } : {}) };
    }
    const partes = () => {
      if (!tipo?.startsWith('multipart/')) return { meta: JSON.parse(body?.toString() || '{}') };
      const marca = Buffer.from('--' + tipo.split('boundary=')[1]), trozos = [];
      for (let i = body.indexOf(marca); i >= 0;) { const j = body.indexOf(marca, i + marca.length); if (j < 0) break; trozos.push(body.subarray(i + marca.length + 2, j - 2)); i = j; }
      const cuerpo = t => t.subarray(t.indexOf('\r\n\r\n') + 4);
      return { meta: JSON.parse(cuerpo(trozos[0]).toString()), contenido: Buffer.from(cuerpo(trozos[1])) };
    };
    const revisar = props => { for (const [k, v] of Object.entries(props || {})) if (v !== null && Buffer.byteLength(k + v) > 124) throw error(400, 'invalid', 'appProperties demasiado largas'); };
    if (ruta === '/files' && method === 'POST') {
      const { meta, contenido } = partes(), padre = meta.parents?.[0];
      this.exigir(padre, email, 3, scopes);
      revisar(meta.appProperties);
      const id = this.crear(email, meta.name, padre, { mimeType: meta.mimeType || 'application/octet-stream', contenido: contenido || null,
        appProperties: Object.fromEntries(Object.entries(meta.appProperties || {}).filter(([, v]) => v !== null)), app: new Set([email]) });
      return this.vista(this.archivos.get(id), email);
    }
    let m = /^\/files\/([^/]+)\/copy$/.exec(ruta);
    if (m && method === 'POST') {
      const f = this.exigir(m[1], email, 1, scopes, true), { meta } = partes();
      this.exigir(meta.parents[0], email, 3, scopes);
      return this.vista(this.archivos.get(this.crear(email, meta.name || f.name, meta.parents[0], { mimeType: f.mimeType, contenido: f.contenido, app: new Set([email]) })), email);
    }
    m = /^\/files\/([^/]+)$/.exec(ruta);
    if (m) {
      const id = m[1];
      if (method === 'GET') {
        const f = this.exigir(id, email, p.get('alt') === 'media' ? 1 : 0, scopes);
        return p.get('alt') === 'media' ? { media: f.contenido || Buffer.alloc(0) } : this.vista(f, email);
      }
      if (method === 'PATCH') {
        const { meta, contenido } = partes(), f = this.exigir(id, email, 3, scopes, true);
        revisar(meta.appProperties);
        if (meta.inheritedPermissionsDisabled !== undefined) { if (this.rol(f, email) !== 'owner') throw error(403, 'insufficientFilePermissions'); f.limitada = meta.inheritedPermissionsDisabled; }
        if (meta.name) f.name = meta.name;
        if (meta.trashed !== undefined) f.trashed = meta.trashed;
        for (const [k, v] of Object.entries(meta.appProperties || {})) if (v === null) delete f.appProperties[k]; else f.appProperties[k] = v;
        if (contenido) f.contenido = contenido;
        if (p.get('addParents')) f.parents = [p.get('addParents')];
        this.tocar(f);
        return this.vista(f, email);
      }
    }
    m = /^\/files\/([^/]+)\/permissions(?:\/([^/]+))?$/.exec(ruta);
    if (m) {
      const [, id, perm] = m;
      const f = this.exigir(id, email, 3, scopes, method !== 'GET');
      if (method === 'GET') return { permissions: [...this.efectivos(f)].map(([e, x]) => this.permisoVista(e, x)) };
      if (method === 'POST') {
        const d = JSON.parse(body.toString()), e = d.emailAddress.toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw error(400, 'invalidSharingRequest');
        if (!f.permisos.some(x => x.email === e && RANGO[x.role] >= RANGO[d.role])) this.dar(id, e, d.role);
        if (p.get('sendNotificationEmail') !== 'false') this.correos.push({ para: e, carpeta: f.name, mensaje: p.get('emailMessage') || '' });
        this.tocar(f);
        return this.permisoVista(e, { role: d.role });
      }
      const e = this.emailDe(decodeURIComponent(perm)), directo = f.permisos.find(x => x.email === e);
      if (!directo) throw error(this.efectivos(f).has(e) ? 403 : 404, this.efectivos(f).has(e) ? 'cannotModifyInheritedPermission' : 'notFound');
      if (method === 'DELETE') { f.permisos = f.permisos.filter(x => x !== directo); this.tocar(f); return null; }
      directo.role = JSON.parse(body.toString()).role; this.tocar(f);
      return this.permisoVista(e, directo);
    }
    throw error(404, 'notFound', ruta);
  }
  /** Subida reanudable: se abre una sesión y el archivo llega en trozos. `cortes` simula caídas de red a mitad. */
  subidaPorPartes(q) {
    const u = new URL(q.url()), sesiones = this.sesiones ||= new Map();
    if (q.method() === 'POST' && u.searchParams.get('uploadType') === 'resumable') {
      const token = q.headers().authorization?.slice(7), id = randomUUID();
      const meta = JSON.parse(q.postData()), email = this.fichas.get(token)?.email;
      this.exigir(meta.parents?.[0], email, 3, this.fichas.get(token).scopes);
      sesiones.set(id, { token, meta, total: Number(q.headers()['x-upload-content-length']), datos: Buffer.alloc(0) });
      return { status: 200, body: '', headers: { location: 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=' + id } };
    }
    if (q.method() !== 'PUT') return null;
    const s = sesiones.get(u.searchParams.get('upload_id'));
    if (!s) return { status: 404, body: '{}' };
    const rango = /^bytes (?:(\d+)-(\d+)|\*)\/(\d+)$/.exec(q.headers()['content-range']);
    if (!rango || Number(rango[3]) !== s.total) return { status: 400, body: '{}' };
    if (rango[1] !== undefined) {
      const trozo = q.postDataBuffer() || Buffer.alloc(0);
      if (Number(rango[1]) !== s.datos.length || trozo.length !== rango[2] - rango[1] + 1) return { status: 400, body: '{}' };
      this.partes = (this.partes || 0) + 1;
      if (this.cortes?.includes(this.partes)) { s.datos = Buffer.concat([s.datos, trozo.subarray(0, 256 * 1024)]); return 'corte'; }
      s.datos = Buffer.concat([s.datos, trozo]);
    }
    if (s.datos.length < s.total) return { status: 308, body: '', headers: s.datos.length ? { range: 'bytes=0-' + (s.datos.length - 1) } : {} };
    if (!s.id) s.id = this.crear(this.fichas.get(s.token).email, s.meta.name, s.meta.parents[0], { mimeType: s.meta.mimeType, contenido: s.datos, app: new Set([this.fichas.get(s.token).email]) });
    return { status: 200, contentType: 'application/json', body: JSON.stringify({ id: s.id, name: s.meta.name, parents: s.meta.parents }) };
  }
  async conectar(contexto, cuenta) {
    // cuenta() devuelve {email, scopes?} para la siguiente ventana de Google.
    await contexto.exposeFunction('__fichaDePrueba', scope => {
      const c = cuenta(scope);
      if (!c) return { error: 'access_denied' };
      const scopes = c.scopes || scope.split(' ');
      return { access_token: this.ficha(c.email, scopes), expires_in: c.dura || 3600, scope: scopes.join(' ') };
    });
    await contexto.route('https://accounts.google.com/gsi/client', r => r.fulfill({ contentType: 'text/javascript', body: `
      window.google={accounts:{oauth2:{
        hasGrantedAllScopes:(r,...s)=>s.every(x=>r.scope.split(' ').includes(x)),
        initTokenClient:c=>({requestAccessToken(){window.__fichaDePrueba(c.scope).then(c.callback)}})
      }}}` }));
    await contexto.route('https://www.googleapis.com/**', async r => {
      const q = r.request();
      if (this.retraso) await new Promise(ok => setTimeout(ok, this.retraso));
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      try {
        if (q.method() === 'OPTIONS') return await r.fulfill({ status: 204, headers: cors });
        const porPartes = this.subidaPorPartes(q);
        if (porPartes === 'corte') return await r.abort('connectionreset');
        if (porPartes) return await r.fulfill({ ...porPartes, headers: { ...cors, 'access-control-expose-headers': 'Location, Range', ...porPartes.headers } });
        const x = this.atender({ method: q.method(), url: q.url(), token: q.headers().authorization?.slice(7), body: q.postDataBuffer(), tipo: q.headers()['content-type'] });
        if (x?.media) {
          const trozo = /^bytes=(\d+)-(\d+)$/.exec(q.headers().range || '');
          if (!trozo || this.sinTrozos) return await r.fulfill({ status: 200, headers: cors, body: x.media });
          const datos = Buffer.from(x.media), parte = datos.subarray(Number(trozo[1]), Number(trozo[2]) + 1);
          (this.trozos ||= []).push(parte.length);
          return await r.fulfill({ status: 206, headers: cors, body: parte });
        }
        return await r.fulfill(x === null ? { status: 204, headers: cors } : { status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(x) });
      } catch (e) {
        if (!e.status) { if (!/closed|handled/.test(e.message)) console.error(e); return; }
        return r.fulfill({ status: e.status, headers: cors, contentType: 'application/json', body: JSON.stringify({ error: { code: e.status, message: e.message, errors: [{ reason: e.reason, message: e.message }] } }) }).catch(() => {});
      }
    });
  }
}
