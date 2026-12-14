// Salin file WebAssembly ONNX Runtime ke public/ort/ agar dilayani dari domain sendiri (tanpa CDN).
import { copyFileSync, mkdirSync } from "node:fs";
const src = "node_modules/onnxruntime-web/dist/";
mkdirSync("public/ort", { recursive: true });
for (const f of ["ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) copyFileSync(src + f, "public/ort/" + f);
console.log("ONNX Runtime wasm disalin ke public/ort/");
