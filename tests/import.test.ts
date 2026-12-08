// The pure parts of the import (bun test), run against ComeOnOver's golden build and trimmed pf2e compendium documents
// (names, ids and boost slots only, from the pf2e system's v14-dev packs).
import { test } from "bun:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { AttributeSlots, CooFoundryBuild, IndexEntry, ItemSource } from "../src/types";
import { readBuild, shareCodeOf } from "../src/format";
import { CompendiumIndex, slugify, TYPES } from "../src/matcher";
import {
  applyAncestry, applyBackground, applyClass, applyFeat, buildAttributes, fillSlots, levelBucket, manualModifiers,
  skillUpdates, spellEntries,
} from "../src/plan";

const golden = readFileSync(new URL("./fixtures/dwarf-fighter.json", import.meta.url), "utf8");
const docs: (ItemSource & IndexEntry & { pack: string })[] = JSON.parse(readFileSync(new URL("./fixtures/pf2e-docs.json", import.meta.url), "utf8"));
const doc = (type: string): ItemSource => {
  const found = docs.find((d) => d.type === type);
  if (!found) throw new Error(`no ${type} fixture`);
  return structuredClone(found);
};
const read = (input: unknown): CooFoundryBuild => {
  const { build, error } = readBuild(input);
  if (!build) throw new Error(`not a build: ${error}`);
  return build;
};

test("reads ComeOnOver's golden build", () => {
  const build = read(golden);
  assert.equal(build.character.name, "Brunhild");
  assert.equal(build.system, "pf2e");
});

test("refuses what is not a build, and a build from a newer format", () => {
  assert.equal(readBuild("not json").error, "notJson");
  assert.equal(readBuild({ name: "x", class: "Fighter", feats: [] }).error, "notBuild", "a Pathbuilder file is not ours");
  assert.equal(readBuild({ ...JSON.parse(golden), version: 2 }).error, "tooNew");
});

test("a share code comes from the code or a link", () => {
  assert.equal(shareCodeOf("  aB3dE5fG7h "), "aB3dE5fG7h");
  assert.equal(shareCodeOf("https://comeonover.netlify.app/tools/pf2e/foundry/aB3dE5fG7h"), "aB3dE5fG7h");
  assert.equal(shareCodeOf("https://example.com/x/aB3dE5fG7h?ref=1"), "aB3dE5fG7h");
  assert.equal(shareCodeOf("a b"), null);
});

test("slugs match the pf2e system's", () => {
  assert.equal(slugify("Champion's Reaction"), "champions-reaction");
  assert.equal(slugify("Assurance (Athletics)"), "assurance-athletics");
  assert.equal(slugify(" Rock  Dwarf "), "rock-dwarf");
});

test("finds each part by slug, name or UUID, within the right item types", () => {
  const index = new CompendiumIndex();
  for (const d of docs) index.add([d], d.pack);
  const build = read(golden);
  assert.equal(index.resolve(build.ancestry, TYPES.ancestry)?.name, "Dwarf");
  assert.equal(index.resolve(build.heritage, TYPES.heritage)?.name, "Rock Dwarf");
  assert.equal(index.resolve(build.background, TYPES.background)?.name, "Farmhand");
  assert.equal(index.resolve(build.class, TYPES.class)?.uuid, "Compendium.pf2e.classes.Item.8zn3cD6GSmoo1LW4");
  assert.equal(index.resolve({ name: "Fighter" }, TYPES.feat), null, "a class is not a feat");
  assert.equal(index.resolve({ name: "x", uuid: "Compendium.pf2e.ancestries.Item.BYj5ZvlXZdpaEgA6" }, TYPES.ancestry)?.name, "Dwarf");
  assert.equal(index.resolve({ name: "Not A Thing" }, null), null);
});

test("ancestry, background and class boosts land in the compendium documents' slots", () => {
  const build = read(golden);
  const dwarf = applyAncestry(doc("ancestry"), build.ancestry!);
  assert.deepEqual(Object.values(dwarf.system.boosts ?? {}).map((s) => s.selected), ["con", "wis", "str"]);
  assert.equal(dwarf.system.flaws?.[0]?.selected, "cha");
  const farmhand = applyBackground(doc("background"), build.background!);
  assert.deepEqual(Object.values(farmhand.system.boosts ?? {}).map((s) => s.selected), ["con", "str"]);
  assert.equal(applyClass(doc("class"), build.class!).system.keyAbility?.selected, "str");
});

test("a free slot never takes an attribute another slot of the same item has", () => {
  const slots: AttributeSlots = { 0: { value: ["con"] }, 1: { value: ["str", "con", "dex"] } };
  assert.deepEqual(fillSlots(slots, ["con", "con", "dex"]), ["con"]);
  assert.equal(slots[1]?.selected, "dex");
});

test("alternate ancestry boosts replace the slots", () => {
  const d = applyAncestry(doc("ancestry"), { name: "Dwarf", boosts: ["str", "dex"], alternateBoosts: true, flaws: [] });
  assert.deepEqual(d.system.alternateAncestryBoosts, ["str", "dex"]);
});

test("level boosts go in the system's boost levels; unsolved builds enter the modifiers by hand", () => {
  const build = read(golden);
  build.attributes.levelBoosts = { 5: ["str", "dex", "con", "wis"], 3: ["int"] };
  const attrs = buildAttributes(build);
  assert.equal(attrs.manual, false);
  assert.deepEqual(attrs.boosts[1], ["str", "dex", "con", "int"]);
  assert.deepEqual(attrs.boosts[5], ["int", "str", "dex", "con", "wis"], "a gradual boost at 3 is kept with 5's");
  assert.equal(levelBucket(11), 15);
  build.attributes.solved = false;
  assert.equal(buildAttributes(build).manual, true);
  assert.equal(manualModifiers(build)["system.abilities.str.mod"], 4);
});

test("skills, feat slots and spellcasting entries", () => {
  const build = read(golden);
  assert.deepEqual(skillUpdates(build, ["athletics"]), { "system.skills.athletics.rank": 1 });
  const feat = applyFeat({ system: { level: { value: 2 } } }, { level: 2, location: "archetype-2" });
  assert.deepEqual(feat.system, { level: { value: 2, taken: 2 }, location: "archetype-2" });
  build.class!.slug = "sorcerer";
  build.spells = [
    { name: "Shield", slug: "shield", rank: 0, tradition: "arcane", focus: false },
    { name: "Force Barrage", slug: "force-barrage", rank: 1, tradition: "arcane", focus: false },
  ];
  const entries = spellEntries(build);
  assert.equal(entries.length, 1);
  assert.equal(entries[0]?.kind, "spontaneous");
  assert.equal(entries[0]?.spells.length, 2);
});
