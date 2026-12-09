// Apelido da quadra na URL publica (friendlyId): o nome em minusculas, sem acentos,
// com `-` no lugar de tudo que nao e letra ou numero. "Quadra Nº 1 — Padel" ->
// "quadra-n-1-padel". Compartilhado entre o formulario (sugestao ao digitar) e o
// servidor (validacao); sem "server-only" de proposito.
export const FRIENDLY_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const FRIENDLY_ID_MAX = 64;

export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // tira os acentos
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, FRIENDLY_ID_MAX)
    .replace(/-+$/g, "");
}
