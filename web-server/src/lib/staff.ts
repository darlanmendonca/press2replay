import "server-only";
import { and, asc, count, countDistinct, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { court, replay, venue, venueStaff, venueStaffVenue } from "@/db/schema";
import { usersWithoutPassword } from "@/lib/invites";
import { visibleReplay } from "@/lib/replays";
import { PAGE_SIZE, clampPage, likePattern, offsetFor, pageCount } from "@/lib/admin-list";

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Uma pagina da lista de utilizadores, com busca por nome, apelido ou e-mail, e os
// places de cada um (so os do papel staff tem; admin ve todos).
export async function listStaffPage({ query, page }: { query: string; page: number }) {
  const pattern = likePattern(query);
  const where = query
    ? or(
        ilike(venueStaff.firstName, pattern),
        ilike(venueStaff.lastName, pattern),
        ilike(venueStaff.email, pattern),
      )
    : undefined;

  const [{ total }] = await db.select({ total: count() }).from(venueStaff).where(where);
  const current = clampPage(page, total);
  const rows = await db
    .select({
      id: venueStaff.id,
      firstName: venueStaff.firstName,
      lastName: venueStaff.lastName,
      email: venueStaff.email,
      role: venueStaff.role,
    })
    .from(venueStaff)
    .where(where)
    .orderBy(asc(venueStaff.firstName), asc(venueStaff.lastName), asc(venueStaff.id))
    .limit(PAGE_SIZE)
    .offset(offsetFor(current));

  const venuesByStaff = new Map<string, { id: string; name: string }[]>();
  if (rows.length > 0) {
    const links = await db
      .select({ staffId: venueStaffVenue.staffId, id: venue.id, name: venue.name })
      .from(venueStaffVenue)
      .innerJoin(venue, eq(venue.id, venueStaffVenue.venueId))
      .where(
        inArray(
          venueStaffVenue.staffId,
          rows.map((r) => r.id),
        ),
      )
      .orderBy(asc(venue.name));
    for (const link of links) {
      const list = venuesByStaff.get(link.staffId) ?? [];
      list.push({ id: link.id, name: link.name });
      venuesByStaff.set(link.staffId, list);
    }
  }

  const pending = await usersWithoutPassword(rows.map((r) => r.id));
  return {
    rows: rows.map((r) => ({
      ...r,
      venues: venuesByStaff.get(r.id) ?? [],
      pendingInvite: pending.has(r.id),
    })),
    total,
    page: current,
    pages: pageCount(total),
  };
}

// Um utilizador com os ids dos places a que tem acesso.
export async function getStaffMember(staffId: string) {
  const [member] = await db.select().from(venueStaff).where(eq(venueStaff.id, staffId)).limit(1);
  if (!member) return null;
  const links = await db
    .select({ venueId: venueStaffVenue.venueId })
    .from(venueStaffVenue)
    .where(eq(venueStaffVenue.staffId, staffId));
  return { ...member, venueIds: links.map((l) => l.venueId) };
}

// Todos os places (id e nome), para escolher no formulario do utilizador.
export async function listVenueOptions() {
  return db
    .select({ id: venue.id, name: venue.name })
    .from(venue)
    .orderBy(asc(venue.name), asc(venue.id));
}

// Ids que existem de verdade entre os pedidos (o formulario vem do cliente).
export async function existingVenueIds(venueIds: string[]) {
  if (venueIds.length === 0) return [];
  const rows = await db.select({ id: venue.id }).from(venue).where(inArray(venue.id, venueIds));
  return rows.map((r) => r.id);
}

// Substitui os places do utilizador pelos indicados (apaga e reinsere, numa transacao).
export async function setStaffVenues(staffId: string, venueIds: string[]) {
  await db.transaction(async (tx) => {
    await tx.delete(venueStaffVenue).where(eq(venueStaffVenue.staffId, staffId));
    if (venueIds.length > 0) {
      await tx.insert(venueStaffVenue).values(venueIds.map((venueId) => ({ staffId, venueId })));
    }
  });
}

// Os places de um staff, com as suas quadras (para o painel do proprio utilizador).
export async function listVenuesForStaff(staffId: string) {
  const venues = await db
    .select({ id: venue.id, name: venue.name, accessCodeRequired: venue.accessCodeRequired })
    .from(venueStaffVenue)
    .innerJoin(venue, eq(venue.id, venueStaffVenue.venueId))
    .where(eq(venueStaffVenue.staffId, staffId))
    .orderBy(asc(venue.name));
  if (venues.length === 0) return [];

  const courts = await db
    .select({
      venueId: court.venueId,
      id: court.id,
      friendlyId: court.friendlyId,
      name: court.name,
      sport: court.sport,
    })
    .from(court)
    .where(
      inArray(
        court.venueId,
        venues.map((v) => v.id),
      ),
    )
    .orderBy(asc(court.name));

  // Momentos (apertos do botao) ainda disponiveis, por quadra: a "sessao atual".
  const sessions = await db
    .select({
      venueId: replay.venueId,
      courtId: replay.courtId,
      moments: countDistinct(replay.momentId),
    })
    .from(replay)
    .where(
      and(
        inArray(
          replay.venueId,
          venues.map((v) => v.id),
        ),
        visibleReplay(),
      ),
    )
    .groupBy(replay.venueId, replay.courtId);
  const momentsOf = (venueId: string, courtId: string) =>
    sessions.find((s) => s.venueId === venueId && s.courtId === courtId)?.moments ?? 0;

  return venues.map((v) => ({
    ...v,
    courts: courts
      .filter((c) => c.venueId === v.id)
      .map((c) => ({ ...c, moments: momentsOf(v.id, c.id) })),
  }));
}

// Quantos admins existem (para nao deixar o sistema sem nenhum).
export async function countAdmins() {
  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(venueStaff)
    .where(eq(venueStaff.role, "admin"));
  return total;
}

// Places em que o utilizador pode gerar codigos: todos (admin) ou os associados (staff).
export async function listVenuesForUser(user: { id: string; role?: string | null }) {
  if (user.role === "admin") {
    return db
      .select({ id: venue.id, name: venue.name, accessCodeRequired: venue.accessCodeRequired })
      .from(venue)
      .orderBy(asc(venue.name), asc(venue.id));
  }
  return db
    .select({ id: venue.id, name: venue.name, accessCodeRequired: venue.accessCodeRequired })
    .from(venueStaffVenue)
    .innerJoin(venue, eq(venue.id, venueStaffVenue.venueId))
    .where(eq(venueStaffVenue.staffId, user.id))
    .orderBy(asc(venue.name));
}
