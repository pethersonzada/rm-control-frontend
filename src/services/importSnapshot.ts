import type { Occurrence } from "../domain/types";

/** Require the version returned by preview before confirming a clipboard import. */
export function hasValidImportSnapshots(records: Occurrence[]): boolean {
  return records.length > 0 && records.every((record) => {
    const snapshot = (record as Occurrence & { expected_snapshot?: unknown }).expected_snapshot;
    return typeof snapshot === "string" && /^(absent|[a-f0-9]{64})$/.test(snapshot);
  });
}

/** Preserve the preview identity and version: edits must never retarget a ticket. */
export function preservePreviewSnapshot(original: Occurrence, edited: Occurrence): Occurrence {
  return {
    ...edited,
    code: original.code,
    destination: original.destination,
    expected_snapshot: original.expected_snapshot,
  };
}
