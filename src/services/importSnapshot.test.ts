import { expect, it } from "vitest";
import type { Occurrence } from "../domain/types";
import { hasValidImportSnapshots, preservePreviewSnapshot } from "./importSnapshot";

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

it("preserva snapshot original após edição e mantém outros campos editados", () => {
  const original = { ...record("a".repeat(64)), status: "AGU. ANALISE" };
  const edited = { ...record(undefined), status: "APROVADO" };
  const merged = preservePreviewSnapshot(original, edited);
  expect(merged.expected_snapshot).toBe("a".repeat(64));
  expect(merged.status).toBe("APROVADO");
  expect(hasValidImportSnapshots([merged])).toBe(true);
  expect(original.status).toBe("AGU. ANALISE");
});


it("impede que a edição altere a identidade associada ao snapshot", () => {
  const original = { ...record("absent"), destination: "LOJA-1", reason: "Inicial" };
  const edited = { ...original, code: "999999", destination: "LOJA-2", reason: "Corrigido", expected_snapshot: "b".repeat(64) };
  const merged = preservePreviewSnapshot(original, edited);
  expect(merged).toMatchObject({ code: "000123", destination: "LOJA-1", expected_snapshot: "absent", reason: "Corrigido" });
  expect(original).toMatchObject({ code: "000123", destination: "LOJA-1", reason: "Inicial" });
});
