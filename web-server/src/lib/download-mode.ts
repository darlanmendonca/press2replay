// Como se baixa um replay num place (um so modo por place):
//  - free: download livre (padrao);
//  - code: o staff gera um codigo de acesso na receção (venue.accessCodeRequired);
//  - payment: o atleta paga online pelo Stripe (venue.requireDownloadPayment).
export const DOWNLOAD_MODES = ["free", "code", "payment"] as const;
export type DownloadMode = (typeof DOWNLOAD_MODES)[number];

export const DOWNLOAD_MODE_LABELS: Record<DownloadMode, string> = {
  free: "Free download",
  code: "Access code",
  payment: "Online payment",
};

export function isDownloadMode(value: unknown): value is DownloadMode {
  return typeof value === "string" && (DOWNLOAD_MODES as readonly string[]).includes(value);
}

export function downloadModeOf(venue: {
  accessCodeRequired: boolean;
  requireDownloadPayment: boolean;
}): DownloadMode {
  if (venue.accessCodeRequired) return "code";
  if (venue.requireDownloadPayment) return "payment";
  return "free";
}

export function flagsOf(mode: DownloadMode) {
  return { accessCodeRequired: mode === "code", requireDownloadPayment: mode === "payment" };
}
