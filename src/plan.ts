// Turns a build's choices into the item sources and actor fields Foundry's pf2e/sf2e character keeps them in.
// Pure (no Foundry): it changes plain source objects, so it is tested against real compendium documents.
import { ATTRIBUTES } from "./format";
import type {
  AttributeCode, AttributeSlots, BuildAncestry, BuildBackground, BuildClass, BuildFeat, BuildSpell, CooFoundryBuild,
  ItemSource,
} from "./types";

/** The boost levels the system stores; a gradual boost at level 2-4 is kept with 5's, and so on. */
export const BOOST_LEVELS = [1, 5, 10, 15, 20] as const;
export const levelBucket = (level: number): number => BOOST_LEVELS.find((l) => l >= level) ?? 20;

/**
 * Fills an attribute-slots field with the picks: a fixed slot takes its one attribute, a choice slot the first pick it
 * allows that no other slot has. Returns the picks left over.
 */
export function fillSlots(slots: AttributeSlots | undefined, picks: readonly AttributeCode[]): AttributeCode[] {
  const left = [...picks];
  const take = (code: AttributeCode): void => {
    const i = left.indexOf(code);
    if (i >= 0) left.splice(i, 1);
  };
  const entries = Object.entries(slots ?? {}).sort(([a], [b]) => Number(a) - Number(b));
  for (const [, slot] of entries) {
    const only = slot.value?.length === 1 ? slot.value[0] : undefined;
    if (only) {
      slot.selected = only;
      take(only);
    }
  }
  for (const [, slot] of entries) {
    const options = slot.value ?? [];
    if (options.length > 1) {
      const used = entries.map(([, s]) => s.selected).filter((s): s is AttributeCode => Boolean(s));
      const pick = left.find((c) => options.includes(c) && !used.includes(c));
      slot.selected = pick ?? null;
      if (pick) take(pick);
    }
  }
  return left;
}

/** The ancestry's boosts, flaws, alternate boosts and voluntary flaws, on its compendium source. */
export function applyAncestry(source: ItemSource, ancestry: BuildAncestry, voluntaryFlaws: readonly AttributeCode[] = []): ItemSource {
  const sys = source.system;
  if (ancestry.alternateBoosts) sys.alternateAncestryBoosts = [...ancestry.boosts];
  else {
    fillSlots(sys.boosts, ancestry.boosts);
    fillSlots(sys.flaws, ancestry.flaws);
  }
  if (voluntaryFlaws.length) sys.voluntary = { ...(sys.voluntary ?? {}), flaws: [...voluntaryFlaws] };
  return source;
}

export function applyBackground(source: ItemSource, background: BuildBackground): ItemSource {
  fillSlots(source.system.boosts, background.boosts);
  return source;
}

export function applyClass(source: ItemSource, cls: BuildClass): ItemSource {
  const key = source.system.keyAbility;
  const chosen = cls.keyAttribute;
  if (key && chosen && (!key.value?.length || key.value.includes(chosen))) key.selected = chosen;
  return source;
}

export interface AttributeBuild {
  manual: boolean;
  boosts: Partial<Record<number, AttributeCode[]>>;
}

/**
 * The actor's `system.build.attributes`: the level 1 free boosts and each boost level's, or, when ComeOnOver could not
 * work the boosts out, manual entry with the modifiers, so the sheet still shows the right numbers.
 */
export function buildAttributes(build: CooFoundryBuild): AttributeBuild {
  const a = build.attributes;
  if (!a.solved) return { manual: true, boosts: {} };
  const boosts: Partial<Record<number, AttributeCode[]>> = { 1: [...a.level1Free] };
  for (const [level, picks] of Object.entries(a.levelBoosts)) {
    const bucket = levelBucket(Number(level));
    boosts[bucket] = [...(boosts[bucket] ?? []), ...picks];
  }
  return { manual: false, boosts };
}

/** Modifier fields for manual entry, only when the build was not solved. */
export function manualModifiers(build: CooFoundryBuild): Record<string, number> {
  if (build.attributes.solved) return {};
  return Object.fromEntries(ATTRIBUTES.map((code) => [`system.abilities.${code}.mod`, build.attributes.modifiers[code] ?? 0]));
}

/** The actor update for skills: rank 0 to 4 per skill slug the system knows (any slug when none are given). */
export function skillUpdates(build: CooFoundryBuild, knownSkills?: readonly string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [slug, rank] of Object.entries(build.skills)) {
    if (knownSkills && !knownSkills.includes(slug)) continue;
    out[`system.skills.${slug}.rank`] = Math.max(0, Math.min(4, Math.trunc(rank)));
  }
  return out;
}

/** A feat's compendium source put in the slot ComeOnOver chose, as the sheet does when a feat is dropped in a slot. */
export function applyFeat<T extends Pick<ItemSource, "system">>(source: T, feat: Pick<BuildFeat, "level" | "location">): T {
  if (feat.location) source.system.location = feat.location;
  source.system.level = { ...(source.system.level ?? {}), taken: feat.level };
  return source;
}

/** Spontaneous casters by class slug; every other caster's spells go in a prepared entry. */
export const SPONTANEOUS: ReadonlySet<string> = new Set(["bard", "sorcerer", "oracle", "psychic", "summoner", "animist"]);

export interface SpellEntryPlan {
  kind: "focus" | "spontaneous" | "prepared";
  tradition: string;
  attribute: AttributeCode;
  spells: BuildSpell[];
}

/** The spellcasting entries a build needs: one per tradition of its class spells, and one for focus spells. */
export function spellEntries(build: CooFoundryBuild): SpellEntryPlan[] {
  const classSlug = build.class?.slug ?? "";
  const attribute: AttributeCode = build.class?.keyAttribute || "cha";
  const entries = new Map<string, SpellEntryPlan>();
  for (const spell of build.spells) {
    const kind: SpellEntryPlan["kind"] = spell.focus ? "focus" : SPONTANEOUS.has(classSlug) ? "spontaneous" : "prepared";
    const id = `${kind}-${spell.tradition}`;
    const entry = entries.get(id) ?? { kind, tradition: spell.tradition, attribute, spells: [] };
    entry.spells.push(spell);
    entries.set(id, entry);
  }
  return [...entries.values()];
}

/** The source of a spellcasting entry item, named as the system names its own ("Arcane Prepared Spells"). */
export function entrySource(entry: SpellEntryPlan, className: string | undefined): ItemSource {
  const title = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
  const name = entry.kind === "focus" ? `${className ?? "Class"} Focus Spells` : `${title(entry.tradition)} ${title(entry.kind)} Spells`;
  return {
    name,
    type: "spellcastingEntry",
    system: { tradition: { value: entry.tradition }, prepared: { value: entry.kind }, ability: { value: entry.attribute } },
  };
}
