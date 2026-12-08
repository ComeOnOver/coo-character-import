// Builds the character on an actor from a coo-foundry-build, inside the world: every item comes from the world's own
// compendiums, created the way the sheet creates a dropped item, so the system grants class features and runs its rules.
import { CompendiumIndex, TYPES, type MatchKind } from "./matcher";
import {
  applyAncestry, applyBackground, applyClass, applyFeat, buildAttributes, entrySource, manualModifiers, skillUpdates,
  spellEntries,
} from "./plan";
import { storedReport, type ImportReport } from "./policy";
import type { BuildItemRef, CooFoundryBuild, ItemSource } from "./types";

export type { ImportReport } from "./policy";

export const MODULE_ID = "coo-character-import";

export type ImportStep = "clear" | "details" | "abc" | "feats" | "lores" | "spells" | "equipment" | "done";
export const IMPORT_STEPS: readonly ImportStep[] = ["clear", "details", "abc", "feats", "lores", "spells", "equipment", "done"];

/** The world's Item compendiums as one index: the game system's packs first, so its documents win a tie. */
export async function loadIndex(systemId: string = game.system.id): Promise<CompendiumIndex> {
  const index = new CompendiumIndex();
  const packs = game.packs.filter((p) => p.documentName === "Item");
  const own = (p: CompendiumPack): boolean => (p.metadata.packageName ?? p.metadata.package) === systemId;
  for (const pack of [...packs.filter(own), ...packs.filter((p) => !own(p))]) {
    index.add(await pack.getIndex({ fields: ["system.slug"] }), pack.collection);
  }
  return index;
}

const importedFlag = (): ItemSource["flags"] => ({ [MODULE_ID]: { imported: true } });

/** A compendium entry as a new item's source, remembering that this import made it. */
async function sourceOf(uuid: string): Promise<ItemSource | null> {
  const doc = await fromUuid(uuid);
  if (!doc) return null;
  const source = game.items.fromCompendium(doc, { keepId: false });
  foundry.utils.setProperty(source, `flags.${MODULE_ID}.imported`, true);
  return source;
}

/** Imports the build into the actor, replacing what an earlier import made and keeping what the player added by hand. */
export async function importBuild(
  actor: FoundryActor,
  build: CooFoundryBuild,
  { index, progress = () => {} }: { index?: CompendiumIndex; progress?: (step: ImportStep) => void } = {},
): Promise<ImportReport> {
  const report: ImportReport = { unmatched: [], notes: [] };
  if (build.system !== game.system.id) report.notes.push(game.i18n.format("COOIMPORT.Report.OtherSystem", { system: build.system }));
  const compendium = index ?? (await loadIndex());
  const find = async (ref: BuildItemRef, kind: MatchKind): Promise<ItemSource | null> => {
    const match = compendium.resolve(ref, TYPES[kind]);
    if (!match) {
      report.unmatched.push({ kind, name: ref.name });
      return null;
    }
    return sourceOf(match.uuid);
  };
  const create = (sources: ItemSource[]): Promise<FoundryItem[]> =>
    sources.length ? actor.createEmbeddedDocuments("Item", sources) : Promise.resolve([]);

  progress("clear");
  const old = actor.items.filter((i) => Boolean(i.getFlag(MODULE_ID, "imported")));
  if (old.length) await actor.deleteEmbeddedDocuments("Item", old.map((i) => i.id), { render: false });

  progress("details");
  await actor.update({
    "system.details.level.value": build.character.level,
    "system.build.attributes": buildAttributes(build),
    ...manualModifiers(build),
    ...skillUpdates(build, Object.keys(actor.system.skills ?? {})),
    "system.details.languages.value": build.languages,
    [`flags.${MODULE_ID}`]: { characterId: build.character.id, importedAt: new Date().toISOString(), version: build.version },
  });

  // Ancestry, heritage, background and class one at a time, each through the system's own creation, so their granted
  // features and rule elements run in the order a player dropping them would see.
  progress("abc");
  const abc: [MatchKind, BuildItemRef | null, (s: ItemSource) => ItemSource][] = [
    ["ancestry", build.ancestry, (s) => (build.ancestry ? applyAncestry(s, build.ancestry, build.attributes.voluntaryFlaws) : s)],
    ["heritage", build.heritage, (s) => s],
    ["background", build.background, (s) => (build.background ? applyBackground(s, build.background) : s)],
    ["class", build.class, (s) => (build.class ? applyClass(s, build.class) : s)],
  ];
  for (const [kind, ref, fill] of abc) {
    if (!ref) continue;
    const source = await find(ref, kind);
    if (source) await create([fill(source)]);
  }

  progress("feats");
  for (const feat of build.feats) {
    const source = await find(feat, "feat");
    if (source) await create([applyFeat(source, feat)]);
  }

  progress("lores");
  await create(build.lores.map((l): ItemSource => ({
    name: l.name, type: "lore", system: { proficient: { value: l.rank } }, flags: importedFlag(),
  })));

  progress("spells");
  for (const entry of spellEntries(build)) {
    const [created] = await create([{ ...entrySource(entry, build.class?.name), flags: importedFlag() }]);
    if (!created) continue;
    const spells: ItemSource[] = [];
    for (const spell of entry.spells) {
      const source = await find(spell, "spell");
      if (!source) continue;
      const location = typeof source.system.location === "object" && source.system.location ? source.system.location : {};
      source.system.location = { ...location, value: created.id };
      spells.push(source);
    }
    await create(spells);
  }

  progress("equipment");
  const gear: ItemSource[] = [];
  for (const item of build.equipment) {
    const source = await find(item, "equipment");
    if (!source) continue;
    source.system.quantity = item.quantity;
    gear.push(source);
  }
  await create(gear);
  const coins = Object.fromEntries(Object.entries(build.coins).filter(([, n]) => n > 0));
  if (Object.keys(coins).length && actor.inventory?.addCoins) await actor.inventory.addCoins(coins);

  if (!build.attributes.solved) report.notes.push(game.i18n.localize("COOIMPORT.Report.ManualAttributes"));
  await actor.update({ [`flags.${MODULE_ID}.lastReport`]: storedReport(build.character.name, report) });
  progress("done");
  return report;
}
