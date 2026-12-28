// Chamos Web - GPL-3.0-or-later
// Convierte lo que escribe la persona (clave de recuperación o contraseña/PIN) en la clave de 32 bytes
// del almacén secreto de Matrix. No depende de la librería: solo base58 y PBKDF2 del navegador.
const ABC = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

/** Clave de recuperación con formato "EsTc 3xyz ..." -> 32 bytes, o null si no tiene ese formato. */
export function decodificarClave(texto) {
  const s = String(texto || '').replace(/\s+/g, '');
  if (s.length < 40) return null;
  let n = 0n;
  for (const ch of s) { const i = ABC.indexOf(ch); if (i < 0) return null; n = n * 58n + BigInt(i); }
  const bytes = [];
  while (n > 0n) { bytes.unshift(Number(n & 255n)); n >>= 8n; }
  for (const ch of s) { if (ch === '1') bytes.unshift(0); else break; }
  if (bytes.length !== 35 || bytes[0] !== 0x8b || bytes[1] !== 0x01) return null;
  let paridad = 0; for (const b of bytes.slice(0, 34)) paridad ^= b;
  if (paridad !== bytes[34]) return null;
  return new Uint8Array(bytes.slice(2, 34));
}

/** Contraseña o PIN -> 32 bytes, con los datos (sal, vueltas) que guardó la cuenta. */
export async function derivarDeContrasena(texto, info) {
  if (!info || info.algorithm !== 'm.pbkdf2' || !info.salt || !info.iterations) return null;
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey('raw', enc.encode(texto), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(info.salt), iterations: info.iterations, hash: 'SHA-512' }, base, info.bits || 256);
  return new Uint8Array(bits);
}
