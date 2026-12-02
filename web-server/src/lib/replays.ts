import "server-only";
import { and, desc, eq, gt, lt, ne, or } from "drizzle-orm";
import { db } from "@/db";
import { replay } from "@/db/schema";
import { BRANDING_TIMEOUT_MINUTES } from "@/lib/branding-config";
import { listObjectsUploadedBefore, removeObjects } from "@/lib/storage";

const MINUTE_MS = 60_000;

// Quanto tempo o replay fica disponivel (listagem e download). Fonte da
// verdade: `replay.expiresAt`, checado em toda leitura. O cron diario so
// recupera espaco no storage - o video pode ficar la horas depois de expirar,
// mas o app nao o lista nem o serve (o storage e privado).
export const REPLAY_TTL_MINUTES = Number(process.env.REPLAY_TTL_MINUTES) || 120;

export function expiryFrom(createdAt: Date) {
  return new Date(createdAt.getTime() + REPLAY_TTL_MINUTES * MINUTE_MS);
}

// Visivel ao publico: ainda no TTL e NAO a espera dos logos dos patrocinadores
// (brandingStatus "pending"), a menos que a espera ja tenha passado do limite (a
// funcao que o processava morreu: serve-se o original). TODA leitura de replays
// para o publico, para a contagem do staff e para o download usa este filtro.
export function visibleReplay(now = new Date()) {
  const cutoff = new Date(now.getTime() - BRANDING_TIMEOUT_MINUTES * MINUTE_MS);
  return and(
    gt(replay.expiresAt, now),
    or(ne(replay.brandingStatus, "pending"), lt(replay.createdAt, cutoff)),
  );
}

// Replays da quadra (dentro do local) ainda dentro do TTL (ultimas 2h), do mais
// novo pro mais antigo.
export async function listRecentReplays(venueId: string, courtId: string, now = new Date()) {
  return db
    .select()
    .from(replay)
    .where(
      and(
        eq(replay.venueId, venueId),
        eq(replay.courtId, courtId),
        visibleReplay(now),
      ),
    )
    .orderBy(desc(replay.createdAt));
}

// Replay ainda valido (nao expirado), ou null.
export async function getActiveReplay(id: string, now = new Date()) {
  const [row] = await db
    .select()
    .from(replay)
    .where(and(eq(replay.id, id), visibleReplay(now)))
    .limit(1);
  return row ?? null;
}

// Apaga do storage e do banco o que expirou, e varre sobras orfas do storage.
// Roda no cron diario (unico intervalo permitido no plano Hobby).
export async function purgeExpired(now = new Date()) {
  const expired = await db.select().from(replay).where(lt(replay.expiresAt, now));
  if (expired.length > 0) {
    // Storage primeiro: se falhar, as linhas ficam e a proxima rodada tenta de novo.
    await removeObjects(
      expired.flatMap((r) => (r.spritePath ? [r.videoPath, r.spritePath] : [r.videoPath])),
    );
    for (const r of expired) await db.delete(replay).where(eq(replay.id, r.id));
  }

  // Objetos com mais de TTL + 1h que nao foram registrados nem apagados.
  const orphanCutoff = new Date(now.getTime() - (REPLAY_TTL_MINUTES + 60) * MINUTE_MS);
  const orphans = await listObjectsUploadedBefore(orphanCutoff);
  await removeObjects(orphans);

  return { replays: expired.length, orphans: orphans.length };
}
