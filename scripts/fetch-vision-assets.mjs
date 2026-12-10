// Copies the MediaPipe WASM runtime and downloads the face landmarker model into
// apps/web/public/mediapipe, so the eye tracker is served by this app (no third-party
// requests during an examination). Run once after `npm install`: npm run vision-assets
import { cp, mkdir, writeFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = `${root}apps/web/public/mediapipe`;
await mkdir(`${out}/wasm`, { recursive: true });
await cp(`${root}node_modules/@mediapipe/tasks-vision/wasm`, `${out}/wasm`, { recursive: true });
const model = `${out}/face_landmarker.task`;
try {
  await access(model);
  console.log('Model already present');
} catch {
  const url = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Model download failed: ${res.status}`);
  await writeFile(model, Buffer.from(await res.arrayBuffer()));
  console.log('Downloaded face landmarker model');
}
console.log(`Vision assets ready in ${out}`);
