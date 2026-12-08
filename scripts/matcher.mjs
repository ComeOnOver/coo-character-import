// Finds each thing a build names in the world's compendiums: by UUID, then slug, then name.
// Pure (no Foundry): the importer feeds it the packs' indexes, so it is tested in Node with real pack data.

/** The pf2e system's sluggify, as ComeOnOver writes slugs: lower case, apostrophes dropped, other runs one dash. */
export function slugify(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}

/** Names ComeOnOver and the Foundry compendiums spell differently: ComeOnOver slug to Foundry slug. */
export const RENAMES = new Map([
  // Filled from real imports: each unmatched name a player reports becomes one line here.
]);

/** What a build entry may be in Foundry: the item types the importer looks among, by what it is. */
export const TYPES = {
  ancestry: ["ancestry"],
  heritage: ["heritage"],
  background: ["background"],
  class: ["class"],
  feat: ["feat"],
  spell: ["spell"],
  equipment: ["weapon", "armor", "shield", "equipment", "consumable", "backpack", "treasure", "kit", "ammo"],
  deity: ["deity"],
};

export class CompendiumIndex {
  constructor() {
    /** @type {Map<string, object>} */ this.byUuid = new Map();
    /** @type {Map<string, object[]>} */ this.bySlug = new Map();
  }

  /**
   * Adds a pack's index entries ({ _id, uuid, name, type, system: { slug } }). Packs added first win a tie,
   * so the importer adds the system's own packs before any module's.
   */
  add(entries, packId) {
    for (const e of entries) {
      if (!e?.name || !e?.type) continue;
      const uuid = e.uuid ?? `Compendium.${packId}.Item.${e._id}`;
      const entry = { uuid, name: e.name, type: e.type, pack: packId, slug: e.system?.slug || slugify(e.name) };
      this.byUuid.set(uuid, entry);
      for (const key of new Set([entry.slug, slugify(e.name)])) {
        if (!this.bySlug.has(key)) this.bySlug.set(key, []);
        this.bySlug.get(key).push(entry);
      }
    }
    return this;
  }

  /**
   * The entry for a build reference ({ name, slug, uuid? }) among the given item types, or null.
   * Order: the UUID ComeOnOver sent, the slug, the slug of the name, then the rename table.
   */
  resolve(ref, types) {
    if (!ref) return null;
    const allowed = (e) => !types || types.includes(e.type);
    if (ref.uuid && this.byUuid.has(ref.uuid) && allowed(this.byUuid.get(ref.uuid))) return this.byUuid.get(ref.uuid);
    const keys = [ref.slug, slugify(ref.name)].filter(Boolean);
    for (const key of [...keys, ...keys.map((k) => RENAMES.get(k)).filter(Boolean)]) {
      const hit = this.bySlug.get(key)?.find(allowed);
      if (hit) return hit;
    }
    return null;
  }
}
