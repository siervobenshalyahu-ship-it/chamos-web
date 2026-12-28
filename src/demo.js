// Chamos Web - GPL-3.0-or-later
// Modo de demostración (?demo): datos de mentira para ver el estilo sin cuenta.
const ahora = Date.now();
const salas = [
  { id: '!a', nombre: 'Familia', directo: false, ts: ahora - 60e3, noLeidos: 3 },
  { id: '!b', nombre: 'Rafael', directo: true, ts: ahora - 3600e3, noLeidos: 0 },
  { id: '!c', nombre: 'Chamos de Maracaibo', directo: false, ts: ahora - 86400e3, noLeidos: 12 }
];
const msgs = {
  '!a': [
    { id: '1', de: '@mama:matrix.org', nombreDe: 'Mamá', yo: false, ts: ahora - 300e3, tipo: 'texto', texto: '¿Ya llegaste?' },
    { id: '2', de: '@yo:matrix.org', nombreDe: 'Yo', yo: true, ts: ahora - 200e3, tipo: 'texto', texto: 'Sí, todo bien. Llegué hace rato.' },
    { id: '3', de: '@papa:matrix.org', nombreDe: 'Papá', yo: false, ts: ahora - 60e3, tipo: 'cifrado', texto: '' },
    { id: '5', de: '@mama:matrix.org', nombreDe: 'Mamá', yo: false, ts: ahora - 50e3, tipo: 'texto', texto: 'Qué bueno', responde: { id: '2', quien: 'Yo', texto: 'Sí, todo bien.' }, reacciones: [{ emoji: '❤️', n: 2, mio: true, miId: 'r1' }] },
    { id: '6', de: '@mama:matrix.org', nombreDe: 'Mamá', yo: false, ts: ahora - 40e3, tipo: 'texto', texto: '\uD83D\uDC4A Puñito' }
  ],
  '!b': [{ id: '4', de: '@rafa:matrix.org', nombreDe: 'Rafael', yo: false, ts: ahora - 3600e3, tipo: 'texto', texto: 'Epa, qué fino.' }],
  '!c': []
};

export function crearDemo() {
  let oyente = null;
  if (typeof window !== 'undefined') window.__cambio = () => oyente && oyente(); // solo para pruebas del modo demostración
  return {
    demo: true,
    usuario: '@yo:matrix.org',
    alCambiar(cb) { oyente = cb; },
    async salas() { return salas.map(s => ({ ...s, ultimo: (msgs[s.id].slice(-1)[0] || {}).texto || (msgs[s.id].length ? 'Mensaje cifrado' : 'Sin mensajes') })); },
    async mensajes(id) { return msgs[id] || []; },
    async masAntiguos() { return false; },
    async enviarArchivo(id, f) { (msgs[id] = msgs[id] || []).push({ id: String(Date.now()), de: '@yo:matrix.org', nombreDe: 'Yo', yo: true, ts: Date.now(), tipo: 'archivo', texto: f.name, mxc: null }); if (oyente) oyente(); },
    async enviarVoz() {},
    async reaccionar() {},
    async borrar() {},
    async urlMediaCifrado() { return null; },
    async enviar(id, texto) { (msgs[id] = msgs[id] || []).push({ id: String(Date.now()), de: '@yo:matrix.org', nombreDe: 'Yo', yo: true, ts: Date.now(), tipo: 'texto', texto }); if (oyente) oyente(); },
    async marcarLeido() {},
    async verificado() { return false; },
    async verificarConOtroDispositivo(cb) { setTimeout(() => cb({ fase: 'listo', qr: null }), 300); return { usarEmojis() { cb({ fase: 'emoji', emojis: [['🐶', 'Perro'], ['🔥', 'Fuego'], ['🌳', 'Árbol'], ['🎸', 'Guitarra'], ['🚀', 'Cohete'], ['🍎', 'Manzana'], ['⭐', 'Estrella']] }); }, confirmar() { cb({ fase: 'hecho' }); }, noCoinciden() { cb({ fase: 'cancelado' }); }, cancelar() {} }; },
    async usarClaveRecuperacion() { return { ok: false, mensaje: 'Modo demostración: no hay cuenta real.' }; },
    async urlMedia() { return null; },
    async cerrar() {}
  };
}
