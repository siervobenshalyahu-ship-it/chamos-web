// Chamos Web - GPL-3.0-or-later
// Conexión con Matrix (matrix.org) usando la librería oficial matrix-js-sdk.
// REGLA DE SEGURIDAD: esta versión web NUNCA ofrece restablecer la identidad de la cuenta (cross-signing).
// Quien no pueda verificar su dispositivo debe restablecer la identidad desde la app o crear una cuenta nueva.
import { SERVIDOR, guardarSesion, borrarSesion } from './sesion.js';

let sdk = null;
async function cargar() { if (!sdk) sdk = await import('matrix-js-sdk'); return sdk; }

/** Inicia sesión con usuario y contraseña. Devuelve la sesión para guardarla. */
export async function entrar(usuario, clave) {
  const m = await cargar();
  const c = m.createClient({ baseUrl: SERVIDOR });
  const u = usuario.trim().replace(/^@/, '').split(':')[0];
  const r = await c.login('m.login.password', {
    identifier: { type: 'm.id.user', user: u }, password: clave, initial_device_display_name: 'Chamos Web'
  });
  const s = { baseUrl: SERVIDOR, accessToken: r.access_token, userId: r.user_id, deviceId: r.device_id };
  guardarSesion(s);
  return s;
}

/** Abre el cliente con una sesión guardada y devuelve un objeto sencillo para la pantalla. */
export async function abrir(sesion, avisar) {
  const m = await cargar();
  const store = new m.IndexedDBStore({ indexedDB: window.indexedDB, localStorage: window.localStorage, dbName: 'chamos-web-sync' });
  const oidc = sesion.refreshToken ? await import('./oidc.js') : null;
  if (oidc && sesion.expiraEn && Date.now() > sesion.expiraEn - 60000) await oidc.renovar(sesion);
  const cli = m.createClient({
    baseUrl: sesion.baseUrl, accessToken: sesion.accessToken, userId: sesion.userId, deviceId: sesion.deviceId,
    store, timelineSupport: true,
    ...(oidc ? {
      refreshToken: sesion.refreshToken,
      tokenRefreshFunction: async () => {
        const n = await oidc.renovar(sesion);
        return { accessToken: n.accessToken, refreshToken: n.refreshToken, expiry: new Date(n.expiraEn) };
      }
    } : {})
  });
  await store.startup();
  try { await cli.initRustCrypto(); } catch (e) { console.warn('cifrado no disponible', e); }
  let oyente = null, pendiente = false;
  const avisarCambio = () => {
    if (pendiente) return; pendiente = true;
    setTimeout(() => { pendiente = false; if (oyente) oyente(); }, 150);
  };
  cli.on(m.ClientEvent.Sync, (estado) => { if (estado === 'PREPARED' || estado === 'SYNCING') avisarCambio(); });
  cli.on(m.RoomEvent.Timeline, avisarCambio);
  cli.on(m.RoomEvent.Name, avisarCambio);
  cli.on(m.RoomEvent.Receipt, avisarCambio);
  cli.on(m.MatrixEventEvent.Decrypted, avisarCambio);
  cli.on(m.HttpApiEvent.SessionLoggedOut, () => { borrarSesion(); if (avisar) avisar('sesion'); });
  await cli.startClient({ initialSyncLimit: 25, lazyLoadMembers: true });

  const sala = (id) => cli.getRoom(id);
  const nombreDe = (room, ev) => {
    const mi = room && room.getMember(ev.getSender());
    return (mi && mi.name) || ev.getSender();
  };
  const resumen = (ev) => {
    if (!ev) return '';
    if (ev.isDecryptionFailure && ev.isDecryptionFailure()) return 'Mensaje cifrado';
    const c = ev.getContent() || {};
    switch (c.msgtype) {
      case 'm.image': return 'Foto';
      case 'm.video': return 'Video';
      case 'm.audio': return 'Audio';
      case 'm.file': return 'Archivo';
      default: return typeof c.body === 'string' ? c.body : '';
    }
  };
  const interesante = (ev) => ev.getType() === 'm.room.message' || ev.getType() === 'm.room.encrypted';

  return {
    demo: false,
    usuario: sesion.userId,
    alCambiar(cb) { oyente = cb; },

    async salas() {
      return cli.getVisibleRooms().filter(r => r.getMyMembership() === 'join').map(r => {
        const evs = r.getLiveTimeline().getEvents().filter(interesante);
        const ult = evs[evs.length - 1];
        return {
          id: r.roomId, nombre: r.name || 'Chat', directo: !!(r.getDMInviter && r.getDMInviter()),
          ts: ult ? ult.getTs() : (r.getLastActiveTimestamp ? r.getLastActiveTimestamp() : 0),
          noLeidos: r.getUnreadNotificationCount ? r.getUnreadNotificationCount() : 0,
          ultimo: ult ? resumen(ult) : 'Sin mensajes'
        };
      }).sort((a, b) => b.ts - a.ts);
    },

    async mensajes(id) {
      const r = sala(id); if (!r) return [];
      return r.getLiveTimeline().getEvents().filter(interesante).map(ev => {
        const c = ev.getContent() || {};
        const base = { id: ev.getId(), de: ev.getSender(), nombreDe: nombreDe(r, ev), yo: ev.getSender() === sesion.userId, ts: ev.getTs() };
        if (ev.isDecryptionFailure && ev.isDecryptionFailure()) return { ...base, tipo: 'cifrado' };
        if (ev.getType() === 'm.room.encrypted') return { ...base, tipo: 'cifrado' };
        if (c.msgtype === 'm.image' || c.msgtype === 'm.video' || c.msgtype === 'm.audio') {
          return { ...base, tipo: c.msgtype.slice(2), texto: c.body || '', mxc: c.url || null, cifradoArchivo: !!c.file };
        }
        if (c.msgtype === 'm.file') return { ...base, tipo: 'archivo', texto: c.body || 'Archivo' };
        return { ...base, tipo: 'texto', texto: typeof c.body === 'string' ? c.body : '' };
      });
    },

    async masAntiguos(id) {
      const r = sala(id); if (!r) return false;
      await cli.scrollback(r, 30);
      return true;
    },
    async enviar(id, texto) { await cli.sendTextMessage(id, texto); },
    async marcarLeido(id) {
      const r = sala(id); if (!r) return;
      const evs = r.getLiveTimeline().getEvents(); const ult = evs[evs.length - 1];
      if (ult && ult.getId()) { try { await cli.sendReadReceipt(ult); } catch (e) {} }
    },

    /** true si este dispositivo ya está verificado (puede leer los mensajes cifrados viejos). */
    async verificado() {
      try {
        const cr = cli.getCrypto(); if (!cr) return false;
        const e = await cr.getDeviceVerificationStatus(sesion.userId, sesion.deviceId);
        return !!(e && e.crossSigningVerified);
      } catch (e) { return false; }
    },

    /** Foto, video o audio sin cifrar: se pide con la sesión y se muestra como blob. */
    async urlMedia(mxc, ancho, alto) {
      if (!mxc) return null;
      const url = ancho ? cli.mxcUrlToHttp(mxc, ancho, alto, 'scale', false, true, true) : cli.mxcUrlToHttp(mxc, undefined, undefined, undefined, false, true, true);
      if (!url) return null;
      const r = await fetch(url, { headers: { Authorization: 'Bearer ' + sesion.accessToken } });
      if (!r.ok) return null;
      return URL.createObjectURL(await r.blob());
    },

    async cerrar(borrar) {
      try { cli.stopClient(); } catch (e) {}
      if (borrar) { try { await cli.logout(true); } catch (e) {} borrarSesion(); try { indexedDB.deleteDatabase('chamos-web-sync'); } catch (e) {} }
    }
  };
}
