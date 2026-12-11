import { oldProduct } from "./model";
import type { Product } from "./model";

export function validate(product: Product) {
  const required = [product.item, product.code, product.invoice, product.checked, product.difference,
    product.stock, product.quantity, product.expiry, product.remaining, product.timestamp, product.inspector];
  const messages = [...product.issues];
  if (product.additionalValidity.some(lot => !lot.quantity || !lot.expiry || !lot.remaining)) messages.push("Registro adicional de validade incompleto.");
  if (product.status !== "Pendente" && required.some(value => !value)) messages.push("Campos obrigatórios ausentes.");
  if (product.status === "Revisar") messages.push("Selecione o status.");
  if (product.item && !oldProduct.test(product.item)) messages.push("Use o formato PLU - descrição.");
  if (product.stock && !/^-?\d+$/.test(product.stock)) messages.push("Dias de estoque inválidos.");
  const numeric = /^-?(?:\d+(?:\.\d+)?|\.\d+)$/;
  if ([product.invoice, product.checked, product.difference, product.quantity, ...product.additionalValidity.map(lot => lot.quantity)].some(value => value && !numeric.test(value))) {
    messages.push("Quantidade ou diferença em formato inválido.");
  }
  if (product.code && !/^\d+(?:[.,]\d+)?(?:e[+-]?\d+)?$/i.test(product.code)) messages.push("Código de conferência inválido.");
  for (const [label, value] of [["Validade", product.expiry], ["Conferência", product.timestamp],
    ...product.additionalValidity.map(lot => ["Validade adicional", lot.expiry])]) {
    if (!value) continue;
    const date = /^(\d{2})\/(\d{2})\/(\d{4})(?: (\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(value);
    if (!date || (label === "Conferência") !== Boolean(date[4])) {
      messages.push(`${label} em formato inválido.`);
      continue;
    }
    const [, day, month, year, hour, minute, second] = date;
    const utc = new Date(Date.UTC(+year, +month - 1, +day));
    if (utc.getUTCMonth() + 1 !== +month || utc.getUTCDate() !== +day ||
      Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59) messages.push(`${label} em formato inválido.`);
  }
  if ([product.remaining, ...product.additionalValidity.map(lot => lot.remaining)].some(value => value && !/^-?\d+ dias?$/.test(value))) messages.push("Vencimento inválido.");
  if ([...Object.values(product), ...product.additionalValidity.flatMap(lot => Object.values(lot))].some(value => typeof value === "string" && /[\t\r\n]/.test(value))) {
    messages.push("Remova tabulações e quebras de linha dos campos.");
  }
  return messages;
}

export function exportable(product: Product) {
  return product.status !== "Pendente" && validate(product).length === 0;
}
