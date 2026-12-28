import { expect, it } from "vitest";
import type { Occurrence } from "../domain/types";
import { hasValidImportSnapshots } from "./importSnapshot";

const record = (expected_snapshot?: unknown) =>
  ({ code: "000123", expected_snapshot } as unknown as Occurrence);

it("aceita criação e atualização com snapshots da prévia", () => {
  expect(hasValidImportSnapshots([record("absent")])).toBe(true);
  expect(hasValidImportSnapshots([record("a".repeat(64)), record("absent")])).toBe(true);
});

it("recusa lote vazio, versão ausente, nula ou malformada", () => {
  expect(hasValidImportSnapshots([])).toBe(false);
  for (const invalid of [undefined, null, "", "ABSENT", "a".repeat(63), "A".repeat(64), "x".repeat(64), 123]) {
    expect(hasValidImportSnapshots([record(invalid)])).toBe(false);
  }
});

it("bloqueia todo o lote se um registro não tiver versão", () => {
  expect(hasValidImportSnapshots([record("absent"), record(undefined)])).toBe(false);
});
