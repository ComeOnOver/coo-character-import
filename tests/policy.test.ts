// Who may import, and the report kept on the actor (bun test).
import { test } from "bun:test";
import assert from "node:assert/strict";
import { mayCreate, mayImport, readStoredReport, storedReport } from "../src/policy";

const pc = { type: "character", isOwner: true };
const player = { isGM: false };
const gm = { isGM: true };

test("an owner of a character may import, unless the GM has turned players' imports off", () => {
  assert.equal(mayImport(pc, player, true), true);
  assert.equal(mayImport(pc, player, false), false);
  assert.equal(mayImport(pc, gm, false), true, "the GM always may");
});

test("never into an NPC, or a sheet the user doesn't own", () => {
  assert.equal(mayImport({ type: "npc", isOwner: true }, gm, true), false);
  assert.equal(mayImport({ type: "character", isOwner: false }, player, true), false);
  assert.equal(mayImport(null, gm, true), false);
});

test("creating a new actor also needs Foundry's own create-actors permission", () => {
  assert.equal(mayCreate({ isGM: false, canCreateActors: true }, true), true);
  assert.equal(mayCreate({ isGM: false, canCreateActors: false }, true), false);
  assert.equal(mayCreate({ isGM: false, canCreateActors: true }, false), false);
  assert.equal(mayCreate({ isGM: true, canCreateActors: false }, false), true);
});

test("the kept report reads back, and anything else reads as none", () => {
  const kept = storedReport("Brunhild", { unmatched: [{ kind: "feat", name: "Eel Sea Swimmer" }], notes: ["n"] }, new Date(0));
  assert.deepEqual(readStoredReport(JSON.parse(JSON.stringify(kept))), kept);
  assert.equal(readStoredReport(undefined), null);
  assert.equal(readStoredReport({ name: "x" }), null);
  assert.deepEqual(readStoredReport({ ...kept, unmatched: [{ name: 1 }, ...kept.unmatched] })?.unmatched, kept.unmatched);
});
