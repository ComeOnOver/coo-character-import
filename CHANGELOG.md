# Changelog

## Unreleased

- Releases come from `module.json`: merging a new version releases it, no tag push needed.

## 0.1.0 (8 December 2026)

- First version: an "Import from ComeOnOver" button on pf2e and sf2e character sheets. Paste a share code, a link or a
  character file's text, or pick the file. Ancestry, heritage, background, class, feats in their slots, lores, spells,
  equipment and coins come from the world's own compendiums; attribute boosts land where ComeOnOver placed them.
  Anything not found is listed, never added as an empty item.
- Written in strict TypeScript, built and tested with Bun; CI type-checks with `tsc --noEmit`.
- **Create from ComeOnOver** in the Actors sidebar makes a new character and imports into it.
- GM setting **Players may import from ComeOnOver** (on by default); the GM can always import.
- **Last import report** in the import dialog shows what the last import couldn't find; the report is kept on the actor.
- An API for other modules: `game.modules.get("coo-character-import").api.importInto(actor)` and `importBuild`.
