// Chamos Web - GPL-3.0-or-later
// Guarda la sesión de Matrix en este navegador.
const CLAVE = 'chamos_web_sesion';
export const SERVIDOR = 'https://matrix.org';

export function leerSesion() {
  try { const s = JSON.parse(localStorage.getItem(CLAVE) || 'null'); return s && s.accessToken ? s : null; } catch (e) { return null; }
}
export function guardarSesion(s) { try { localStorage.setItem(CLAVE, JSON.stringify(s)); } catch (e) {} }
export function borrarSesion() { try { localStorage.removeItem(CLAVE); } catch (e) {} }
