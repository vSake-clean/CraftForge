// Kopiuje silnik STEP (OpenCascade WASM) do public/, skąd ładuje go worker.
import { cpSync, existsSync, mkdirSync } from 'node:fs';
const src = 'node_modules/occt-import-js/dist';
if (existsSync(src)) {
  mkdirSync('public/occt', { recursive: true });
  for (const f of ['occt-import-js.js', 'occt-import-js.wasm']) cpSync(`${src}/${f}`, `public/occt/${f}`);
}
