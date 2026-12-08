// ComeOnOver Character Import: a button on character sheets that brings in a ComeOnOver character by share code or file.
import { readBuild, shareCodeOf } from "./format";
import { importBuild, IMPORT_STEPS, MODULE_ID, type ImportReport, type ImportStep } from "./importer";
import type { CooFoundryBuild } from "./types";

const t = (key: string, data?: Record<string, unknown>): string =>
  data ? game.i18n.format(`COOIMPORT.${key}`, data) : game.i18n.localize(`COOIMPORT.${key}`);
const escape = (s: unknown): string => foundry.utils.escapeHTML(String(s));

/** Only an owner of a player character may import into it. */
export const canImport = (actor: FoundryActor | null | undefined): actor is FoundryActor =>
  actor?.type === "character" && actor.isOwner;
const imported = (actor: FoundryActor): boolean => Boolean(actor.getFlag(MODULE_ID, "characterId"));
const label = (actor: FoundryActor): string => t(imported(actor) ? "Button.Update" : "Button.Import");

/** What other modules (Tongs Browser's Coo tab) call: see README "For other modules". */
export interface CooImportApi {
  importInto(actor: FoundryActor): Promise<void> | void;
  importBuild(actor: FoundryActor, build: unknown): Promise<ImportReport>;
  readBuild: typeof readBuild;
  canImport: typeof canImport;
}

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

Hooks.once("ready", () => {
  const module = game.modules.get(MODULE_ID);
  if (!module) return;
  const api: CooImportApi = {
    importInto: (actor) => (canImport(actor) ? openImport(actor) : void ui.notifications.warn(t("Error.NotOwner"))),
    importBuild: async (actor, build) => {
      const read = readBuild(build);
      if (!read.build) throw new Error(`${MODULE_ID}: not a coo-foundry-build (${read.error})`);
      return importBuild(actor, read.build);
    },
    readBuild,
    canImport,
  };
  module.api = api;
});

Hooks.on("getActorSheetHeaderButtons", (sheet: { actor: FoundryActor }, buttons: Record<string, unknown>[]) => {
  if (!canImport(sheet.actor)) return;
  const actor = sheet.actor;
  buttons.unshift({ label: label(actor), class: "coo-import", icon: "fas fa-file-import", onclick: () => openImport(actor) });
});

Hooks.on("getHeaderControlsActorSheetV2", (sheet: { actor: FoundryActor }, controls: Record<string, unknown>[]) => {
  if (!canImport(sheet.actor)) return;
  const actor = sheet.actor;
  controls.unshift({ label: label(actor), icon: "fas fa-file-import", action: "cooImport", onClick: () => openImport(actor) });
});

interface DialogInput {
  text: string;
  file?: File;
}

/** Asks for a code, a link, pasted text or a file; then imports, after the player confirms replacing the sheet. */
export async function openImport(actor: FoundryActor): Promise<void> {
  const { DialogV2 } = foundry.applications.api;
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
      {
        action: "import", label: t("Dialog.Import"), icon: "fas fa-check", default: true,
        callback: (_event, button): DialogInput => {
          const form = button.form;
          const text = form?.elements.namedItem("text");
          const file = form?.elements.namedItem("file");
          return {
            text: text instanceof HTMLTextAreaElement ? text.value : "",
            file: file instanceof HTMLInputElement ? file.files?.[0] : undefined,
          };
        },
      },
      { action: "cancel", label: t("Dialog.Cancel") },
    ],
    rejectClose: false,
  });
  if (!isDialogInput(result)) return;

  const build = await loadBuild(result);
  if (!build) return;
  const ok = await DialogV2.confirm({
    window: { title: t("Dialog.Title") },
    content: `<p>${t("Dialog.Confirm", { name: escape(build.character.name), actor: escape(actor.name) })}</p>`,
  });
  if (!ok) return;

  const note = ui.notifications.info(t("Progress.Start", { name: build.character.name }), { progress: true });
  const progress = (step: ImportStep): void =>
    note?.update?.({ pct: (IMPORT_STEPS.indexOf(step) + 1) / IMPORT_STEPS.length, message: t(`Progress.${step}`) });
  try {
    await showReport(build, await importBuild(actor, build, { progress }));
  } catch (err) {
    console.error(`${MODULE_ID} |`, err);
    ui.notifications.error(t("Error.Failed"));
  }
}

const isDialogInput = (v: unknown): v is DialogInput =>
  typeof v === "object" && v !== null && typeof (v as DialogInput).text === "string";

/** The build from a file, pasted JSON, or a share code fetched from the ComeOnOver server. */
async function loadBuild({ text, file }: DialogInput): Promise<CooFoundryBuild | null> {
  let input: unknown = file ? await foundry.utils.readTextFromFile(file) : text.trim();
  if (!input) {
    ui.notifications.warn(t("Error.Empty"));
    return null;
  }
  if (typeof input === "string" && !file && !input.startsWith("{")) {
    const code = shareCodeOf(input);
    if (!code) {
      ui.notifications.error(t("Error.BadCode"));
      return null;
    }
    const server = String(game.settings.get(MODULE_ID, "server") ?? "").replace(/\/+$/, "");
    try {
      input = await foundry.utils.fetchJsonWithTimeout(`${server}/api/pf2e/foundry-share/${code}`);
    } catch (err) {
      console.warn(`${MODULE_ID} | share code fetch failed`, err);
      ui.notifications.error(t("Error.Fetch"));
      return null;
    }
  }
  const read = readBuild(input);
  if (read.error) ui.notifications.error(t(`Error.${read.error}`));
  return read.build ?? null;
}

async function showReport(build: CooFoundryBuild, report: ImportReport): Promise<void> {
  const list = (items: string[]): string => `<ul>${items.map((i) => `<li>${i}</li>`).join("")}</ul>`;
  const parts = [`<p>${t("Report.Done", { name: escape(build.character.name) })}</p>`];
  if (report.unmatched.length) {
    parts.push(`<p>${t("Report.Unmatched")}</p>`, list(report.unmatched.map((u) => `${escape(u.name)} <em>(${escape(u.kind)})</em>`)));
  }
  if (report.notes.length) parts.push(list(report.notes.map(escape)));
  await foundry.applications.api.DialogV2.prompt({ window: { title: t("Report.Title") }, content: parts.join(""), ok: { label: t("Report.Ok") } });
}
