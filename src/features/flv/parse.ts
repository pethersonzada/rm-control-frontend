import { headings, oldProduct } from "./model";
import type { Conversion, Layout, Product, Validity } from "./model";

const clean = (value = "") => value.replace(/[\u00a0\u202f]/g, " ").replace(/\u2212/g, "-").trim();
const present = (value = "") => /^[—–]$/.test(value) ? "" : value;
const digits = "[+-]?(?:\\d{1,3}(?:[. ]\\d{3})+|\\d+)(?:,\\d+)?";
const number = new RegExp(`^${digits}$`);

export function decimal(value: string, difference = false) {
  if (!number.test(value)) return "";
  const normalized = value.replace(/[. +]/g, "").replace(",", ".");
  return difference ? normalized.replace(/^0\./, ".") : normalized;
}

function blank(): Product {
  return {
    status: "Revisar", item: "", code: "", invoice: "", checked: "", difference: "",
    stock: "", quantity: "", expiry: "", remaining: "", life: "", timestamp: "",
    inspector: "", pallets: "", packaging: "", rupture: false, issues: [], additionalValidity: [],
  };
}

const newProduct = /^(\d+)\s+(\S.*)$/;
const stockLine = /^estoque\s*:\s*(-?\d+)\s*dias?\s*(RUPTURA)?$/i;
const legacyStock = /^DIAS DE ESTOQUE:\s*(-?\d+)$/;
const packed = new RegExp(`^Nota\\s*(${digits})(?:\\s*Conferido\\s*(${digits})\\s*(\\([^)]*\\))?\\s*Diferença\\s*(${digits}))?$`, "i");
const validity = /^(.*?)\s*(\d{2}\/\d{2}\/\d{4})\s*(-?\d+)\s*dias?\s*(?:vida\s*útil\s*(.+))?$/i;

function readValidity(value: string, product: Product) {
  const match = validity.exec(value);
  if (!match) {
    product.issues.push("Validade ausente ou ilegível.");
    return;
  }
  const [, prefix, expiry, remaining, life] = match;
  product.expiry = expiry;
  product.remaining = `${remaining} dias`;
  product.life = life ?? "";
  const pallets = /^(.*?)\s*paletes?$/i.exec(prefix);
  if (pallets) {
    const raw = pallets[1];
    const candidates = Array.from(raw, (_, index) => index + 1).flatMap(split => {
      const quantity = decimal(clean(raw.slice(0, split)));
      const count = clean(raw.slice(split));
      const equalQuantity = quantity.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "") ===
        product.checked.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
      return quantity && equalQuantity && /^\d+$/.test(count) ? [{ quantity, count }] : [];
    });
    if (candidates.length === 1) {
      product.quantity = candidates[0].quantity;
      product.pallets = candidates[0].count;
    }
  } else {
    product.quantity = decimal(clean(prefix));
  }
  if (!product.quantity) product.issues.push("Quantidade da validade ambígua. Confira na origem.");
}

function makeNew(row: string[], extra: string[] = []): Product {
  const product = blank();
  const [, plu, description] = newProduct.exec(row[1])!;
  product.item = `${plu} - ${description}`;
  product.status = (["OK", "Sobra", "Falta", "Pendente"] as const)
    .find(status => new RegExp(`^${status}(?:\\s|$)`, "i").test(row[0])) ?? "Revisar";
  if (product.status === "Revisar") product.issues.push("Status da conferência desconhecido.");
  product.code = present(row[2]);
  if (row.slice(6).some(Boolean) || extra.slice(6).some(Boolean)) product.issues.push("Há dados além das seis colunas do modelo novo.");
  product.timestamp = present(row[5]);
  product.inspector = present(extra[5]);
  const amounts = packed.exec(row[3] ?? "");
  if (amounts) {
    product.invoice = decimal(amounts[1]);
    product.checked = decimal(amounts[2] ?? "");
    product.packaging = amounts[3] ?? "";
    product.difference = decimal(amounts[4] ?? "", true);
  } else {
    product.issues.push("Quantidades da conferência ilegíveis.");
  }
  const stock = stockLine.exec(extra[1] ?? "");
  if (stock) {
    product.stock = stock[1];
    product.rupture = Boolean(stock[2]);
  } else {
    product.issues.push("Linha de estoque ausente ou ilegível.");
  }
  if (product.status !== "Pendente" || present(row[4])) readValidity(row[4] ?? "", product);
  const secondLife = extra[4] === "0" ? "0%" : present(extra[4]);
  if (secondLife) {
    if (product.life && product.life !== secondLife) product.issues.push("Vida útil divergente entre as linhas.");
    else product.life = secondLife;
  }
  return product;
}

function makeOld(row: string[], extra: string[] = [], offset: number, rupture: boolean): Product {
  const product = blank();
  const [item, code, invoice, checked, difference] = row;
  Object.assign(product, {
    item, code, invoice, checked, difference, rupture,
    timestamp: row[9], inspector: row[10],
    stock: legacyStock.exec(extra[0] ?? "")?.[1] ?? "",
    quantity: extra[offset] ?? "", expiry: extra[offset + 1] ?? "",
    remaining: extra[offset + 2] ?? "", life: extra[offset + 3] ?? "",
    status: difference ? (/^-/.test(difference) && Number(difference) !== 0 ? "Falta" :
      Number(difference) === 0 ? "OK" : "Sobra") : "Pendente",
  });
  if (!headings.every((heading,index) => row[index + 5] === heading)) {
    product.issues.push("Rótulos do modelo antigo divergentes.");
  }
  if (extra.length === 0) product.issues.push("Linha de estoque ausente.");
  return product;
}

const continuedValidity = (row?: string[]) => Boolean(row && !row.slice(0, 5).some(Boolean) &&
  row.slice(5, 9).some(Boolean) && !row.slice(9).some(Boolean));

export function parseRows(source: string[][]): Conversion {
  const rows = source.map((row, index) => ({ cells: row.map(clean), line: index + 1 }))
    .filter(({cells}) => cells.some(Boolean));
  const result: Conversion = { products: [], layout: "compact", issues: [] };
  let oldLayout: Layout | undefined;
  for (let i = 0; i < rows.length; i++) {
    const { cells, line } = rows[i];
    const next = rows[i + 1]?.cells;
    if (oldProduct.test(cells[0])) {
      const hasStock = next && legacyStock.test(next[0]);
      const merged = hasStock && next.slice(5, 9).some(Boolean);
      const layout = merged ? "merged" : "compact";
      if (hasStock && oldLayout && oldLayout !== layout) result.issues.push(`Linha ${line}: variantes do modelo antigo misturadas.`);
      if (hasStock && !oldLayout) oldLayout = layout;
      if (hasStock) i++;
      const additionalValidity: Validity[] = [];
      while (merged && continuedValidity(rows[i + 1]?.cells)) {
        const [, , , , , quantity, expiry, remaining, life] = rows[++i].cells;
        additionalValidity.push({quantity, expiry, remaining, life: life ?? ""});
      }
      const rupture = rows[i + 1]?.cells[0] === "RUPTURA";
      const product = makeOld(cells, hasStock ? next : undefined, merged ? 5 : 1, rupture);
      product.additionalValidity = additionalValidity;
      if (cells.slice(11).some(Boolean) || next?.slice(11).some(Boolean)) product.issues.push("Há dados além das 11 colunas do modelo antigo.");
      if (hasStock && next.slice(1, merged ? 5 : 1).some(Boolean)) {
        product.issues.push("A linha de estoque contém valores nas duas posições de validade.");
      }
      result.products.push(product);
      if (rupture) i++;
    } else if (newProduct.test(cells[1] ?? "")) {
      const hasStock = next && /^Estoque\s*:/i.test(next[1] ?? "");
      result.products.push(makeNew(cells, hasStock ? next : undefined));
      if (hasStock) i++;
    } else {
      result.issues.push(`Linha ${line}: estrutura de produto não reconhecida.`);
    }
  }
  result.layout = oldLayout ?? "compact";
  return result;
}
