# Chamos Web

Versión web de la app de mensajes **Chamos**, con el mismo estilo neón. Usa el protocolo **Matrix** (matrix.org) y la misma cuenta de la app.

- Licencia: **GPL-3.0-or-later** (ver `LICENSE`).
- Publicación: Cloudflare Pages (`chamos-web.pages.dev`). Comando de compilación: `npm install && npm run build`. Carpeta de salida: `dist`.
- Librería de Matrix: [`matrix-js-sdk`](https://github.com/matrix-org/matrix-js-sdk) (Apache-2.0).

## Regla de seguridad (no cambiar)
La versión web **nunca** ofrece restablecer la identidad de la cuenta (cross-signing). Si alguien no puede verificar su dispositivo, la web muestra: *"Restablece tu identidad desde la aplicación o crea una cuenta nueva."* La verificación es solo por código QR o clave de recuperación.

## Ver el estilo sin cuenta
Abre `/?demo` para ver datos de mentira.

## Estado
1. Entrar con la cuenta, lista de chats, leer y escribir mensajes, fotos y videos sin cifrar. (listo, en pruebas)
2. Verificación del dispositivo (QR y clave) y chats cifrados.
3. Estados y Videos. 4. Muro. 5. Mi teléfono y llamadas.
