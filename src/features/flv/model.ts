export type Status = "OK" | "Sobra" | "Falta" | "Pendente" | "Revisar";
export type Validity = { quantity: string; expiry: string; remaining: string; life: string };
export type Product = Validity & {
  status: Status;
  item: string;
  code: string;
  invoice: string;
  checked: string;
  difference: string;
  stock: string;
  additionalValidity: Validity[];
  timestamp: string;
  inspector: string;
  pallets: string;
  packaging: string;
  rupture: boolean;
  issues: string[];
};

export type Layout = "compact" | "merged";
export type Conversion = { products: Product[]; layout: Layout; issues: string[] };
export const headings = ["Qtd.", "Validade", "Venc.", "Vida Útil Recep."];

export const oldProduct = /^\d+\s+-\s+\S/;
