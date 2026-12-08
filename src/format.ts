// The coo-foundry-build a ComeOnOver character comes as: checked before anything is written.
// Pure (no Foundry), so it is tested with Bun. The format is written by ComeOnOver's PF2eShared/FoundryBuild.
import type { AttributeCode, CooFoundryBuild, ReadResult } from "./types";

export const FORMAT = "coo-foundry-build";
/** The newest version this module reads. A build from a newer version is refused, never half-read. */
export const MAX_VERSION = 1;
export const ATTRIBUTES: readonly AttributeCode[] = ["str", "dex", "con", "int", "wis", "cha"];

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => v !== null && typeof v === "object" && !Array.isArray(v);
const isRef = (v: unknown): boolean => v == null || (isObject(v) && typeof v.name === "string" && v.name.length > 0);

/** The build from a pasted text, a file's text or a fetched object, or a reason it is not one. */
export function readBuild(input: unknown): ReadResult {
  let data: unknown = input;
  if (typeof input === "string") {
    try {
      data = JSON.parse(input.trim());
    } catch {
      return { error: "notJson" };
    }
  }
  if (!isObject(data) || data.format !== FORMAT) return { error: "notBuild" };
  if (typeof data.version !== "number" || !Number.isInteger(data.version) || data.version < 1) return { error: "notBuild" };
  if (data.version > MAX_VERSION) return { error: "tooNew" };
  if (!isObject(data.character) || typeof data.character.name !== "string") return { error: "notBuild" };
  if (![data.ancestry, data.heritage, data.background, data.class].every(isRef)) return { error: "notBuild" };
  return { build: normalise(data) };
}

/** Fills what an older writer may leave out, so the importer can rely on every list and map being there. */
export function normalise(data: Json): CooFoundryBuild {
  const b = structuredClone(data) as Json;
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  const map = (v: unknown): Json => (isObject(v) ? v : {});
  const character = map(b.character);
  const attributes = map(b.attributes);
  const cls = isObject(b.class) ? { ...b.class, subclasses: list(b.class.subclasses) } : null;
  return {
    ...(b as unknown as CooFoundryBuild),
    system: b.system === "sf2e" ? "sf2e" : "pf2e",
    character: {
      id: String(character.id ?? ""),
      name: String(character.name ?? ""),
      level: clampLevel(character.level),
      xp: typeof character.xp === "number" ? character.xp : 0,
    },
    ancestry: (b.ancestry ?? null) as CooFoundryBuild["ancestry"],
    heritage: (b.heritage ?? null) as CooFoundryBuild["heritage"],
    background: (b.background ?? null) as CooFoundryBuild["background"],
    class: cls as CooFoundryBuild["class"],
    attributes: {
      modifiers: map(attributes.modifiers) as CooFoundryBuild["attributes"]["modifiers"],
      solved: attributes.solved === true,
      level1Free: list(attributes.level1Free) as AttributeCode[],
      levelBoosts: map(attributes.levelBoosts) as Record<string, AttributeCode[]>,
      voluntaryFlaws: list(attributes.voluntaryFlaws) as AttributeCode[],
    },
    skills: map(b.skills) as Record<string, number>,
    lores: list(b.lores) as CooFoundryBuild["lores"],
    languages: list(b.languages) as string[],
    feats: list(b.feats) as CooFoundryBuild["feats"],
    spells: list(b.spells) as CooFoundryBuild["spells"],
    equipment: list(b.equipment) as CooFoundryBuild["equipment"],
    coins: { pp: 0, gp: 0, sp: 0, cp: 0, ...map(b.coins) } as CooFoundryBuild["coins"],
    variants: map(b.variants) as CooFoundryBuild["variants"],
  };
}

const clampLevel = (n: unknown): number =>
  typeof n === "number" && Number.isInteger(n) ? Math.min(20, Math.max(1, n)) : 1;

/**
 * A share code from what a player pasted: the bare code, or a ComeOnOver link that ends in it.
 * Codes are letters and digits only, so nothing else can reach the request.
 */
export function shareCodeOf(text: unknown): string | null {
  const s = String(text ?? "").trim();
  const match = s.match(/([A-Za-z0-9]{6,32})\/?(?:[?#].*)?$/);
  return match?.[1] ?? null;
}
