// Precos de download (so quando `venue.requireDownloadPayment`). Valores em centimos de
// euro, com IVA incluido. O pacote tem preco fixo, independente de quantos replays haja,
// e compensa a partir de 4 videos (4 x 2,90 = 11,60 > 8,90; 3 x 2,90 = 8,70). Usado
// pelo modal (cliente) e, no proximo passo, pelo Checkout (servidor): o preco
// que vale e sempre o do servidor, nunca o que o browser mandar.
export const CURRENCY = "eur";
export const SINGLE_PRICE_CENTS = 290;
export const PACK_PRICE_CENTS = 890;

export type DownloadPlan = "single" | "pack";

export function formatPrice(cents: number) {
  return new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR" }).format(cents / 100);
}
