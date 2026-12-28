// Chamos Web - GPL-3.0-or-later
// Cifrado de archivos para salas cifradas (AES-CTR, como pide Matrix) con el WebCrypto del navegador.
const b64 = (u8) => { let s = ''; for (const x of u8) s += String.fromCharCode(x); return btoa(s).replace(/=+$/, ''); };
const desdeB64 = (t) => {
  let s = String(t).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
};

/** Cifra un ArrayBuffer. Devuelve los datos cifrados y los datos de la clave para el mensaje. */
export async function cifrarArchivo(buf) {
  const iv = new Uint8Array(16); crypto.getRandomValues(iv.subarray(0, 8));
  const clave = await crypto.subtle.generateKey({ name: 'AES-CTR', length: 256 }, true, ['encrypt', 'decrypt']);
  const datos = await crypto.subtle.encrypt({ name: 'AES-CTR', counter: iv, length: 64 }, clave, buf);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', datos));
  const jwk = await crypto.subtle.exportKey('jwk', clave);
  return { datos, clave: { alg: 'A256CTR', ext: true, k: jwk.k, key_ops: ['encrypt', 'decrypt'], kty: 'oct' }, iv: b64(iv), hash: b64(hash) };
}

/** Descifra un archivo recibido (objeto "file" del mensaje). Verifica que no fue alterado. */
export async function descifrarArchivo(buf, file) {
  const hash = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', buf)));
  const esperado = String(file.hashes && file.hashes.sha256 || '').replace(/=+$/, '').replace(/-/g, '+').replace(/_/g, '/');
  if (hash !== esperado) throw new Error('El archivo no coincide con su firma.');
  const clave = await crypto.subtle.importKey('jwk', { kty: 'oct', alg: 'A256CTR', k: file.key.k, ext: true, key_ops: ['decrypt'] }, { name: 'AES-CTR' }, false, ['decrypt']);
  return crypto.subtle.decrypt({ name: 'AES-CTR', counter: desdeB64(file.iv), length: 64 }, clave, buf);
}
