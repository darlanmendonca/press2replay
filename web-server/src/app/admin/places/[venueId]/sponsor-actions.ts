"use server";

import { revalidatePath } from "next/cache";
import { addSponsor, moveSponsor, removeSponsor } from "@/lib/sponsors";
import { requireAdmin } from "@/lib/session";
import { getVenue } from "@/lib/venues";
import { ID_PATTERN } from "@/lib/storage";

export type SponsorState = { error?: string; added?: boolean };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// Toda action confere o admin ela mesma (ver src/lib/session.ts).

export async function addSponsorAction(
  venueId: string,
  _prev: SponsorState,
  formData: FormData,
): Promise<SponsorState> {
  await requireAdmin();
  if (!ID_PATTERN.test(venueId) || !(await getVenue(venueId)))
    return { error: "Place não encontrado." };
  const file = formData.get("logo");
  if (!(file instanceof File)) return { error: "Escolha uma imagem." };
  const result = await addSponsor(venueId, file);
  if (!result.ok) return { error: result.error };
  revalidatePath(`/admin/places/${venueId}`);
  return { added: true };
}

export async function removeSponsorAction(venueId: string, sponsorId: string): Promise<void> {
  await requireAdmin();
  if (!ID_PATTERN.test(venueId) || !UUID.test(sponsorId)) return;
  await removeSponsor(venueId, sponsorId);
  revalidatePath(`/admin/places/${venueId}`);
}

export async function moveSponsorAction(
  venueId: string,
  sponsorId: string,
  direction: -1 | 1,
): Promise<void> {
  await requireAdmin();
  if (!ID_PATTERN.test(venueId) || !UUID.test(sponsorId) || (direction !== -1 && direction !== 1))
    return;
  await moveSponsor(venueId, sponsorId, direction);
  revalidatePath(`/admin/places/${venueId}`);
}
