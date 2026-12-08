// Turns a build's choices into the item sources and actor fields Foundry's pf2e/sf2e character keeps them in.
// Pure (no Foundry): it changes plain source objects, so it is tested in Node against real compendium documents.
import { ATTRIBUTES } from "./format.mjs";

/** The boost levels the system stores; a gradual boost at level 2-4 is kept with 5's, and so on. */
export const BOOST_LEVELS = [1, 5, 10, 15, 20];
export const levelBucket = (level) => BOOST_LEVELS.find((l) => l >= level) ?? 20;

/**
 * Fills an attribute-slots field ({ 0: { value: [...], selected }, ... }) with the picks: a fixed slot takes its one
 * attribute, a choice slot the first pick it allows that no other slot has. Returns the picks left over.
 */
export function fillSlots(slots, picks) {
  const left = [...picks];
  const take = (code) => { const i = left.indexOf(code); if (i >= 0) left.splice(i, 1); };
  const entries = Object.entries(slots ?? {}).sort(([a], [b]) => Number(a) - Number(b));
  for (const [, slot] of entries) {
    if (slot.value?.length === 1) { slot.selected = slot.value[0]; take(slot.value[0]); }
  }
  for (const [, slot] of entries) {
    if (slot.value?.length > 1) {
      const used = entries.map(([, s]) => s.selected).filter(Boolean);
      const pick = left.find((c) => slot.value.includes(c) && !used.includes(c));
      slot.selected = pick ?? null;
      if (pick) take(pick);
    }
  }
  return left;
}

/** The ancestry's boosts, flaws, alternate boosts and voluntary flaws, on its compendium source. */
export function applyAncestry(source, ancestry, voluntaryFlaws = []) {
  const sys = source.system;
  if (ancestry.alternateBoosts) sys.alternateAncestryBoosts = [...ancestry.boosts];
  else fillSlots(sys.boosts, ancestry.boosts ?? []);
  if (!ancestry.alternateBoosts) fillSlots(sys.flaws, ancestry.flaws ?? []);
  if (voluntaryFlaws.length) sys.voluntary = { ...(sys.voluntary ?? {}), flaws: [...voluntaryFlaws] };
  return source;
}

export function applyBackground(source, background) {
  fillSlots(source.system.boosts, background.boosts ?? []);
  return source;
}

export function applyClass(source, cls) {
  const key = source.system.keyAbility;
  if (key && cls.keyAttribute && (key.value?.length ? key.value.includes(cls.keyAttribute) : true)) key.selected = cls.keyAttribute;
  return source;
}

/**
 * The actor's `system.build.attributes`: the level 1 free boosts and each boost level's, or, when ComeOnOver could not
 * work the boosts out, manual entry with the modifiers, so the sheet still shows the right numbers.
 */
export function buildAttributes(build) {
  const a = build.attributes;
  if (!a.solved) return { manual: true, boosts: {} };
  const boosts = { 1: [...a.level1Free] };
  for (const [level, picks] of Object.entries(a.levelBoosts)) {
    const bucket = levelBucket(Number(level));
    boosts[bucket] = [...(boosts[bucket] ?? []), ...picks];
  }
  return { manual: false, boosts };
}

/** Modifier fields for manual entry, only when the build was not solved. */
export function manualModifiers(build) {
  if (build.attributes.solved) return {};
  return Object.fromEntries(ATTRIBUTES.map((code) => [`system.abilities.${code}.mod`, build.attributes.modifiers[code] ?? 0]));
}

/** The actor update for skills: rank 0 to 4 per skill slug the system knows. */
export function skillUpdates(build, knownSkills) {
  const out = {};
  for (const [slug, rank] of Object.entries(build.skills)) {
    if (knownSkills && !knownSkills.includes(slug)) continue;
    out[`system.skills.${slug}.rank`] = Math.max(0, Math.min(4, rank | 0));
  }
  return out;
}

/** A feat's compendium source put in the slot ComeOnOver chose, as the sheet does when a feat is dropped in a slot. */
export function applyFeat(source, feat) {
  if (feat.location) source.system.location = feat.location;
  source.system.level = { ...(source.system.level ?? {}), taken: feat.level };
  return source;
}

/** Spontaneous casters by class slug; every other caster's spells go in a prepared entry. */
export const SPONTANEOUS = new Set(["bard", "sorcerer", "oracle", "psychic", "summoner", "animist"]);

/**
 * The spellcasting entries a build needs: one per tradition of its class spells, and one for focus spells.
 * Each lists the build's spells that go in it.
 */
export function spellEntries(build) {
  const classSlug = build.class?.slug ?? "";
  const key = build.class?.keyAttribute || "cha";
  const entries = new Map();
  for (const spell of build.spells) {
    const kind = spell.focus ? "focus" : SPONTANEOUS.has(classSlug) ? "spontaneous" : "prepared";
    const id = `${kind}-${spell.tradition}`;
    if (!entries.has(id)) entries.set(id, { kind, tradition: spell.tradition, attribute: key, spells: [] });
    entries.get(id).spells.push(spell);
  }
  return [...entries.values()];
}

/** The source of a spellcasting entry item, named as the system names its own ("Arcane Prepared Spells"). */
export function entrySource(entry, className) {
  const title = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const name = entry.kind === "focus" ? `${className ?? "Class"} Focus Spells` : `${title(entry.tradition)} ${title(entry.kind)} Spells`;
  return {
    name,
    type: "spellcastingEntry",
    system: { tradition: { value: entry.tradition }, prepared: { value: entry.kind }, ability: { value: entry.attribute } },
  };
}
