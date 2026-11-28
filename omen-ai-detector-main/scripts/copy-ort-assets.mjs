// Copies the ONNX Runtime Web WebGPU/WASM runtime into public/ort so it is
// served from the app's own origin (no CDN dependency). Runs before dev/build;
// the output is git-ignored because it is regenerated from node_modules.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

// onnxruntime-web's exports map hides package.json, so resolve the folder directly.
const dist = join(process.cwd(), 'node_modules', 'onnxruntime-web', 'dist')
const out = join(process.cwd(), 'public', 'ort')
const files = ['ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm']

mkdirSync(out, { recursive: true })
for (const file of files) {
  const src = join(dist, file)
  if (!existsSync(src)) throw new Error(`onnxruntime-web asset missing: ${src}`)
  copyFileSync(src, join(out, file))
}
console.log(`[ort] copied ${files.length} runtime files to public/ort`)
