import "server-only";
import { randomInt } from "node:crypto";
import { and, count, desc, eq, gt, lt } from "drizzle-orm";
import { db } from "@/db";
import { accessCode, accessCodeFailure, venue } from "@/db/schema";
import {
  ACCESS_CODE_ALPHABET,
  ACCESS_CODE_LENGTH,
  ACCESS_CODE_TTL_HOURS,
  normalizeAccessCode,
} from "@/lib/access-config";

const HOUR_MS = 60 * 60 * 1000;
const FAILURE_WINDOW_MS = 10 * 60 * 1000;
const MAX_FAILURES_PER_IP = 10;
const MAX_FAILURES_PER_VENUE = 60;

function randomCode() {
  let code = "";
  for (let i = 0; i < ACCESS_CODE_LENGTH; i++) {
    code += ACCESS_CODE_ALPHABET[randomInt(ACCESS_CODE_ALPHABET.length)];
  }
  return code;
}

// Gera um codigo novo para o place. Limpa antes os expirados do place (nao ha cron
// para isso) e repete se o codigo sortear igual a outro ainda valido.
export async function createAccessCode(venueId: string, courtId: string, staffId: string) {
  const now = new Date();
  await db.delete(accessCode).where(and(eq(accessCode.venueId, venueId), eq(accessCode.courtId, courtId), lt(accessCode.expiresAt, now)));
  const expiresAt = new Date(now.getTime() + ACCESS_CODE_TTL_HOURS * HOUR_MS);
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = randomCode();
    const inserted = await db
      .insert(accessCode)
      .values({ venueId, courtId, code, createdBy: staffId, expiresAt })
      .onConflictDoNothing()
      .returning({ code: accessCode.code });
    if (inserted.length > 0) return { code, expiresAt };
  }
  throw new Error("Nao foi possivel gerar um codigo unico");
}

// Codigos ainda validos do place, de todas as quadras (cada um traz o `courtId`).
export async function listActiveCodes(venueId: string, now = new Date()) {
  return db
    .select({ id: accessCode.id, courtId: accessCode.courtId, code: accessCode.code, createdAt: accessCode.createdAt, expiresAt: accessCode.expiresAt })
    .from(accessCode)
    .where(and(eq(accessCode.venueId, venueId), gt(accessCode.expiresAt, now)))
    .orderBy(desc(accessCode.createdAt));
}

export async function revokeAccessCode(venueId: string, courtId: string, id: string) {
  await db
    .delete(accessCode)
    .where(and(eq(accessCode.venueId, venueId), eq(accessCode.courtId, courtId), eq(accessCode.id, id)));
}

// Codigo valido (do place, nao expirado)? Devolve quando expira, ou null.
export async function findValidCode(venueId: string, courtId: string, raw: string, now = new Date()) {
  const code = normalizeAccessCode(raw);
  if (code.length !== ACCESS_CODE_LENGTH) return null;
  const [row] = await db
    .select({ expiresAt: accessCode.expiresAt })
    .from(accessCode)
    .where(
      and(
        eq(accessCode.venueId, venueId),
        eq(accessCode.courtId, courtId),
        eq(accessCode.code, code),
        gt(accessCode.expiresAt, now),
      ),
    )
    .limit(1);
  return row ? { code, expiresAt: row.expiresAt } : null;
}

// O place exige codigo? (false se o place nao existe.)
export async function venueRequiresCode(venueId: string) {
  const [row] = await db
    .select({ required: venue.accessCodeRequired })
    .from(venue)
    .where(eq(venue.id, venueId))
    .limit(1);
  return row?.required ?? false;
}

// Limite de tentativas erradas, por IP e por place, numa janela de 10 minutos.
export async function isThrottled(venueId: string, ip: string, now = new Date()) {
  const since = new Date(now.getTime() - FAILURE_WINDOW_MS);
  const [byIp] = await db
    .select({ n: count() })
    .from(accessCodeFailure)
    .where(and(eq(accessCodeFailure.ip, ip), gt(accessCodeFailure.createdAt, since)));
  if (byIp.n >= MAX_FAILURES_PER_IP) return true;
  const [byVenue] = await db
    .select({ n: count() })
    .from(accessCodeFailure)
    .where(and(eq(accessCodeFailure.venueId, venueId), gt(accessCodeFailure.createdAt, since)));
  return byVenue.n >= MAX_FAILURES_PER_VENUE;
}

export async function recordFailure(venueId: string, ip: string, now = new Date()) {
  await db.insert(accessCodeFailure).values({ venueId, ip });
  // Limpeza oportunista: nao ha cron para isso.
  await db.delete(accessCodeFailure).where(lt(accessCodeFailure.createdAt, new Date(now.getTime() - 24 * HOUR_MS)));
}
