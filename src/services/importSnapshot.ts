import type { Occurrence } from "../domain/types";

/** Require the version returned by preview before confirming a clipboard import. */
export function hasValidImportSnapshots(records: Occurrence[]): boolean {
  return records.length > 0 && records.every((record) => {
    const snapshot = (record as Occurrence & { expected_snapshot?: unknown }).expected_snapshot;
    return typeof snapshot === "string" && /^(absent|[a-f0-9]{64})$/.test(snapshot);
  });
}

/** Keep the preview's concurrency token even if an editor returns a partial record. */
export function preservePreviewSnapshot(original: Occurrence, edited: Occurrence): Occurrence {
  return { ...edited, expected_snapshot: original.expected_snapshot };
}
