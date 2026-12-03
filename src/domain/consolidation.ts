import type { Occurrence } from "./types";

export const consolidationBlocks = {
  "A:D": "Recebimento, loja, BDV e PLU",
  "G:L": "Divergência, volume, quantidade, valor, chamado e situação",
  "L": "Situação do chamado",
  "P": "CD de origem",
} as const;

function textCell(value: string | null | undefined) {
  const text = (value ?? "").replace(/[\t\r\n]+/g, " ");
  return /^[\s\uFEFF]*[=+@-]/u.test(text) ? "'" + text : text;
}

function amount(value: string | null) {
  if (value === null) return "";
  if (!/^-?\d+(\.\d+)?$/.test(value)) throw new Error("Valor fora do formato decimal.");
  return value.replace(".", ",");
}

export function consolidationTsv(records: Occurrence[], block: keyof typeof consolidationBlocks) {
  return records.flatMap(record => record.items.map(item => {
    switch (block) {
      case "A:D": return [record.received_at, record.destination, record.bdv, item.code].map(textCell).join("\t");
      case "G:L": return [textCell(record.reason), textCell(item.package), amount(item.quantity),
        amount(item.total), textCell(record.external_code || (record.revision ? "" : record.code)), textCell(record.status)].join("\t");
      case "L": return textCell(record.status);
      case "P": return textCell(record.origin);
    }
  })).join("\r\n");
}
