// Constantes dos patrocinios (sem codigo de servidor: usadas tambem no admin).
export const BRANDING_STATUSES = ["none", "pending", "done", "failed"] as const;
export type BrandingStatus = (typeof BRANDING_STATUSES)[number];

// Um replay "pending" ha mais que isto volta a aparecer com o video original: a
// funcao que o processava morreu (timeout, deploy) e nao se espera mais.
export const BRANDING_TIMEOUT_MINUTES = 5;

export const MAX_SPONSORS = 4; // logos por local
export const MAX_SPONSOR_BYTES = 1024 * 1024; // 1 MB por imagem
// Altura de cada logo, em fracao da altura do video; margem e espaco entre logos.
export const LOGO_HEIGHT_RATIO = 0.08;
export const LOGO_MARGIN_RATIO = 0.025;
