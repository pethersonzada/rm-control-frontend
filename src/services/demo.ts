import { decimal, exact } from "../domain/money";
import {
  pending,
  type Filters,
  type InventoryRequest,
  type InventoryResult,
  type Occurrence,
  type Preview,
} from "../domain/types";

const storageKey = "rm-control-demo-v2";
const legacyKey = "rm-control-demo-v1";
export const demoStores = [
  {code:"11", name:"Loja Ipê Azul", active:true},
  {code:"12", name:"Loja Lago de Vidro", active:true},
  {code:"13", name:"Loja Pedra Lunar", active:true},
];

const demoTicketKey = "rm-demo-tickets";
const seed: Occurrence[] = Array.from({length: 40}, (_, index) => {
  const date = `${String(1 + index % 27).padStart(2,"0")}/11/2026`;
  const quantity = 1 + index % 4;
  const unitValue = 350 + index * 25;
  return {
    code: String(91001 + index), destination: demoStores[index % 3].code, origin: "CD Fictício",
    load: String(20000 + index), reason: ["FALTA", "SOBRA", "AVARIA"][Math.floor(index / 3) % 3],
    status: ["PENDENTE", "AGU. ANALISE", "EM ANALISE", "APROVADO", "REPROVADO", "CANCELADO", "AGU. RECONFERENCIA"][index % 7],
    received_at: index % 13 === 0 ? null : date, included_at: date, revision: 1,
    items: [{code: String(701 + index), description: `Produto sintético ${index + 1}`, quantity: String(quantity),
      package: "CX", total: index % 6 === 0 ? null : (unitValue * quantity / 100).toFixed(2)}],
  };
});

export function readDemoTickets(): Occurrence[] {
  const value = localStorage.getItem(demoTicketKey);
  return value ? JSON.parse(value) : seed;
}

export function writeDemoTickets(records: Occurrence[]) {
  localStorage.setItem(demoTicketKey, JSON.stringify(records));
}

const primary: Occurrence = {
  code: "90001",
  origin: "001-CD EXEMPLO",
  destination: "11",
  load: "100001",
  reason: "FALTA",
  included_at: "01/01/2026 10:00:00",
  status: "AGU. ANALISE",
  items: [
    {
      code: "100",
      description: "PRODUTO FICTÍCIO",
      quantity: "2",
      package: "CX-12",
      total: null,
    },
  ],
};
const detailed: Occurrence = {
  ...primary,
  bdv: "321",
  status: "APROVADO",
  invoices: [{ number: "501", series: "1" }],
  items: [{ ...primary.items[0], unit_value: "10.05", total: "20.10" }],
};
const historical: Occurrence = {
  ...primary,
  code: "90002",
  load: "",
  included_at: null,
  received_at: "02/01/2026",
  reason: "SOBRA",
  status: "PENDENTE",
  items: [
    {
      code: "100",
      description: "PRODUTO FICTÍCIO",
      quantity: "1",
      package: "UN-1",
      total: "8.35",
    },
  ],
};

export const scenarios = {
  list: { label: "Listagem de chamados", record: primary },
  details: { label: "Detalhamento e atualização de status", record: detailed },
  history: { label: "Histórico de planilha", record: historical },
};
export type Scenario = keyof typeof scenarios;

export function demoPreview(scenario: Scenario): Preview {
  return {
    records: [scenarios[scenario].record],
    warnings:
      scenario === "list"
        ? ["O valor informado fica em branco até a importação do detalhamento."]
        : [],
  };
}

function selected(): Scenario[] {
  const raw = localStorage.getItem(storageKey);
  if (!raw) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error(
      "O armazenamento da demo precisa ser limpo para continuar.",
    );
  }
  if (
    !Array.isArray(value) ||
    !value.every(
      (item) => typeof item === "string" && Object.hasOwn(scenarios, item),
    )
  ) {
    throw new Error(
      "O armazenamento da demo precisa ser limpo para continuar.",
    );
  }
  return value;
}

export function demoSave(scenario: Scenario) {
  const saved = new Set(selected()).add(scenario);
  localStorage.setItem(storageKey, JSON.stringify([...saved]));
  return { saved: 1 };
}

export function demoReset() {
  localStorage.removeItem(legacyKey);
  localStorage.removeItem(storageKey);
  for (const key of Object.keys(localStorage)) if (key.startsWith("rm-demo-")) localStorage.removeItem(key);
}

function records() {
  const values = selected();
  const saved = readDemoTickets();
  return [
    ...saved,
    values.includes("details")
      ? detailed
      : values.includes("list")
        ? primary
        : null,
    values.includes("history") ? historical : null,
  ].filter((item): item is Occurrence => item !== null).filter((row, index, rows) =>
    rows.findIndex(other => other.code === row.code && other.destination === row.destination) === index);
}

function matchesDate(record: Occurrence, filters: Filters) {
  if (!filters.from_date && !filters.to_date) return true;
  const source =
    filters.date_field === "received" ? record.received_at : record.included_at;
  if (!source) return false;
  const [day, month, year] = source.split(" ")[0].split("/");
  const date = [year, month, day].join("-");
  return (
    (!filters.from_date || date >= filters.from_date) &&
    (!filters.to_date || date <= filters.to_date)
  );
}

export function demoRecords(filters: Filters, cursor: number) {
  const search = filters.search.trim().toLocaleLowerCase("pt-BR");
  const result = records().filter(
    (record) =>
      (filters.queue !== "overdue") &&
      (filters.queue !== "pending" && filters.queue !== "oldest" || pending.has(record.status)) &&
      (filters.queue !== "missing" || record.items.some(item => item.total === null)) &&
      (!filters.status || record.status === filters.status) &&
      (!filters.reason || record.reason === filters.reason) &&
      matchesDate(record, filters) &&
      (!filters.store || record.destination === filters.store) &&
      [
        record.code,
        record.load,
        record.destination,
        demoStores.find(store => store.code === record.destination)?.name ?? "",
        record.reason,
        ...record.items.flatMap((item) => [item.code, item.description]),
      ].some((value) => value.toLocaleLowerCase("pt-BR").includes(search)),
  );
  if (filters.queue === "oldest") {
    const dateKey = (record: Occurrence) => record.received_at?.split(" ")[0].split("/").reverse().join("-") ?? "9999-12-31";
    result.sort((a, b) => dateKey(a).localeCompare(dateKey(b)) || a.code.localeCompare(b.code));
  } else if (filters.order === "code_desc") result.reverse();
  return { records: result.slice(cursor), next_cursor: null };
}

export function demoSummary(store?: string) {
  const source = records().filter(record => !store || record.destination === store);
  const totals = { FALTA: 0n, SOBRA: 0n, AVARIA: 0n };
  let missing = 0;
  const counts: Record<string, number> = {};
  for (const record of source) {
    counts[record.status] = (counts[record.status] || 0) + 1;
    for (const item of record.items) {
      if (item.total === null) missing++;
      else if (Object.hasOwn(totals,record.reason)) totals[record.reason as keyof typeof totals] += exact(item.total);
    }
  }
  return {
    occurrences: source.length,
    items_without_value: missing,
    tickets_without_value: source.filter(record => record.items.some(item => item.total === null)).length,
    status_counts: counts,
    totals_by_reason: Object.fromEntries(
      Object.entries(totals).map(([reason, value]) => [reason, decimal(value)]),
    ),
    net_reported: decimal(totals.SOBRA - totals.FALTA - totals.AVARIA),
    approved: null,
    recovered: null,
    pending: null,
    note: "Os indicadores usam valores sintéticos informados.",
  };
}

export const demoInventoryInput: InventoryRequest = {
  destination: primary.destination,
  items: [{ code: "100", quantity: "2", value: "19.90" }],
};

export function demoInventory(): InventoryResult {
  const [item] = demoInventoryInput.items;
  const matches = records().filter((record) => pending.has(record.status));
  return {
    items: [
      {
        code: item.code,
        inventory_quantity: item.quantity,
        inventory_value: item.value,
        pending: matches.flatMap((record) =>
          record.items
            .filter((product) => product.code === item.code)
            .map((product) => ({
              occurrence: record.code,
              reason: record.reason,
              quantity: product.quantity,
              package: product.package,
              total: product.total,
            })),
        ),
      },
    ],
    note: "Conferência sintética por loja e PLU. Cada embalagem mantém sua unidade de origem.",
  };
}
