// Finds each thing a build names in the world's compendiums: by UUID, then slug, then name.
// Pure (no Foundry): the importer feeds it the packs' indexes, so it is tested with real pack data.
import type { BuildItemRef, IndexEntry } from "./types";

/** The pf2e system's sluggify, as ComeOnOver writes slugs: lower case, apostrophes dropped, other runs one dash. */
export function slugify(text: unknown): string {
  return String(text ?? "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}

/** Names ComeOnOver and the Foundry compendiums spell differently: ComeOnOver slug to Foundry slug. */
export const RENAMES: ReadonlyMap<string, string> = new Map<string, string>([
  // Filled from real imports: each unmatched name a player reports becomes one line here.
]);

export type MatchKind = "ancestry" | "heritage" | "background" | "class" | "feat" | "spell" | "equipment" | "deity";

/** The item types a build entry may be in Foundry, by what it is. */
export const TYPES: Readonly<Record<MatchKind, readonly string[]>> = {
  ancestry: ["ancestry"],
  heritage: ["heritage"],
  background: ["background"],
  class: ["class"],
  feat: ["feat"],
  spell: ["spell"],
  equipment: ["weapon", "armor", "shield", "equipment", "consumable", "backpack", "treasure", "kit", "ammo"],
  deity: ["deity"],
};

export interface Match {
  uuid: string;
  name: string;
  type: string;
  pack: string;
  slug: string;
}

export class CompendiumIndex {
  readonly byUuid = new Map<string, Match>();
  readonly bySlug = new Map<string, Match[]>();

  /** Adds a pack's index entries. Packs added first win a tie, so the importer adds the system's own packs first. */
  add(entries: Iterable<IndexEntry>, packId: string): this {
    for (const e of entries) {
      if (!e?.name || !e?.type) continue;
      const uuid = e.uuid ?? `Compendium.${packId}.Item.${e._id}`;
      const match: Match = { uuid, name: e.name, type: e.type, pack: packId, slug: e.system?.slug || slugify(e.name) };
      this.byUuid.set(uuid, match);
      for (const key of new Set([match.slug, slugify(e.name)])) {
        const list = this.bySlug.get(key) ?? [];
        list.push(match);
        this.bySlug.set(key, list);
      }
    }
    return this;
  }

  /** The entry for a build reference among the given item types (any type when null), or null. */
  resolve(ref: BuildItemRef | null | undefined, types: readonly string[] | null): Match | null {
    if (!ref) return null;
    const allowed = (m: Match): boolean => !types || types.includes(m.type);
    const byUuid = ref.uuid ? this.byUuid.get(ref.uuid) : undefined;
    if (byUuid && allowed(byUuid)) return byUuid;
    const keys = [ref.slug, slugify(ref.name)].filter((k): k is string => Boolean(k));
    const renamed = keys.map((k) => RENAMES.get(k)).filter((k): k is string => Boolean(k));
    for (const key of [...keys, ...renamed]) {
      const hit = this.bySlug.get(key)?.find(allowed);
      if (hit) return hit;
    }
    return null;
  }
}
