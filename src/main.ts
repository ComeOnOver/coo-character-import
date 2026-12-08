// ComeOnOver Character Import: brings a ComeOnOver character into a sheet by share code or file, from the sheet's header
// or, as a new actor, from the Actors sidebar.
import { readBuild, shareCodeOf } from "./format";
import { importBuild, IMPORT_STEPS, MODULE_ID, type ImportReport, type ImportStep } from "./importer";
import { mayCreate, mayImport, readStoredReport, type StoredReport } from "./policy";
import type { CooFoundryBuild } from "./types";

const t = (key: string, data?: Record<string, unknown>): string =>
  data ? game.i18n.format(`COOIMPORT.${key}`, data) : game.i18n.localize(`COOIMPORT.${key}`);
const escape = (s: unknown): string => foundry.utils.escapeHTML(String(s));
const playersMayImport = (): boolean => game.settings.get(MODULE_ID, "playersMayImport") !== false;

/** An owner of a player character may import into it (the GM can turn players' imports off in the settings). */
export const canImport = (actor: FoundryActor | null | undefined): actor is FoundryActor =>
  mayImport(actor, game.user, playersMayImport());
const canCreate = (): boolean =>
  mayCreate({ isGM: game.user.isGM, canCreateActors: game.user.can("ACTOR_CREATE") }, playersMayImport());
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
    name: "COOIMPORT.Settings.Server.Name", hint: "COOIMPORT.Settings.Server.Hint",
    scope: "world", config: true, type: String, default: "https://cooserver.duckdns.org",
  });
  game.settings.register(MODULE_ID, "playersMayImport", {
    name: "COOIMPORT.Settings.Players.Name", hint: "COOIMPORT.Settings.Players.Hint",
    scope: "world", config: true, type: Boolean, default: true,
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

// "Create from ComeOnOver" in the Actors sidebar: a new character actor, owned by whoever made it, built from the import.
Hooks.on("renderActorDirectory", (_app: unknown, html: HTMLElement | { 0?: HTMLElement }) => {
  const root = html instanceof HTMLElement ? html : html[0];
  const actions = root?.querySelector(".header-actions");
  if (!actions || actions.querySelector(".coo-create") || !canCreate()) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "coo-create";
  button.innerHTML = `<i class="fas fa-file-import"></i> ${escape(t("Button.Create"))}`;
  button.addEventListener("click", () => void openCreate());
  actions.append(button);
});

interface DialogInput {
  text: string;
  file?: File;
}

/** Asks for a code, a link, pasted text or a file and reads the build; "report" when the player asked for the last report. */
async function askForBuild(lastReport: StoredReport | null): Promise<CooFoundryBuild | "report" | null> {
  const { DialogV2 } = foundry.applications.api;
  const content = `
    <p>${t("Dialog.Intro")}</p>
    <div class="form-group"><label>${t("Dialog.Code")}</label>
      <textarea name="text" rows="4" placeholder="${escape(t("Dialog.CodePlaceholder"))}"></textarea></div>
    <div class="form-group"><label>${t("Dialog.File")}</label><input type="file" name="file" accept=".json,application/json"></div>
    <p class="hint">${t("Dialog.Replace")}</p>`;
  const buttons: DialogButton[] = [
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
  ];
  if (lastReport) buttons.push({ action: "report", label: t("Dialog.LastReport"), icon: "fas fa-list", callback: () => "report" });
  buttons.push({ action: "cancel", label: t("Dialog.Cancel") });
  const result = await DialogV2.wait({
    window: { title: t("Dialog.Title"), icon: "fas fa-file-import" }, classes: ["coo-import-dialog"], content, buttons, rejectClose: false,
  });
  if (result === "report") return "report";
  return isDialogInput(result) ? loadBuild(result) : null;
}

/** Imports into an existing sheet, after the player confirms replacing what an earlier import made. */
export async function openImport(actor: FoundryActor): Promise<void> {
  const last = readStoredReport(actor.getFlag(MODULE_ID, "lastReport"));
  const build = await askForBuild(last);
  if (build === "report") return last ? showReport(last) : undefined;
  if (!build) return;
  const ok = await foundry.applications.api.DialogV2.confirm({
    window: { title: t("Dialog.Title") },
    content: `<p>${t("Dialog.Confirm", { name: escape(build.character.name), actor: escape(actor.name) })}</p>`,
  });
  if (ok) await runImport(actor, build);
}

/** Makes a new character actor named for the build, then imports into it and opens its sheet. */
async function openCreate(): Promise<void> {
  const build = await askForBuild(null);
  if (!build || build === "report") return;
  const actor = await Actor.create({ name: build.character.name, type: "character" });
  if (!actor) return;
  await runImport(actor, build);
  actor.sheet?.render(true);
}

async function runImport(actor: FoundryActor, build: CooFoundryBuild): Promise<void> {
  const note = ui.notifications.info(t("Progress.Start", { name: build.character.name }), { progress: true });
  const progress = (step: ImportStep): void =>
    note?.update?.({ pct: (IMPORT_STEPS.indexOf(step) + 1) / IMPORT_STEPS.length, message: t(`Progress.${step}`) });
  try {
    const report = await importBuild(actor, build, { progress });
    await showReport({ ...report, name: build.character.name, at: new Date().toISOString() });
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

async function showReport(report: StoredReport): Promise<void> {
  const list = (items: string[]): string => `<ul>${items.map((i) => `<li>${i}</li>`).join("")}</ul>`;
  const parts = [`<p>${t("Report.Done", { name: escape(report.name) })}</p>`];
  if (report.unmatched.length) {
    parts.push(`<p>${t("Report.Unmatched")}</p>`, list(report.unmatched.map((u) => `${escape(u.name)} <em>(${escape(u.kind)})</em>`)));
  }
  if (report.notes.length) parts.push(list(report.notes.map(escape)));
  await foundry.applications.api.DialogV2.prompt({ window: { title: t("Report.Title") }, content: parts.join(""), ok: { label: t("Report.Ok") } });
}
