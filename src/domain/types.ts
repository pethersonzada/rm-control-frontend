export interface Item {
  category?: string | null;
  code: string;
  description: string;
  quantity: string;
  package: string;
  total: string | null;
  unit_value?: string | null;
  official_approval?: "APROVADO" | "REPROVADO" | null;
}

export interface Occurrence {
  expected_snapshot?: string;
  external_code?: string | null;
  revision?: number;
  source?: string;
  code: string;
  origin: string;
  destination: string;
  load: string;
  reason: string;
  status: string;
  official_status?: string | null;
  included_at?: string | null;
  received_at?: string | null;
  approved_at?: string | null;
  generation_invoice?: string | null;
  bdv?: string | null;
  is_test?: boolean | null;
  due_at?: string;
  deadline_passed?: boolean;
  invoices?: { number: string; series: string }[];
  items: Item[];
}

export type ImportState = "new" | "updated" | "unchanged" | "conflicts";

export interface Preview {
  auto_safe?: boolean;
  comparison?: Record<ImportState, number>;
  classifications?: {code: string; destination: string; state: ImportState}[];
  records: Occurrence[];
  warnings: string[];
  blocked?: boolean;
  counts?: {
    rows: number;
    invalid_rows: number;
    rows_without_value: number;
    omitted_rows: number;
  };
  sheet?: string;
}

export type Queue = "pending" | "oldest" | "overdue" | "missing";

export const queueLabels: Record<Queue, string> = {
  pending: "Pendentes",
  oldest: "Mais antigos",
  overdue: "Atrasados",
  missing: "Sem valor",
};

export const statusLabel = (status: string) => ({
  "FINALIZADO": "Finalizado",
  "AGU. CONFERENCIA LOJA": "Aguardando conferência da loja",
  "AGU. ANALISE": "Aguardando análise",
  "AGU. RECONFERENCIA": "Aguardando reconferência",
  "EM ANALISE": "Em análise",
  "FORA DO PRAZO": "Fora do prazo",
  PENDENTE: "Pendente",
  APROVADO: "Aprovado",
  REPROVADO: "Reprovado",
  CANCELADO: "Cancelado",
})[status] ?? status;

export interface Filters {
  queue?: Queue;
  search: string;
  status: string;
  store: string;
  reason: string;
  date_field: "included" | "received";
  from_date: string;
  to_date: string;
  include_tests: boolean;
  order: "code_asc" | "code_desc";
}

export interface RecordPage {
  records: Occurrence[];
  next_cursor: number | null;
}

export interface Identity {
  subject: string;
  organization: string;
  stores: string[];
  role: "viewer" | "importer" | "admin";
  can_delegate_admin?: boolean;
}

export interface Summary {
  occurrences: number;
  items_without_value: number;
  tickets_without_value?: number;
  items_unknown_reason?: number;
  financial_counts?: {approved:number; recovered:number; pending:number};
  deadline_counts?: {within: number; overdue: number; missing_date: number} | null;
  status_counts: Record<string, number>;
  totals_by_reason: Record<string, string>;
  net_reported: string | null;
  approved: string | null;
  recovered: string | null;
  pending: string | null;
  note: string;
}

export interface InventoryRequest {
  destination: string;
  items: { code: string; quantity: string; value: string | null; package?: string | null }[];
}

export interface InventoryResult {
  items: {
    code: string;
    inventory_quantity: string;
    inventory_value: string | null;
    inventory_normalized?: NormalizedQuantity | null;
    pending: {
      occurrence: string;
      reason: string;
      quantity: string;
      package: string;
      total: string | null;
      normalized?: NormalizedQuantity | null;
    }[];
  }[];
  note: string;
}

export const statuses = [
  "FINALIZADO",
  "AGU. CONFERENCIA LOJA",
  "AGU. RECONFERENCIA",
  "AGU. ANALISE",
  "APROVADO",
  "REPROVADO",
  "CANCELADO",
  "PENDENTE",
  "EM ANALISE",
  "FORA DO PRAZO",
];

export const pending = new Set([
  "AGU. CONFERENCIA LOJA",
  "AGU. ANALISE",
  "AGU. RECONFERENCIA",
  "EM ANALISE",
  "PENDENTE",
  "FORA DO PRAZO",
]);

export interface Member {
  email?: string | null;
  name?: string | null;
  uid: string;
  stores: string[];
  role: Identity["role"];
  active: boolean;
  owner?: boolean;
}

export interface Store {
  code: string;
  name: string;
  active: boolean;
}
export interface AccessRequest {
  email?: string | null;
  name?: string | null;
  uid: string;
  status: string;
  created_at: string;
}
export interface TicketInput {
  destination: string;
  origin: string;
  load: string;
  bdv: string | null;
  reason: string;
  received_at: string;
  external_code: string | null;
  items: Item[];
  invoices: { number: string; series: string }[];
}


export interface HistoryEvent {
  action: string;
  subject: string;
  previous_status: string | null;
  next_status: string | null;
  created_at: string;
  details: {revision?: number; fields?: string[]; items?: number; invoices?: number} | null;
}
export interface HistoryPage {
  events: HistoryEvent[];
  next_cursor: number | null;
}


export interface CatalogProduct {
  code: string;
  description: string;
  category: string | null;
  package: string | null;
  reference: string;
  active: boolean;
}
export interface CatalogPage {
  products: CatalogProduct[];
  next_cursor: number | null;
}


export interface SupplierCheckInput {
  store: string;
  supplier_code: string | null;
  supplier_name: string;
  checker: string;
  checked_at: string;
  reference: string | null;
  notes: string | null;
}
export interface SupplierCheck extends SupplierCheckInput {
  id: number;
  active: boolean;
  revision: number;
  created_by: string;
}
export interface SupplierFilters {
  store: string;
  search: string;
  checker: string;
  from_date: string;
  to_date: string;
  include_cancelled: boolean;
}
export interface SupplierPage {
  records: SupplierCheck[];
  next_cursor: number | null;
  completed: number;
  cancelled: number;
}
export interface SupplierHistory {
  events: {action: string; actor: string; reason: string | null; previous: SupplierCheck | null; current: SupplierCheck; created_at: string}[];
  next_cursor: number | null;
}


export interface OperationalPolicy {
  enabled: boolean;
  days: number;
  start_field: "received_at" | "included_at";
  timezone: string;
  holidays: string[];
  reference: string;
  revision: number;
}
export interface FinanceReview {
  approved: string | null;
  recovered: string | null;
  pending: string | null;
  reference: string;
  revision: number;
}


export interface NormalizedQuantity {
  quantity: string;
  unit: string;
  reference: string;
}
export interface UnitReference {
  code: string;
  package: string;
  base_unit: string;
  factor: string;
  reference: string;
  active: boolean;
  revision: number;
}
export interface Diagnostics {
  uptime_seconds: number;
  requests: number;
  server_errors: number;
  client_errors: number;
  rate_limited: number;
  slow_requests: number;
  mean_duration_ms: number;
  scope: string;
}

export interface ReceiptInput {
  store:string; day:string; supplier:string; sequence:number; status:"AGUARDANDO"|"RECEBIDO"|"NAO_RECEBIDO"|"CANCELADO";
  check_in:string|null; finished:string|null; checker:string|null; category:string|null; notes:string|null;
  reason:string|null; ticket:string|null;
  scheduled_time?:string|null; conference_started?:string|null; delay_reason?:string|null;
}
export type ReceiptFilters = {from_day?:string;supplier?:string;checker?:string};
export type ReceiptCounts = Record<ReceiptInput["status"],number>;
export type ReceiptHistory = {events:{actor:string;at:string;previous:Receipt|null;current:Receipt}[];next:number|null};
export interface Receipt extends ReceiptInput {id:number;revision:number}

export interface InstitutionalPlan {
  inserted:number; updated:number; blocks:{range:string;text:string}[]; warnings:string[]; fingerprint:string;
}
export interface DivergenceFields {
  store_name:string; manager:string; responsible:string; supplier:string; invoices:string;
  quantities:{expected:string;received:string;difference:string}[];
}
export interface ApprovalCandidate {plu:string; approval:"APROVADO"|"REPROVADO"}

export interface ApprovalPreview {
  code:string; store:string; load:string; status:string; official_status:string|null; snapshot:string;
  items:{plu:string;description:string;package:string;previous:"APROVADO"|"REPROVADO"|null;approval:"APROVADO"|"REPROVADO"}[];
}

export type TemplateKind = "consolidacao" | "divergencia";
export interface RegisteredTemplate {id:number;store:string;kind:TemplateKind;version:number;label:string;sha256:string;policy_hash:string;ranges:string[];actor:string;created_at:string}
export interface TemplateSelection {store:string;codes:string[];details?:DivergenceFields;page?:number;expected?:string}
export interface TemplatePreview {fingerprint:string;records:{code:string;snapshot:string}[];inserted?:number;updated?:number;blocks?:unknown;changes?:{cell:string;before:unknown;after:unknown}[];warnings:unknown[]}
export interface IssuedDocument {id:number;template_id:number;fingerprint:string;sha256:string;records:{code:string;snapshot:string}[];actor:string;created_at:string}
