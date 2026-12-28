// Chamos Web - GPL-3.0-or-later
// Inicio de sesión con la cuenta Matrix (OIDC con PKCE), igual que la app de Chamos: la contraseña
// se escribe en la página de matrix.org, nunca aquí. No hay ninguna opción de restablecer identidad.
import { SERVIDOR, guardarSesion } from './sesion.js';

const K = 'chamos_web_oidc';
const KC = 'chamos_web_oidc_cliente';
const redirigir = () => location.origin + '/';
const aleatorio = (n) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return a; };
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const leer = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
const poner = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

async function json(url, opciones) {
  const r = await fetch(url, opciones);
  if (!r.ok) { const e = new Error('http ' + r.status); e.httpStatus = r.status; throw e; }
  return r.json();
}

/** Datos del servidor de cuentas (el que usa matrix.org). */
async function metadatos() {
  for (const ruta of ['/_matrix/client/v1/auth_metadata', '/_matrix/client/unstable/org.matrix.msc2965/auth_metadata']) {
    try { return await json(SERVIDOR + ruta); } catch (e) { /* prueba la siguiente */ }
  }
  const { issuer } = await json(SERVIDOR + '/_matrix/client/unstable/org.matrix.msc2965/auth_issuer');
  return json(issuer.replace(/\/?$/, '/') + '.well-known/openid-configuration');
}

async function clienteId(meta) {
  const guardado = leer(KC);
  if (guardado && guardado.issuer === meta.issuer && guardado.origen === location.origin) return guardado.id;
  const r = await json(meta.registration_endpoint, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      client_name: 'Chamos Web', client_uri: location.origin + '/', redirect_uris: [redirigir()],
      response_types: ['code'], grant_types: ['authorization_code', 'refresh_token'],
      application_type: 'web', token_endpoint_auth_method: 'none'
    })
  });
  poner(KC, { id: r.client_id, issuer: meta.issuer, origen: location.origin });
  return r.client_id;
}

/** Paso 1: manda a la persona a la página de la cuenta Matrix. */
export async function empezar() {
  const meta = await metadatos();
  const id = await clienteId(meta);
  const verificador = b64url(aleatorio(48));
  const reto = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verificador)));
  const estado = b64url(aleatorio(16));
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const dispositivo = Array.from(aleatorio(10), (x) => abc[x % abc.length]).join('');
  const estable = (meta.scopes_supported || []).includes('urn:matrix:client:api:*');
  const api = estable ? 'urn:matrix:client:api:*' : 'urn:matrix:org.matrix.msc2967.client:api:*';
  const dev = (estable ? 'urn:matrix:client:device:' : 'urn:matrix:org.matrix.msc2967.client:device:') + dispositivo;
  poner(K, { estado, verificador, dispositivo, id, token: meta.token_endpoint, issuer: meta.issuer });
  const u = new URL(meta.authorization_endpoint);
  u.search = new URLSearchParams({
    client_id: id, response_type: 'code', redirect_uri: redirigir(), scope: 'openid ' + api + ' ' + dev,
    state: estado, code_challenge: reto, code_challenge_method: 'S256', response_mode: 'query'
  }).toString();
  location.assign(u.toString());
}

/** Paso 2: al volver de la página de la cuenta, cambia el código por la sesión. Devuelve null si no hay nada que completar. */
export async function completar() {
  const p = new URLSearchParams(location.search);
  if (!p.has('state') || !(p.has('code') || p.has('error'))) return null;
  const guardado = leer(K);
  history.replaceState(null, '', location.pathname);
  try { localStorage.removeItem(K); } catch (e) {}
  if (!guardado || guardado.estado !== p.get('state')) throw new Error('Respuesta inesperada. Vuelve a intentarlo.');
  if (p.has('error')) throw new Error(p.get('error') === 'access_denied' ? 'Cancelaste el inicio de sesión.' : 'matrix.org no permitió entrar (' + p.get('error') + ').');
  const t = await json(guardado.token, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code', code: p.get('code'), redirect_uri: redirigir(),
      client_id: guardado.id, code_verifier: guardado.verificador
    }).toString()
  });
  const quien = await json(SERVIDOR + '/_matrix/client/v3/account/whoami', { headers: { authorization: 'Bearer ' + t.access_token } });
  const s = {
    baseUrl: SERVIDOR, accessToken: t.access_token, refreshToken: t.refresh_token || null,
    expiraEn: Date.now() + (t.expires_in || 300) * 1000, userId: quien.user_id,
    deviceId: quien.device_id || guardado.dispositivo, clienteId: guardado.id, tokenEndpoint: guardado.token
  };
  guardarSesion(s);
  return s;
}

/** Renueva el acceso con el token de refresco. Devuelve la sesión actualizada (y la guarda). */
export async function renovar(sesion) {
  if (!sesion.refreshToken || !sesion.tokenEndpoint) throw new Error('sin refresco');
  const t = await json(sesion.tokenEndpoint, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: sesion.refreshToken, client_id: sesion.clienteId }).toString()
  });
  sesion.accessToken = t.access_token;
  sesion.refreshToken = t.refresh_token || sesion.refreshToken;
  sesion.expiraEn = Date.now() + (t.expires_in || 300) * 1000;
  guardarSesion(sesion);
  return sesion;
}
