"use server";

import { and, eq, ne, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { court, venue } from "@/db/schema";
import { flagsOf, isDownloadMode } from "@/lib/download-mode";
import { generateEdgeKey, hashEdgeKey } from "@/lib/edge-auth";
import { FRIENDLY_ID_MAX, FRIENDLY_ID_PATTERN, slugify } from "@/lib/slug";
import { parseSport } from "@/lib/sports";
import { ID_PATTERN } from "@/lib/storage";
import { requireAdmin } from "@/lib/session";

// Estado devolvido ao useActionState dos formularios.
export type FormState = { error?: string; saved?: boolean; edgeKey?: string };

const ID_ERROR = "Id inválido: use letras, números, - e _ (até 64 caracteres).";

// `/admin/places/new` e a tela de criacao: um place com este id ficaria inalcancavel.
const RESERVED_VENUE_IDS = new Set(["new"]);
const RESERVED_ERROR = "Este id está reservado. Escolha outro.";

function field(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

// Apelido da quadra na URL (friendlyId). Vazio = o nome em slug. Tem de ser unico no
// local E diferente do id de OUTRA quadra (senao /replays/{local}/{x} seria ambiguo).
// `ownId` e a quadra que esta a ser editada (o apelido pode ser igual ao id dela).
async function resolveFriendlyId(
  venueId: string,
  name: string,
  raw: string,
  ownId: string | null,
): Promise<{ friendlyId: string } | { error: string }> {
  const friendlyId = raw || slugify(name);
  if (!friendlyId) {
    return { error: "Não consegui gerar o apelido a partir do nome: escreva um (letras e números)." };
  }
  if (friendlyId.length > FRIENDLY_ID_MAX || !FRIENDLY_ID_PATTERN.test(friendlyId)) {
    return { error: "Apelido inválido: use minúsculas, números e - entre palavras (ex.: quadra-1)." };
  }
  const others = ownId === null ? undefined : ne(court.id, ownId);
  const [clash] = await db
    .select({ id: court.id, friendlyId: court.friendlyId })
    .from(court)
    .where(
      and(
        eq(court.venueId, venueId),
        others,
        // outra quadra com este apelido, ou com este valor como id
        or(eq(court.friendlyId, friendlyId), eq(court.id, friendlyId)),
      ),
    )
    .limit(1);
  if (clash) {
    return {
      error:
        clash.friendlyId === friendlyId
          ? "Já existe uma quadra com este apelido neste place."
          : "Este apelido é o id de outra quadra deste place. Escolha outro.",
    };
  }
  return { friendlyId };
}

// O driver pode lancar o erro do Postgres direto ou embrulhado pelo Drizzle (`cause`).
function isUniqueViolation(err: unknown) {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
}

// Toda action confere o admin ela mesma: o guard do layout nao protege chamadas
// diretas a uma Server Action (ver comentario em src/lib/session.ts).

export async function createVenueAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const id = field(formData, "id");
  const name = field(formData, "name");
  if (!ID_PATTERN.test(id)) return { error: ID_ERROR };
  if (RESERVED_VENUE_IDS.has(id.toLowerCase())) return { error: RESERVED_ERROR };
  if (!name || name.length > 120) return { error: "Indique o nome do place (até 120 caracteres)." };

  try {
    await db.insert(venue).values({ id, name });
  } catch (err) {
    if (isUniqueViolation(err)) return { error: "Já existe um place com esse id." };
    throw err;
  }
  revalidatePath("/admin/places");
  redirect(`/admin/places/${id}`);
}

export async function updateVenueAction(
  venueId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();
  const name = field(formData, "name");
  if (!name || name.length > 120) return { error: "Indique o nome do place (até 120 caracteres)." };

  const mode = field(formData, "downloadMode");
  if (!isDownloadMode(mode)) return { error: "Escolha como os replays são baixados." };
  const updated = await db
    .update(venue)
    .set({ name, ...flagsOf(mode) })
    .where(eq(venue.id, venueId))
    .returning({ id: venue.id });
  if (updated.length === 0) return { error: "Place não encontrado." };
  revalidatePath("/admin/places");
  revalidatePath(`/admin/places/${venueId}`);
  revalidatePath(`/replays/${venueId}`, "layout");
  redirect(`/admin/places/${venueId}`);
}

export async function createCourtAction(
  venueId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();
  const id = field(formData, "id");
  const name = field(formData, "name");
  const sport = parseSport(field(formData, "sport"));
  if (!ID_PATTERN.test(id)) return { error: ID_ERROR };
  if (!name || name.length > 120)
    return { error: "Indique o nome da quadra (até 120 caracteres)." };
  if (!sport) return { error: "Escolha o esporte padrão." };

  const [exists] = await db
    .select({ id: venue.id })
    .from(venue)
    .where(eq(venue.id, venueId))
    .limit(1);
  if (!exists) return { error: "Place não encontrado." };

  // O id novo tambem nao pode ser o apelido de outra quadra (mesma ambiguidade, ao contrario).
  const [idTaken] = await db
    .select({ id: court.id })
    .from(court)
    .where(and(eq(court.venueId, venueId), eq(court.friendlyId, id)))
    .limit(1);
  if (idTaken) return { error: "Este id já é o apelido de outra quadra deste place. Escolha outro." };

  const resolved = await resolveFriendlyId(venueId, name, field(formData, "friendlyId"), null);
  if ("error" in resolved) return resolved;
  // Quadra nova: o id nao conta como "outra quadra", mas um apelido igual ao proprio id e valido.

  try {
    await db.insert(court).values({ venueId, id, name, sport, friendlyId: resolved.friendlyId });
  } catch (err) {
    if (isUniqueViolation(err)) return { error: "Este place já tem uma quadra com esse id ou apelido." };
    throw err;
  }
  revalidatePath("/admin/places");
  revalidatePath(`/admin/places/${venueId}`);
  redirect(`/admin/places/${venueId}`);
}

export async function updateCourtAction(
  venueId: string,
  courtId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();
  const name = field(formData, "name");
  const sport = parseSport(field(formData, "sport"));
  if (!name || name.length > 120)
    return { error: "Indique o nome da quadra (até 120 caracteres)." };
  if (!sport) return { error: "Escolha o esporte padrão." };

  const resolved = await resolveFriendlyId(venueId, name, field(formData, "friendlyId"), courtId);
  if ("error" in resolved) return resolved;

  let updated;
  try {
    updated = await db
      .update(court)
      .set({ name, sport, friendlyId: resolved.friendlyId })
      .where(and(eq(court.venueId, venueId), eq(court.id, courtId)))
      .returning({ id: court.id });
  } catch (err) {
    if (isUniqueViolation(err)) return { error: "Já existe uma quadra com este apelido neste place." };
    throw err;
  }
  if (updated.length === 0) return { error: "Quadra não encontrada." };
  revalidatePath(`/admin/places/${venueId}`);
  revalidatePath(`/replays/${venueId}`, "layout");
  redirect(`/admin/places/${venueId}`);
}

// Gera (ou rotaciona) a chave do edge do place. A chave anterior para de
// funcionar na hora. O valor em claro so existe nesta resposta: no banco fica
// apenas o hash.
export async function rotateEdgeKeyAction(venueId: string): Promise<FormState> {
  await requireAdmin();
  const edgeKey = generateEdgeKey();
  const updated = await db
    .update(venue)
    .set({ edgeKeyHash: hashEdgeKey(edgeKey), edgeKeyCreatedAt: new Date() })
    .where(eq(venue.id, venueId))
    .returning({ id: venue.id });
  if (updated.length === 0) return { error: "Place não encontrado." };
  revalidatePath("/admin/places");
  revalidatePath(`/admin/places/${venueId}`);
  return { edgeKey };
}
