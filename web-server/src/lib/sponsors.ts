import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, count, eq, max } from "drizzle-orm";
import { db } from "@/db";
import { venueSponsor } from "@/db/schema";
import { MAX_SPONSORS, MAX_SPONSOR_BYTES } from "@/lib/branding-config";
import { putObject, removeObjects } from "@/lib/storage";

// Tipo da imagem pelos primeiros bytes (nao confiamos no nome nem no Content-Type do
// formulario). Aceita PNG, JPEG e WebP: o ffmpeg os le todos.
export function sniffImage(bytes: Uint8Array) {
  const is = (offset: number, ...values: number[]) =>
    values.every((v, i) => bytes[offset + i] === v);
  if (is(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))
    return { type: "image/png", ext: "png" } as const;
  if (is(0, 0xff, 0xd8, 0xff)) return { type: "image/jpeg", ext: "jpg" } as const;
  if (is(0, 0x52, 0x49, 0x46, 0x46) && is(8, 0x57, 0x45, 0x42, 0x50)) {
    return { type: "image/webp", ext: "webp" } as const;
  }
  return null;
}

export async function listSponsors(venueId: string) {
  return db
    .select()
    .from(venueSponsor)
    .where(eq(venueSponsor.venueId, venueId))
    .orderBy(asc(venueSponsor.position), asc(venueSponsor.createdAt));
}

export async function getSponsor(id: string) {
  const [row] = await db.select().from(venueSponsor).where(eq(venueSponsor.id, id)).limit(1);
  return row ?? null;
}

export async function countSponsors(venueId: string) {
  const [{ total }] = await db
    .select({ total: count() })
    .from(venueSponsor)
    .where(eq(venueSponsor.venueId, venueId));
  return total;
}

type AddResult = { ok: true } | { ok: false; error: string };

// Valida e grava um logo novo no fim da fila.
export async function addSponsor(venueId: string, file: File): Promise<AddResult> {
  if (file.size === 0) return { ok: false, error: "Escolha uma imagem." };
  if (file.size > MAX_SPONSOR_BYTES) {
    return {
      ok: false,
      error: `Imagem demasiado grande (máximo ${MAX_SPONSOR_BYTES / 1024 / 1024} MB).`,
    };
  }
  if ((await countSponsors(venueId)) >= MAX_SPONSORS) {
    return { ok: false, error: `Máximo de ${MAX_SPONSORS} patrocinadores por place.` };
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const kind = sniffImage(bytes);
  if (!kind) return { ok: false, error: "Formato inválido: use PNG, JPEG ou WebP." };

  const id = randomUUID();
  const blobPath = `sponsors/${venueId}/${id}.${kind.ext}`;
  await putObject(blobPath, bytes, kind.type);
  const [{ top }] = await db
    .select({ top: max(venueSponsor.position) })
    .from(venueSponsor)
    .where(eq(venueSponsor.venueId, venueId));
  await db.insert(venueSponsor).values({
    id,
    venueId,
    position: (top ?? -1) + 1,
    blobPath,
    contentType: kind.type,
  });
  return { ok: true };
}

export async function removeSponsor(venueId: string, id: string) {
  const [row] = await db
    .delete(venueSponsor)
    .where(and(eq(venueSponsor.venueId, venueId), eq(venueSponsor.id, id)))
    .returning({ blobPath: venueSponsor.blobPath });
  if (row) await removeObjects([row.blobPath]);
}

// Troca de lugar com o vizinho (direction -1 = para a esquerda). Renumera 0..n-1.
export async function moveSponsor(venueId: string, id: string, direction: -1 | 1) {
  await db.transaction(async (tx) => {
    const rows = await tx
      .select({ id: venueSponsor.id })
      .from(venueSponsor)
      .where(eq(venueSponsor.venueId, venueId))
      .orderBy(asc(venueSponsor.position), asc(venueSponsor.createdAt));
    const from = rows.findIndex((r) => r.id === id);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= rows.length) return;
    [rows[from], rows[to]] = [rows[to], rows[from]];
    for (const [i, r] of rows.entries()) {
      await tx.update(venueSponsor).set({ position: i }).where(eq(venueSponsor.id, r.id));
    }
  });
}
