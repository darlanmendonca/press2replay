// Busca e paginacao das listas do admin (?q=...&page=...), em URL: a pagina e
// renderizada no servidor a partir dos searchParams.

export const PAGE_SIZE = 10;

type Raw = string | string[] | undefined;

function first(raw: Raw) {
  return Array.isArray(raw) ? raw[0] : raw;
}

// Pagina pedida (>= 1). Valor invalido (NaN, 0, negativo, texto) vira 1; o teto
// (ultima pagina) e aplicado depois de saber o total, em `clampPage`.
export function parsePage(raw: Raw) {
  const n = Number.parseInt(first(raw) ?? "", 10);
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

export function parseQuery(raw: Raw) {
  return (first(raw) ?? "").trim().slice(0, 100);
}

// Padrao para ILIKE '%texto%'. `\`, `%` e `_` do utilizador sao literais, nao curingas.
export function likePattern(query: string) {
  return `%${query.replace(/[\\%_]/g, "\\$&")}%`;
}

export function pageCount(total: number, pageSize = PAGE_SIZE) {
  return Math.max(1, Math.ceil(total / pageSize));
}

export function clampPage(page: number, total: number, pageSize = PAGE_SIZE) {
  return Math.min(page, pageCount(total, pageSize));
}

export function offsetFor(page: number, pageSize = PAGE_SIZE) {
  return (page - 1) * pageSize;
}
