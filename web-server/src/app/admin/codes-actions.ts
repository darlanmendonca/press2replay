"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { court } from "@/db/schema";
import { createAccessCode, revokeAccessCode } from "@/lib/access-codes";
import { requireStaff } from "@/lib/session";
import { listVenuesForUser } from "@/lib/staff";
import { ID_PATTERN } from "@/lib/storage";

export type CodeState = { error?: string; code?: string; expiresAt?: string };

// Staff so mexe nos places a que esta associado (admin: em todos). Confere sempre
// no servidor: os ids vem do cliente.
async function authorizedCourt(venueId: string, courtId: string) {
  const user = await requireStaff();
  if (!ID_PATTERN.test(venueId) || !ID_PATTERN.test(courtId)) return null;
  const venue = (await listVenuesForUser(user)).find((v) => v.id === venueId);
  if (!venue) return null;
  const [found] = await db
    .select({ id: court.id })
    .from(court)
    .where(and(eq(court.venueId, venueId), eq(court.id, courtId)))
    .limit(1);
  return found ? { user, venue } : null;
}

export async function generateCodeAction(venueId: string, courtId: string): Promise<CodeState> {
  const ctx = await authorizedCourt(venueId, courtId);
  if (!ctx) return { error: "Quadra não encontrada." };
  if (!ctx.venue.accessCodeRequired) return { error: "Este place não exige código de acesso." };
  const { code, expiresAt } = await createAccessCode(venueId, courtId, ctx.user.id);
  revalidatePath("/admin");
  revalidatePath(`/admin/places/${venueId}`);
  return { code, expiresAt: expiresAt.toISOString() };
}

export async function revokeCodeAction(venueId: string, courtId: string, codeId: string): Promise<void> {
  const ctx = await authorizedCourt(venueId, courtId);
  if (!ctx || !/^[0-9a-f-]{36}$/i.test(codeId)) return;
  await revokeAccessCode(venueId, courtId, codeId);
  revalidatePath("/admin");
  revalidatePath(`/admin/places/${venueId}`);
}
