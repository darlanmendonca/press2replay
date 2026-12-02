// Constantes do codigo de acesso (sem codigo de servidor: usadas tambem no cliente).
export const ACCESS_CODE_LENGTH = 5;
export const ACCESS_CODE_TTL_HOURS = 2; // quanto tempo um codigo vale depois de gerado
// Sem I, L, O, 0 e 1: nao se confundem quando ditos ou escritos a mao.
export const ACCESS_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

// Aceita o que a pessoa escreve (minusculas, espacos, hifen) e normaliza.
export function normalizeAccessCode(raw: string) {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function accessCookieName(venueId: string, courtId: string) {
  return `p2r_ac_${venueId}_${courtId}`;
}
