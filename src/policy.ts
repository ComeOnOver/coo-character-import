// Who may import, and the last import's report as it is kept on the actor. Pure, so bun test covers it without Foundry.
import type { MatchKind } from "./matcher";

export interface ImportReport {
  unmatched: { kind: MatchKind; name: string }[];
  notes: string[];
}

/** The report kept on the actor (flags.coo-character-import.lastReport), so the sheet can show it again later. */
export interface StoredReport extends ImportReport {
  name: string;
  at: string;
}

/**
 * An owner of a player character may import into it, unless the GM has turned "Players may import" off; the GM always
 * may. `actor.type` is "character" in both pf2e and sf2e.
 */
export const mayImport = (
  actor: { type: string; isOwner: boolean } | null | undefined,
  user: { isGM: boolean },
  playersMayImport: boolean,
): boolean => actor?.type === "character" && actor.isOwner && (user.isGM || playersMayImport);

/** A new actor from ComeOnOver: needs Foundry's own "create actors" permission as well as the module's setting. */
export const mayCreate = (user: { isGM: boolean; canCreateActors: boolean }, playersMayImport: boolean): boolean =>
  user.isGM || (user.canCreateActors && playersMayImport);

export const storedReport = (name: string, report: ImportReport, at: Date = new Date()): StoredReport => ({
  name, at: at.toISOString(), unmatched: report.unmatched, notes: report.notes,
});

/** The kept report, or null for anything else (no import yet, or a flag some other version wrote differently). */
export function readStoredReport(value: unknown): StoredReport | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Partial<StoredReport>;
  if (typeof v.name !== "string" || typeof v.at !== "string" || !Array.isArray(v.unmatched) || !Array.isArray(v.notes)) return null;
  const unmatched = v.unmatched.filter(
    (u): u is StoredReport["unmatched"][number] => typeof u?.name === "string" && typeof u?.kind === "string",
  );
  return { name: v.name, at: v.at, unmatched, notes: v.notes.filter((n): n is string => typeof n === "string") };
}
