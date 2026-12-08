// Builds the character on an actor from a coo-foundry-build, inside the world: every item comes from the world's own
// compendiums, created the way the sheet creates a dropped item, so the system grants class features and runs its rules.
import { CompendiumIndex, TYPES } from "./matcher.mjs";
import {
  applyAncestry, applyBackground, applyClass, applyFeat, buildAttributes, entrySource, manualModifiers, skillUpdates,
  spellEntries,
} from "./plan.mjs";

export const MODULE_ID = "coo-character-import";

/** The world's Item compendiums as one index: the game system's packs first, so its documents win a tie. */
export async function loadIndex(systemId = game.system.id) {
  const index = new CompendiumIndex();
  const packs = game.packs.filter((p) => p.documentName === "Item");
  const own = (p) => (p.metadata.packageName ?? p.metadata.package) === systemId;
  for (const pack of [...packs.filter(own), ...packs.filter((p) => !own(p))]) {
    index.add(await pack.getIndex({ fields: ["system.slug"] }), pack.collection);
  }
  return index;
}

/** A compendium entry as a new item's source, remembering where it came from and that this import made it. */
async function sourceOf(entry) {
  const doc = await fromUuid(entry.uuid);
  if (!doc) return null;
  const source = game.items.fromCompendium(doc, { keepId: false });
  foundry.utils.setProperty(source, `flags.${MODULE_ID}.imported`, true);
  return source;
}

/**
 * Imports the build into the actor, replacing what an earlier import made and keeping what the player added by hand.
 * @returns {Promise<{ unmatched: {kind: string, name: string}[], notes: string[] }>} what could not be done.
 */
export async function importBuild(actor, build, { index, progress = () => {} } = {}) {
  const report = { unmatched: [], notes: [] };
  if (build.system !== game.system.id) report.notes.push(game.i18n.format("COOIMPORT.Report.OtherSystem", { system: build.system }));
  index ??= await loadIndex();
  const find = async (ref, kind) => {
    const entry = index.resolve(ref, TYPES[kind]);
    if (!entry) { report.unmatched.push({ kind, name: ref.name }); return null; }
    return sourceOf(entry);
  };

  progress("clear");
  const old = actor.items.filter((i) => i.getFlag(MODULE_ID, "imported"));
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
  const abc = [
    ["ancestry", build.ancestry, (s) => applyAncestry(s, build.ancestry, build.attributes.voluntaryFlaws)],
    ["heritage", build.heritage, (s) => s],
    ["background", build.background, (s) => applyBackground(s, build.background)],
    ["class", build.class, (s) => applyClass(s, build.class)],
  ];
  for (const [kind, ref, fill] of abc) {
    if (!ref) continue;
    const source = await find(ref, kind);
    if (source) await actor.createEmbeddedDocuments("Item", [fill(source)]);
  }

  progress("feats");
  for (const feat of build.feats) {
    const source = await find(feat, "feat");
    if (source) await actor.createEmbeddedDocuments("Item", [applyFeat(source, feat)]);
  }

  progress("lores");
  const lores = build.lores.map((l) => ({
    name: l.name, type: "lore", system: { proficient: { value: l.rank } }, flags: { [MODULE_ID]: { imported: true } },
  }));
  if (lores.length) await actor.createEmbeddedDocuments("Item", lores);

  progress("spells");
  for (const entry of spellEntries(build)) {
    const [created] = await actor.createEmbeddedDocuments("Item", [{
      ...entrySource(entry, build.class?.name), flags: { [MODULE_ID]: { imported: true } },
    }]);
    const spells = [];
    for (const spell of entry.spells) {
      const source = await find(spell, "spell");
      if (!source) continue;
      source.system.location = { ...(source.system.location ?? {}), value: created.id };
      spells.push(source);
    }
    if (spells.length) await actor.createEmbeddedDocuments("Item", spells);
  }

  progress("equipment");
  const gear = [];
  for (const item of build.equipment) {
    const source = await find(item, "equipment");
    if (!source) continue;
    source.system.quantity = item.quantity;
    gear.push(source);
  }
  if (gear.length) await actor.createEmbeddedDocuments("Item", gear);
  const coins = Object.fromEntries(Object.entries(build.coins).filter(([, n]) => n > 0));
  if (Object.keys(coins).length && actor.inventory?.addCoins) await actor.inventory.addCoins(coins);

  if (!build.attributes.solved) report.notes.push(game.i18n.localize("COOIMPORT.Report.ManualAttributes"));
  progress("done");
  return report;
}
