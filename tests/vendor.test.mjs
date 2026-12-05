import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { posix } from "node:path";

// The extension loads phonon-tts from src/vendor/, not from node_modules, and
// `scripts/vendor-runtime.mjs` copies a hand-written list rather than the whole package. Anything
// the runtime reaches that the list omits is missing at run time: 0.7.0 added the WebGPU engine
// in `gpu/`, which `worker.js` imports statically, and a vendored copy without it leaves the
// worker module unloadable — no speech, not even on the CPU. So walk the static imports from the
// entry points and check the list covers every file they reach. 0.8.0 did it again: the page
// side of the worker moved into `client.js` and the Graphon engine arrived as `stt.js`, which the
// extension never loads but `index.js` re-exports, so both are in the copy list anyway.

const root = new URL("..", import.meta.url);
const read = (path) => readFile(new URL(path, root), "utf8");
const script = new URL("scripts/vendor-runtime.mjs", root);
const packageRoot = new URL("node_modules/phonon-tts/", root);

function lists(source) {
  const list = (name) => {
    const match = source.match(new RegExp(`const ${name}\\s*=\\s*\\[([^\\]]*)\\]`));
    assert.ok(match, `scripts/vendor-runtime.mjs has no \`${name}\` list`);
    return [...match[1].matchAll(/"([^"]+)"/g)].map((entry) => entry[1]);
  };
  return { files: list("files"), directories: list("directories") };
}

/** Paths the file reaches, relative to the package root. */
async function references(path) {
  const text = await readFile(new URL(path, packageRoot), "utf8");
  const patterns = [
    /\bfrom\s*["'](\.[^"']+)["']/g,
    /\bimport\s*["'](\.[^"']+)["']/g,
    /\bimport\s*\(\s*["'](\.[^"']+)["']/g,
    /new URL\(\s*["'](\.[^"']+)["']/g
  ];
  const found = [];
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      found.push(posix.normalize(posix.join(posix.dirname(path), match[1])));
    }
  }
  return found;
}

async function ships(path) {
  try {
    await stat(new URL(path, packageRoot));
    return true;
  } catch {
    return false;
  }
}

describe("vendored runtime", () => {
  test("vendor-runtime lists only files the package ships", async () => {
    const { files, directories } = lists(await read(script));
    for (const path of [...files, ...directories]) {
      assert.ok(await ships(path), `${path} is copied but not shipped by phonon-tts`);
    }
  });

  test("the copy list covers every file the runtime imports", async () => {
    const { files, directories } = lists(await read(script));
    const covered = (path) =>
      files.includes(path) || directories.some((dir) => path === dir || path.startsWith(`${dir}/`));

    const pending = ["index.js", "worker.js"];
    const seen = new Set();
    while (pending.length > 0) {
      const path = pending.pop();
      if (seen.has(path)) continue;
      seen.add(path);

      assert.ok(covered(path), `${path} is imported but not copied by scripts/vendor-runtime.mjs`);
      for (const reference of await references(path)) {
        // JSDoc uses `import()` too; only walk what the package actually ships.
        if (await ships(reference)) pending.push(reference);
      }
    }
  });
});
