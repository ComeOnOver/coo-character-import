# ComeOnOver Character Import

A Foundry VTT module for **Pathfinder Second Edition** and **Starfinder Second Edition** (the `pf2e` and `sf2e`
systems). It brings a character you built in the free ComeOnOver Character Viewer into any Foundry world, hosted
anywhere.

## How to use it

1. Build your character in the ComeOnOver Character Viewer.
2. In the Viewer, choose **Send to Foundry** to get a share code, or download the character's file.
3. In Foundry, open your character's sheet and click **ComeOnOver** in its title bar.
4. Paste the code (or pick the file) and import.

After a level-up, the same code brings the new version across: the button then reads **Update from ComeOnOver**.
An update replaces only what the last import made; anything you added to the sheet yourself stays, and so does play
state such as current HP and conditions. **Last import report** in the dialog shows what the last import couldn't find.

No sheet yet? **Create from ComeOnOver** at the top of the Actors sidebar makes a new character and imports into it
(it needs Foundry's "create actors" permission).

**For GMs:** the setting **Players may import from ComeOnOver** (on by default) lets players import into characters
they own. Turn it off and only the GM can import or create.

## What it does

Everything comes from **your world's own compendiums**, created the way the sheet creates an item you drop on it, so
the system grants class features and runs its rules as usual. Ancestry, heritage, background and class get the
attribute boosts the character was built with; feats go in their slots (Free Archetype included); skills, lores,
languages, spells, equipment and coins are set. Anything the compendiums don't have (homebrew, a name spelled
differently) is listed at the end and never added as an empty item. Please open an issue for any name that should
have matched.

## For other modules

```js
const api = game.modules.get("coo-character-import")?.api;
api?.importInto(actor);          // opens the import dialog for this character, as the sheet button does
await api?.importBuild(actor, build); // imports a coo-foundry-build object without asking
```

## Privacy

A character file or share code holds the character only: its name and the choices made. No account, email or player
name. The module talks only to the ComeOnOver server named in its settings, and only when you import by share code.

## Development

Strict TypeScript in `src/`, built and tested with [Bun](https://bun.sh).

```bash
bun install
bun run typecheck   # tsc --noEmit, strict: Bun runs TypeScript but does not check it
bun test            # the pure parts (format, matching, boosts, slots) against ComeOnOver's golden build
bun run build       # src/main.ts -> dist/main.js, the file module.json loads
bun run check       # module.json sanity (after a build)
bun run verify      # all four, as CI runs them
```

`src/foundry.d.ts` declares only the parts of Foundry and the pf2e/sf2e character this module uses, so any new call
into Foundry fails the type check until it is declared there on purpose. (The League's v14 types are still a beta,
and the pf2e system publishes no types.)

The format is `coo-foundry-build`, written by ComeOnOver (`src/types.ts` mirrors it). A release is a `v*` tag: the
workflow type-checks, tests, builds, zips `dist/` with the rest, and attaches the zip and `module.json` to the GitHub
release, which the manifest URL always points at.

To release: set `version` and the `download` URL's tag in `module.json`, and move the CHANGELOG's "unreleased" heading
to that version, then merge. The Release workflow releases any `module.json` version that has no release yet (tag and
all), on the push to main or when auto-merge dispatches it; `bun run check` with `RELEASE_TAG` set refuses a manifest
whose download URL names another tag.

## Licence

MIT. This module contains no game rules text; it links your character's choices to content already in your world.
This module uses trademarks and/or copyrights owned by Paizo Inc., used under Paizo's Community Use Policy
(paizo.com/licenses/communityuse). We are expressly prohibited from charging you to use or access this content. This
module is not published, endorsed, or specifically approved by Paizo. For more information about Paizo Inc. and Paizo
products, visit paizo.com.
