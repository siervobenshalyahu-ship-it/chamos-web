// Chamos Web - GPL-3.0-or-later
import { leerSesion, borrarSesion } from './sesion.js';
import { pantallaAcceso, pantallaApp } from './ui.js';

const raiz = document.getElementById('app');
let backend = null;

async function mostrarApp(sesion) {
  const { abrir } = await import('./matrix.js');
  raiz.replaceChildren(Object.assign(document.createElement('div'), { className: 'vacio', textContent: 'Conectando…' }));
  try {
    backend = await abrir(sesion, (que) => { if (que === 'sesion') arrancar(); });
  } catch (e) { borrarSesion(); return arrancar('No se pudo abrir tu sesión. Entra otra vez.'); }
  pantallaApp(raiz, backend, async () => { await backend.cerrar(true); backend = null; arrancar(); });
}

async function arrancar() {
  if (new URLSearchParams(location.search).has('demo')) {
    const { crearDemo } = await import('./demo.js');
    backend = crearDemo();
    return pantallaApp(raiz, backend, () => location.assign(location.pathname));
  }
  const s = leerSesion();
  if (s) return mostrarApp(s);
  pantallaAcceso(raiz, async (usuario, clave) => {
    const { entrar } = await import('./matrix.js');
    const nueva = await entrar(usuario, clave);
    await mostrarApp(nueva);
  });
}
arrancar();
