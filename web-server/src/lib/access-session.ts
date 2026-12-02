import "server-only";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { findValidCode, venueRequiresCode } from "@/lib/access-codes";
import { accessCookieName } from "@/lib/access-config";

// O visitante pode baixar videos desta quadra? Sim se o place nao exige codigo, ou
// se o cookie (posto ao acertar o codigo) ainda traz um codigo valido: revogar ou
// expirar o codigo bloqueia na hora, mesmo com o cookie no aparelho.
async function check(venueId: string, courtId: string, cookieValue: string | undefined) {
  if (!(await venueRequiresCode(venueId))) return true;
  if (!cookieValue) return false;
  return (await findValidCode(venueId, courtId, cookieValue)) !== null;
}

// Em paginas/server components (le cookies: so dentro de Suspense).
export async function canDownload(venueId: string, courtId: string) {
  const jar = await cookies();
  return check(venueId, courtId, jar.get(accessCookieName(venueId, courtId))?.value);
}

// Em route handlers.
export function canDownloadFromRequest(venueId: string, courtId: string, request: NextRequest) {
  return check(venueId, courtId, request.cookies.get(accessCookieName(venueId, courtId))?.value);
}
