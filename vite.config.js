// Chamos Web - GPL-3.0-or-later
import { defineConfig } from 'vite';

export default defineConfig({
  build: { target: 'es2022', outDir: 'dist', chunkSizeWarningLimit: 4000 },
  // El cifrado de Matrix usa WebAssembly: no se debe pre-empaquetar.
  optimizeDeps: { exclude: ['@matrix-org/matrix-sdk-crypto-wasm'] }
});
