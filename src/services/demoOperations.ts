import { decimal, exact } from "../domain/money";
import { ApiError, type api } from "./api";
import { demoRecords, demoSummary, demoStores, readDemoTickets, writeDemoTickets } from "./demo";
import type {
  AccessRequest, FinanceReview, Filters, HistoryEvent, Identity, Member, Occurrence,
  SupplierCheck, SupplierFilters, SupplierHistory, TicketInput,
} from "../domain/types";

export const demoIdentity: Identity = {
  subject: "Equipe de demonstração", organization: "Demonstração", role: "admin",
  stores: demoStores.map(store => store.code), can_delegate_admin: false,
};
const supplierKey = "rm-demo-suppliers";
const accessKey = "rm-demo-access";
const ticketHistoryKey = "rm-demo-ticket-history";

function load<T>(key: string, fallback: T): T {
  const value = localStorage.getItem(key);
  return value ? JSON.parse(value) : fallback;
}

function save<T>(key: string, value: T): T {
  localStorage.setItem(key, JSON.stringify(value));
  return value;
}

function repeatable<T>(key: string, input: unknown, write: () => T): T {
  const values = load<Record<string, {payload: string; result: unknown}>>("rm-demo-idempotency", {});
  const payload = JSON.stringify(input);
  const previous = values[key];
  if (previous) {
    if (previous.payload !== payload) throw new ApiError(409, "A tentativa anterior usou dados diferentes.");
    return previous.result as T;
  }
  const result = write();
  save("rm-demo-idempotency", {...values, [key]: {payload, result}});
  return result;
}

function ticketEvent(row: Occurrence, action: string, previous: string | null) {
  const history = load<Record<string, HistoryEvent[]>>(ticketHistoryKey, {});
  const key = row.destination + "/" + row.code;
  const event: HistoryEvent = {
    action, subject: demoIdentity.subject, previous_status: previous,
    next_status: row.status, created_at: new Date().toISOString(), details: {revision: row.revision},
  };
  save(ticketHistoryKey, {...history, [key]: [event, ...(history[key] ?? [])]});
}

function storeTicket(row: Occurrence) {
  const rows = readDemoTickets().filter(old => old.code !== row.code || old.destination !== row.destination);
  writeDemoTickets([...rows, row]);
  return row;
}

const ticketData = (ticket: TicketInput) => ({
  ...ticket, received_at: ticket.received_at.split("-").reverse().join("/"),
});

const supplierNames = ["Abastece Ipê Fictício", "Estoque Lunar Fictício", "Rota Cenográfica"];
const supplierSeed: SupplierCheck[] = Array.from({length: 9}, (_, index) => ({
  id: index + 1, active: true, revision: 1, created_by: demoIdentity.subject,
  store: demoStores[index % demoStores.length].code, supplier_code: null,
  supplier_name: supplierNames[index % supplierNames.length], checker: demoIdentity.subject,
  checked_at: `2026-11-${String(10 + index).padStart(2,"0")}T14:00:00-03:00`,
  reference: null, notes: null,
}));

function suppliers(filters: SupplierFilters) {
  const rows = load(supplierKey, supplierSeed).filter(row =>
    (!filters.store || row.store === filters.store) &&
    (!filters.search || [row.supplier_name, row.reference, row.supplier_code].some(value => value?.toLowerCase().includes(filters.search.toLowerCase()))) &&
    (!filters.checker || row.checker.toLowerCase().includes(filters.checker.toLowerCase())) &&
    (!filters.from_date || row.checked_at.slice(0,10) >= filters.from_date) &&
    (!filters.to_date || row.checked_at.slice(0,10) <= filters.to_date)
  ).reverse();
  return {
    records: rows.filter(row => filters.include_cancelled || row.active),
    next_cursor: null, completed: rows.filter(row => row.active).length,
    cancelled: rows.filter(row => !row.active).length,
  };
}

function supplierEvent(current: SupplierCheck, previous: SupplierCheck | null, reason: string | null) {
  const key = "rm-demo-supplier-history-" + current.id;
  const event: SupplierHistory["events"][number] = {
    action: !previous ? "create" : current.active ? "update" : "cancel",
    actor: demoIdentity.subject, reason, previous, current, created_at: new Date().toISOString(),
  };
  save(key, [event, ...load<SupplierHistory["events"]>(key, [])]);
}

const request: AccessRequest = {
  uid: "demo-conferente", email: "conferente@example.invalid", status: "pending",
  created_at: "2026-11-24T13:00:00Z",
};

export const demoOperations = {
  records: async (filters: Filters, cursor: number) => demoRecords(filters, cursor),
  summary: async (_signal?: AbortSignal, store?: string) => {
    const summary = demoSummary(store);
    const reviews = readDemoTickets().filter(row => !store || row.destination === store).map(
      row => load<FinanceReview | null>("rm-demo-finance-" + row.destination + "/" + row.code, null),
    );
    for (const key of ["approved", "recovered", "pending"] as const) {
      const values = reviews.flatMap(review => review?.[key] != null ? [review[key]] : []);
      if (values.length) Object.assign(summary, {[key]: decimal(values.reduce((total, value) => total + exact(value), 0n))});
    }
    return summary;
  },
  stores: async () => demoStores,
  createTicket: async (ticket, key) => repeatable("ticket:" + key, ticket, () => {
    const row: Occurrence = {...ticketData(ticket), code: String(Date.now()) + String(Math.floor(Math.random() * 1000000)).padStart(6,"0"),
      included_at: new Date().toLocaleDateString("pt-BR"), status: "PENDENTE", revision: 1};
    storeTicket(row);
    ticketEvent(row, "ticket.create", null);
    return row;
  }),
  editTicket: async (code, ticket, revision) => {
    const previous = readDemoTickets().find(row => row.code === code && row.destination === ticket.destination);
    if (!previous || previous.revision !== revision) throw new ApiError(409, "Chamado alterado. Abra o registro novamente.");
    const row = storeTicket({...previous, ...ticketData(ticket), revision: revision + 1});
    ticketEvent(row, "ticket.edit", previous.status);
    return row;
  },
  status: async (record, status) => {
    const previous = readDemoTickets().find(row => row.code === record.code && row.destination === record.destination);
    if (previous && previous.status !== record.status) throw new ApiError(409, "O status mudou. Atualize a ocorrência.");
    const row = storeTicket({...previous ?? record, status});
    ticketEvent(row, "status", record.status);
    return row;
  },
  history: async record => ({
    events: load<Record<string, HistoryEvent[]>>(ticketHistoryKey, {})[record.destination + "/" + record.code] ?? [],
    next_cursor: null,
  }),
  catalog: async (search, _cursor, code) => ({
    products: readDemoTickets().flatMap(ticket => ticket.items)
      .filter((item, index, items) => items.findIndex(other => other.code === item.code) === index)
      .filter(item => code ? item.code === code : item.description.toLowerCase().includes(search.toLowerCase()))
      .map(item => ({code:item.code, description:item.description, package:item.package, category:item.category ?? null,
        active:true, reference:"Catálogo sintético"})),
    next_cursor: null,
  }),
  finance: async (record) => load<FinanceReview>("rm-demo-finance-" + record.destination + "/" + record.code,
    {approved:null, recovered:null, pending:null, reference:"", revision:0}),
  saveFinance: async (record, review) => {
    const key = "rm-demo-finance-" + record.destination + "/" + record.code;
    const current = load<FinanceReview | null>(key, null);
    if ((current?.revision ?? 0) !== review.revision) throw new ApiError(409, "A conferência financeira foi alterada.");
    return save(key, {...review, revision:review.revision + 1});
  },
  supplierChecks: async filters => suppliers(filters),
  createSupplierCheck: async (data, key) => repeatable("supplier:" + key, data, () => {
    const rows = load(supplierKey, supplierSeed);
    if (!data.supplier_name || !data.checker) throw new ApiError(422, "Preencha fornecedor e conferente.");
    const row = {...data, id: (rows.at(-1)?.id ?? 0) + 1, active:true, revision:1, created_by:demoIdentity.subject};
    save(supplierKey, [...rows, row]);
    supplierEvent(row, null, null);
    return row;
  }),
  editSupplierCheck: async (id, data, revision, active, reason) => {
    const rows = load(supplierKey, supplierSeed);
    const previous = rows.find(row => row.id === id);
    if (!previous || previous.revision !== revision) throw new ApiError(409, "A conferência mudou. Abra o registro novamente.");
    if (!data.supplier_name || !data.checker || !reason) throw new ApiError(422, "Preencha fornecedor, conferente e motivo.");
    const row = {...previous, ...data, active, revision: revision + 1};
    save(supplierKey, rows.map(value => value.id === id ? row : value));
    supplierEvent(row, previous, reason);
    return row;
  },
  supplierHistory: async id => ({
    events: load<SupplierHistory["events"]>("rm-demo-supplier-history-" + id, []),
    next_cursor: null,
  }),
  users: async () => load<Member[]>(accessKey, []),
  saveUser: async member => {
    const rows = load<Member[]>(accessKey, []).filter(row => row.uid !== member.uid);
    const value = {...member, email: request.email};
    save(accessKey, [...rows, value]);
    return value;
  },
  accessRequests: async () => load<Member[]>(accessKey, []).length ? [] : [request],
  rejectAccess: async () => {
    save(accessKey, [{uid: request.uid, email: request.email, role:"viewer", stores:[], active:false}]);
    return {status:"rejected"};
  },
  exportWorkbook: async filters => (await import("./demoWorkbook")).exportTickets(demoRecords(filters, 0).records),
  exportSuppliers: async filters => (await import("./demoWorkbook")).exportChecks(suppliers(filters).records),
  workbook: async (file, sheet, partial, _signal, mapping) =>
    (await import("./demoWorkbook")).previewTickets(file, sheet, partial, mapping),
  confirm: async (rows, key) => repeatable("import:" + key, rows, () => {
    const current = readDemoTickets();
    if (rows.some(row => {
      const found = current.find(old => old.code === row.code && old.destination === row.destination);
      return (found ? JSON.stringify(found) : "absent") !== row.expected_snapshot;
    })) throw new ApiError(409, "Os dados mudaram. Analise a planilha novamente.");
    const next = current.filter(old => !rows.some(row => row.code === old.code && row.destination === old.destination));
    const incoming = rows.map(({expected_snapshot: _expected, ...row}) => row);
    writeDemoTickets([...next, ...incoming]);
    for (const row of incoming) ticketEvent(row, "import", null);
    return {saved: rows.length};
  }),
} satisfies Partial<ReturnType<typeof api>>;
