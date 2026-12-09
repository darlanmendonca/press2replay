import "server-only";
import { and, asc, count, countDistinct, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { court, replay, venue } from "@/db/schema";
import { PAGE_SIZE, clampPage, likePattern, offsetFor, pageCount } from "@/lib/admin-list";
import { visibleReplay } from "@/lib/replays";

export async function listVenues() {
  return db
    .select({
      id: venue.id,
      name: venue.name,
      hasEdgeKey: sql<boolean>`${venue.edgeKeyHash} is not null`,
      courts: count(court.id),
    })
    .from(venue)
    .leftJoin(court, eq(court.venueId, venue.id))
    .groupBy(venue.id)
    .orderBy(asc(venue.name));
}

// Uma pagina da lista de places, com busca por nome ou id. Devolve a pagina ja
// ajustada ao total (uma pagina alem da ultima cai na ultima).
export async function listVenuesPage({ query, page }: { query: string; page: number }) {
  const pattern = likePattern(query);
  const where = query ? or(ilike(venue.name, pattern), ilike(venue.id, pattern)) : undefined;

  const [{ total }] = await db.select({ total: count() }).from(venue).where(where);
  const current = clampPage(page, total);
  const rows = await db
    .select({
      id: venue.id,
      name: venue.name,
      hasEdgeKey: sql<boolean>`${venue.edgeKeyHash} is not null`,
      courts: count(court.id),
    })
    .from(venue)
    .leftJoin(court, eq(court.venueId, venue.id))
    .where(where)
    .groupBy(venue.id)
    .orderBy(asc(venue.name), asc(venue.id))
    .limit(PAGE_SIZE)
    .offset(offsetFor(current));

  return { rows, total, page: current, pages: pageCount(total) };
}

export async function getVenue(venueId: string) {
  const [row] = await db.select().from(venue).where(eq(venue.id, venueId)).limit(1);
  return row ?? null;
}

export async function listCourts(venueId: string) {
  return db.select().from(court).where(eq(court.venueId, venueId)).orderBy(asc(court.name));
}

export async function getCourt(venueId: string, courtId: string) {
  const [row] = await db
    .select()
    .from(court)
    .where(and(eq(court.venueId, venueId), eq(court.id, courtId)))
    .limit(1);
  return row ?? null;
}

// A quadra de uma URL publica: `ref` e o id OU o friendlyId. Se os dois casarem com
// quadras diferentes (as acoes de admin impedem, mas por garantia) o id vence.
export async function getCourtByRef(venueId: string, ref: string) {
  const [row] = await db
    .select()
    .from(court)
    .where(and(eq(court.venueId, venueId), or(eq(court.id, ref), eq(court.friendlyId, ref))))
    .orderBy(sql`(${court.id} = ${ref}) desc`)
    .limit(1);
  return row ?? null;
}

// Caminho publico da quadra: o apelido, se ela tem (e o que se partilha); senao o id.
// O QR impresso continua com o id, que segue valendo.
export function courtPublicPath(venueId: string, c: { id: string; friendlyId: string | null }) {
  return `/replays/${venueId}/${c.friendlyId ?? c.id}`;
}

// Replays ainda validos (dentro do TTL) de todas as quadras do local.
export async function listVenueReplays(venueId: string, now = new Date()) {
  return db
    .select()
    .from(replay)
    .where(and(eq(replay.venueId, venueId), visibleReplay(now)))
    .orderBy(desc(replay.createdAt));
}

// Quantos MOMENTOS (apertos do botao; um por clique, com um replay por camera)
// ainda visiveis cada quadra do local tem. Quadra sem replays nao aparece no mapa.
export async function countVenueMomentsByCourt(venueId: string, now = new Date()) {
  const rows = await db
    .select({ courtId: replay.courtId, moments: countDistinct(replay.momentId) })
    .from(replay)
    .where(and(eq(replay.venueId, venueId), visibleReplay(now)))
    .groupBy(replay.courtId);
  return new Map(rows.map((row) => [row.courtId, row.moments]));
}
