// The coo-foundry-build, as ComeOnOver writes it (ComeOnOverUno.PF2eShared/FoundryBuild/CooFoundryBuild.cs).
// Keep in step with that file: fields are only ever added; a rename or removal is a new format version.

export type AttributeCode = "str" | "dex" | "con" | "int" | "wis" | "cha";
export type FoundrySystemId = "pf2e" | "sf2e";

export interface BuildItemRef {
  name: string;
  slug?: string;
  /** A compendium UUID, when ComeOnOver knows it. Tried before the slug. */
  uuid?: string;
}

export interface BuildAncestry extends BuildItemRef {
  boosts: AttributeCode[];
  flaws: AttributeCode[];
  alternateBoosts: boolean;
  size?: string | null;
}

export interface BuildBackground extends BuildItemRef {
  boosts: AttributeCode[];
}

export interface BuildSubclass {
  category: string;
  name: string;
  slug: string;
}

export interface BuildClass extends BuildItemRef {
  keyAttribute: AttributeCode | "";
  subclasses: BuildSubclass[];
}

export interface BuildAttributes {
  modifiers: Partial<Record<AttributeCode, number>>;
  solved: boolean;
  level1Free: AttributeCode[];
  /** Level (as a string key, JSON's way) to the attributes boosted there. */
  levelBoosts: Record<string, AttributeCode[]>;
  voluntaryFlaws: AttributeCode[];
}

export interface BuildLore {
  name: string;
  rank: number;
}

export interface BuildFeat extends BuildItemRef {
  level: number;
  category: "ancestry" | "bonus" | "class" | "general" | "skill";
  location?: string | null;
  grantedBy?: string | null;
}

export interface BuildSpell extends BuildItemRef {
  rank: number;
  tradition: string;
  focus: boolean;
}

export interface BuildEquipment extends BuildItemRef {
  kind: "weapon" | "armor" | "equipment";
  quantity: number;
}

export interface BuildCoins {
  pp: number;
  gp: number;
  sp: number;
  cp: number;
}

export interface CooFoundryBuild {
  format: "coo-foundry-build";
  version: number;
  system: FoundrySystemId;
  character: { id: string; name: string; level: number; xp: number };
  ancestry: BuildAncestry | null;
  heritage: BuildItemRef | null;
  background: BuildBackground | null;
  class: BuildClass | null;
  attributes: BuildAttributes;
  skills: Record<string, number>;
  lores: BuildLore[];
  languages: string[];
  feats: BuildFeat[];
  spells: BuildSpell[];
  equipment: BuildEquipment[];
  coins: BuildCoins;
  variants: { freeArchetype?: boolean; gradualBoosts?: boolean; automaticBonusProgression?: boolean; dualClass?: boolean };
}

export type ReadError = "notJson" | "notBuild" | "tooNew";
export type ReadResult = { build: CooFoundryBuild; error?: undefined } | { build?: undefined; error: ReadError };

/** An attribute-slots field on an ancestry or background source: { 0: { value: [...], selected }, ... }. */
export type AttributeSlots = Record<string, { value?: AttributeCode[]; selected?: AttributeCode | null }>;

/** The parts of an item source this module reads or writes. Everything else passes through untouched. */
export interface ItemSource {
  _id?: string;
  name: string;
  type: string;
  system: {
    slug?: string | null;
    boosts?: AttributeSlots;
    flaws?: AttributeSlots;
    alternateAncestryBoosts?: AttributeCode[] | null;
    voluntary?: { flaws?: AttributeCode[]; [key: string]: unknown } | null;
    keyAbility?: { value?: AttributeCode[]; selected?: AttributeCode | null } | null;
    location?: unknown;
    level?: { value?: number; taken?: number | null };
    quantity?: number;
    [key: string]: unknown;
  };
  flags?: Record<string, Record<string, unknown>>;
  [key: string]: unknown;
}

/** A compendium index entry, as Foundry's pack.getIndex gives it with fields ["system.slug"]. */
export interface IndexEntry {
  _id: string;
  uuid?: string;
  name: string;
  type: string;
  system?: { slug?: string | null };
}
