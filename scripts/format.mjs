// The coo-foundry-build a ComeOnOver character comes as: checked before anything is written.
// Pure (no Foundry), so it is tested in Node. The format is written by ComeOnOver's PF2eShared/FoundryBuild.

export const FORMAT = "coo-foundry-build";
/** The newest version this module reads. A build from a newer version is refused, never half-read. */
export const MAX_VERSION = 1;
export const ATTRIBUTES = ["str", "dex", "con", "int", "wis", "cha"];

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isRef = (v) => v == null || (isObject(v) && typeof v.name === "string" && v.name.length > 0);

/**
 * The build from a pasted text, a file's text or a fetched object, or a reason it is not one.
 * @returns {{ build?: object, error?: string }}
 */
export function readBuild(input) {
  let data = input;
  if (typeof input === "string") {
    try { data = JSON.parse(input.trim()); }
    catch { return { error: "notJson" }; }
  }
  if (!isObject(data) || data.format !== FORMAT) return { error: "notBuild" };
  if (!Number.isInteger(data.version) || data.version < 1) return { error: "notBuild" };
  if (data.version > MAX_VERSION) return { error: "tooNew" };
  if (!isObject(data.character) || typeof data.character.name !== "string") return { error: "notBuild" };
  if (![data.ancestry, data.heritage, data.background, data.class].every(isRef)) return { error: "notBuild" };
  return { build: normalise(data) };
}

/** Fills what an older writer may leave out, so the importer can rely on every list and map being there. */
export function normalise(b) {
  const out = structuredClone(b);
  out.system ??= "pf2e";
  out.character.level = clampLevel(out.character.level);
  out.attributes ??= {};
  out.attributes.modifiers ??= {};
  out.attributes.level1Free ??= [];
  out.attributes.levelBoosts ??= {};
  out.attributes.voluntaryFlaws ??= [];
  for (const key of ["lores", "languages", "feats", "spells", "equipment"]) if (!Array.isArray(out[key])) out[key] = [];
  out.skills = isObject(out.skills) ? out.skills : {};
  out.coins = { pp: 0, gp: 0, sp: 0, cp: 0, ...(isObject(out.coins) ? out.coins : {}) };
  out.variants ??= {};
  if (out.class) out.class.subclasses ??= [];
  return out;
}

const clampLevel = (n) => (Number.isInteger(n) ? Math.min(20, Math.max(1, n)) : 1);

/**
 * A share code from what a player pasted: the bare code, or a ComeOnOver link that ends in it.
 * Codes are letters and digits only, so nothing else can reach the request.
 */
export function shareCodeOf(text) {
  const s = String(text ?? "").trim();
  const match = s.match(/([A-Za-z0-9]{6,32})\/?(?:[?#].*)?$/);
  return match ? match[1] : null;
}
