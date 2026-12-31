import assert from "node:assert/strict";
import test from "node:test";
import { staleVoiceNames } from "../src/store.js";

test("re-importing with names replaces entries stored under the voice id", () => {
  const existing = [{ name: "NbpkqMVS3CJeq2j8" }, { name: "Zoey" }];
  const incoming = [{ name: "Zoey", voiceId: "NbpkqMVS3CJeq2j8" }];
  assert.deepEqual(staleVoiceNames(existing, incoming), ["NbpkqMVS3CJeq2j8"]);
});

test("an upstream rename replaces the old name by voice id", () => {
  const existing = [{ name: "Old Name", voiceId: "abc" }];
  const incoming = [{ name: "New Name", voiceId: "abc" }];
  assert.deepEqual(staleVoiceNames(existing, incoming), ["Old Name"]);
});

test("unrelated stored voices are left alone", () => {
  const existing = [{ name: "Other", voiceId: "zzz" }, { name: "abc" }];
  const incoming = [{ name: "New Name", voiceId: "abc" }];
  assert.deepEqual(staleVoiceNames(existing, incoming), ["abc"]);
});
