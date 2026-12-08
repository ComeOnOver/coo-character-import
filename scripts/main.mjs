// ComeOnOver Character Import: a button on character sheets that brings in a ComeOnOver character by share code or file.
import { readBuild, shareCodeOf } from "./format.mjs";
import { importBuild, MODULE_ID } from "./importer.mjs";

const t = (key, data) => (data ? game.i18n.format(`COOIMPORT.${key}`, data) : game.i18n.localize(`COOIMPORT.${key}`));
const { DialogV2 } = foundry.applications.api;
const escape = (s) => foundry.utils.escapeHTML(String(s));

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "server", {
    name: "COOIMPORT.Settings.Server.Name",
    hint: "COOIMPORT.Settings.Server.Hint",
    scope: "world",
    config: true,
    type: String,
    default: "https://cooserver.duckdns.org",
  });
});

/**
 * The module's API, for other modules (Tongs Browser's Coo tab): importInto(actor) opens the import dialog for that
 * actor, as the sheet button does; importBuild(actor, build) imports a build object without asking; readBuild checks one.
 */
Hooks.once("ready", () => {
  game.modules.get(MODULE_ID).api = {
    importInto: (actor) => (canImport(actor) ? openImport(actor) : ui.notifications.warn(t("Error.NotOwner"))),
    importBuild: (actor, build) => importBuild(actor, readBuild(build).build ?? build),
    readBuild,
    canImport,
  };
});

/** Only an owner of a player character may import into it. */
const canImport = (actor) => actor?.type === "character" && actor.isOwner;
const imported = (actor) => Boolean(actor.getFlag(MODULE_ID, "characterId"));
const label = (actor) => t(imported(actor) ? "Button.Update" : "Button.Import");

Hooks.on("getActorSheetHeaderButtons", (sheet, buttons) => {
  if (!canImport(sheet.actor)) return;
  buttons.unshift({ label: label(sheet.actor), class: "coo-import", icon: "fas fa-file-import", onclick: () => openImport(sheet.actor) });
});

Hooks.on("getHeaderControlsActorSheetV2", (sheet, controls) => {
  if (!canImport(sheet.actor)) return;
  controls.unshift({ label: label(sheet.actor), icon: "fas fa-file-import", action: "cooImport", onClick: () => openImport(sheet.actor) });
});

/** Asks for a code, a link, pasted text or a file; then imports, after the player confirms replacing the sheet. */
export async function openImport(actor) {
  const content = `
    <p>${t("Dialog.Intro")}</p>
    <div class="form-group"><label>${t("Dialog.Code")}</label>
      <textarea name="text" rows="4" placeholder="${escape(t("Dialog.CodePlaceholder"))}"></textarea></div>
    <div class="form-group"><label>${t("Dialog.File")}</label><input type="file" name="file" accept=".json,application/json"></div>
    <p class="hint">${t("Dialog.Replace")}</p>`;
  const result = await DialogV2.wait({
    window: { title: t("Dialog.Title"), icon: "fas fa-file-import" },
    classes: ["coo-import-dialog"],
    content,
    buttons: [
      { action: "import", label: t("Dialog.Import"), icon: "fas fa-check", default: true,
        callback: (_event, button) => ({ text: button.form.elements.text.value, file: button.form.elements.file.files?.[0] }) },
      { action: "cancel", label: t("Dialog.Cancel") },
    ],
    rejectClose: false,
  });
  if (!result || result === "cancel") return;

  const build = await loadBuild(result);
  if (!build) return;
  const ok = await DialogV2.confirm({
    window: { title: t("Dialog.Title") },
    content: `<p>${t("Dialog.Confirm", { name: escape(build.character.name), actor: escape(actor.name) })}</p>`,
  });
  if (!ok) return;

  const note = ui.notifications.info(t("Progress.Start", { name: build.character.name }), { progress: true });
  const steps = ["clear", "details", "abc", "feats", "lores", "spells", "equipment", "done"];
  try {
    const report = await importBuild(actor, build, {
      progress: (step) => note?.update?.({ pct: (steps.indexOf(step) + 1) / steps.length, message: t(`Progress.${step}`) }),
    });
    await showReport(build, report);
  } catch (err) {
    console.error(`${MODULE_ID} |`, err);
    ui.notifications.error(t("Error.Failed"));
  }
}

/** The build from a file, pasted JSON, or a share code fetched from the ComeOnOver server. */
async function loadBuild({ text, file }) {
  let input = file ? await foundry.utils.readTextFromFile(file) : String(text ?? "").trim();
  if (!input) { ui.notifications.warn(t("Error.Empty")); return null; }
  if (!file && !input.startsWith("{")) {
    const code = shareCodeOf(input);
    if (!code) { ui.notifications.error(t("Error.BadCode")); return null; }
    const server = game.settings.get(MODULE_ID, "server").replace(/\/+$/, "");
    try { input = await foundry.utils.fetchJsonWithTimeout(`${server}/api/pf2e/foundry-share/${code}`); }
    catch (err) {
      console.warn(`${MODULE_ID} | share code fetch failed`, err);
      ui.notifications.error(t("Error.Fetch"));
      return null;
    }
  }
  const { build, error } = readBuild(input);
  if (error) ui.notifications.error(t(`Error.${error}`));
  return build ?? null;
}

async function showReport(build, report) {
  const list = (items) => `<ul>${items.map((i) => `<li>${i}</li>`).join("")}</ul>`;
  const parts = [`<p>${t("Report.Done", { name: escape(build.character.name) })}</p>`];
  if (report.unmatched.length) {
    parts.push(`<p>${t("Report.Unmatched")}</p>`, list(report.unmatched.map((u) => `${escape(u.name)} <em>(${escape(u.kind)})</em>`)));
  }
  if (report.notes.length) parts.push(list(report.notes.map(escape)));
  await DialogV2.prompt({ window: { title: t("Report.Title") }, content: parts.join(""), ok: { label: t("Report.Ok") } });
}
