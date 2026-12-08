// The slice of Foundry VTT (v13/v14) and the pf2e/sf2e character this module touches, typed narrowly.
//
// WHY HAND-WRITTEN. The League's fvtt-types for v14 are still a beta (14.370.0-beta, Nov 2026) and the pf2e system
// publishes no type package, so a full typing would mean pinning a moving beta and still guessing the system's half.
// Declaring only what we call keeps `tsc --strict` honest about it: a call to anything not declared here fails the
// type check, so each new use of Foundry is a deliberate line in this file, checked against Foundry's API docs.

import type { IndexEntry, ItemSource } from "./types";

declare global {
  interface FoundryItem {
    id: string;
    name: string;
    type: string;
    getFlag(scope: string, key: string): unknown;
  }

  interface FoundryActor {
    id: string;
    name: string;
    type: string;
    isOwner: boolean;
    sheet?: { render(force?: boolean): unknown } | null;
    items: { filter(fn: (item: FoundryItem) => boolean): FoundryItem[] };
    system: { skills?: Record<string, unknown> };
    /** pf2e/sf2e: the character's inventory, with its coin helper. */
    inventory?: { addCoins?(coins: Partial<Record<"pp" | "gp" | "sp" | "cp", number>>): Promise<unknown> };
    getFlag(scope: string, key: string): unknown;
    update(data: Record<string, unknown>): Promise<unknown>;
    createEmbeddedDocuments(type: "Item", data: ItemSource[], options?: Record<string, unknown>): Promise<FoundryItem[]>;
    deleteEmbeddedDocuments(type: "Item", ids: string[], options?: Record<string, unknown>): Promise<unknown>;
  }

  interface CompendiumPack {
    collection: string;
    documentName: string;
    metadata: { packageName?: string; package?: string };
    getIndex(options?: { fields?: string[] }): Promise<Iterable<IndexEntry>>;
  }

  interface ModuleData {
    api?: unknown;
  }

  interface Notification {
    update?(data: { pct?: number; message?: string }): void;
  }

  const Actor: {
    create(data: { name: string; type: string }): Promise<FoundryActor | undefined>;
  };

  const game: {
    system: { id: string };
    user: { id: string; isGM: boolean; can(permission: "ACTOR_CREATE"): boolean };
    packs: { filter(fn: (pack: CompendiumPack) => boolean): CompendiumPack[] };
    items: { fromCompendium(doc: unknown, options?: { keepId?: boolean }): ItemSource };
    i18n: { localize(key: string): string; format(key: string, data: Record<string, unknown>): string };
    settings: {
      register(module: string, key: string, data: Record<string, unknown>): void;
      get(module: string, key: string): unknown;
    };
    modules: { get(id: string): ModuleData | undefined };
  };

  const ui: {
    notifications: {
      info(message: string, options?: { progress?: boolean }): Notification | undefined;
      warn(message: string): unknown;
      error(message: string): unknown;
    };
  };

  const Hooks: {
    on(hook: string, fn: (...args: never[]) => unknown): number;
    once(hook: string, fn: (...args: never[]) => unknown): number;
  };

  function fromUuid(uuid: string): Promise<unknown>;

  interface DialogButton {
    action: string;
    label: string;
    icon?: string;
    default?: boolean;
    callback?: (event: Event, button: HTMLButtonElement) => unknown;
  }

  const foundry: {
    utils: {
      setProperty(object: object, key: string, value: unknown): boolean;
      escapeHTML(text: string): string;
      readTextFromFile(file: File): Promise<string>;
      fetchJsonWithTimeout(url: string, data?: RequestInit, options?: { timeoutMs?: number }): Promise<unknown>;
    };
    applications: {
      api: {
        DialogV2: {
          wait(config: {
            window?: { title?: string; icon?: string };
            classes?: string[];
            content?: string;
            buttons: DialogButton[];
            rejectClose?: boolean;
          }): Promise<unknown>;
          confirm(config: { window?: { title?: string }; content?: string }): Promise<boolean | null>;
          prompt(config: { window?: { title?: string }; content?: string; ok?: { label?: string } }): Promise<unknown>;
        };
      };
    };
  };
}

export {};
