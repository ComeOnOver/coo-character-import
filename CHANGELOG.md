# Changelog

## 0.1.0 (unreleased)

- First version: an "Import from ComeOnOver" button on pf2e and sf2e character sheets. Paste a share code, a link or a
  character file's text, or pick the file. Ancestry, heritage, background, class, feats in their slots, lores, spells,
  equipment and coins come from the world's own compendiums; attribute boosts land where ComeOnOver placed them.
  Anything not found is listed, never added as an empty item.
- Written in strict TypeScript, built and tested with Bun; CI type-checks with `tsc --noEmit`.
- An API for other modules: `game.modules.get("coo-character-import").api.importInto(actor)` and `importBuild`.
