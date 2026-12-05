// Copies the phonon-tts runtime from node_modules into src/vendor, where the extension can
// load it: extension pages cannot import from node_modules, and bundling is pointless here
// because the package is plain ES modules plus .wasm files that must sit beside them.
//
// The output is gitignored: package.json and package-lock.json pin the version, and this script
// is the single way it reaches src/. `npm run build` runs it after cleaning.
//
//   npm run vendor

import { cp, mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(root, "node_modules", "phonon-tts");
const target = join(root, "src", "vendor", "phonon-tts");

const files = [
  "index.js",
  "worker.js",
  // `client.js` is the page side of the worker, split out of `index.js` in 0.8. `stt.js` is the
  // Graphon speech-to-text engine, which the extension never loads, but `index.js` re-exports it
  // statically, so a vendored copy without it cannot be imported at all. `tests/vendor.test.mjs`
  // walks the imports and fails on either.
  "client.js",
  "stt.js",
  "fetch.js",
  "hub.js",
  "wav.js",
  "threads.js",
  "device.js",
  "simd.js",
  "index.d.ts",
  "LICENSE-MIT",
  "LICENSE-APACHE",
  "THIRD_PARTY_LICENSES.md"
];
// `gpu/` is the WebGPU engine. `worker.js` imports it statically, so it has to be here even
// though the extension defaults to the CPU: a missing file stops the worker from loading.
const directories = ["gpu", "wasm", "wasm-threads"];

const version = JSON.parse(await readFile(join(source, "package.json"), "utf8")).version;

await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
for (const file of files) await cp(join(source, file), join(target, file));
for (const directory of directories) await cp(join(source, directory), join(target, directory), { recursive: true });
await writeFile(
  join(target, "VERSION"),
  `phonon-tts ${version}\nCopied from node_modules by scripts/vendor-runtime.mjs. Do not edit.\n`
);

console.log(`vendored phonon-tts ${version} -> ${target}`);
