import "server-only";
import { and, count, desc, ilike, isNotNull, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { contactRequest } from "@/db/schema";
import { PAGE_SIZE, clampPage, likePattern, offsetFor, pageCount } from "@/lib/admin-list";

export type ContactStatus = "all" | "pending" | "handled";

export function parseContactStatus(raw: string | undefined): ContactStatus {
  return raw === "pending" || raw === "handled" ? raw : "all";
}

// Uma pagina dos pedidos de contacto, do mais recente para o mais antigo, com busca
// por clube, nome, contacto ou mensagem e filtro por estado.
export async function listContactsPage({
  query,
  status,
  page,
}: {
  query: string;
  status: ContactStatus;
  page: number;
}) {
  const pattern = likePattern(query);
  const where = and(
    query
      ? or(
          ilike(contactRequest.club, pattern),
          ilike(contactRequest.name, pattern),
          ilike(contactRequest.email, pattern),
          ilike(contactRequest.message, pattern),
        )
      : undefined,
    status === "pending" ? isNull(contactRequest.handledAt) : undefined,
    status === "handled" ? isNotNull(contactRequest.handledAt) : undefined,
  );

  const [{ total }] = await db.select({ total: count() }).from(contactRequest).where(where);
  const current = clampPage(page, total);
  const rows = await db
    .select()
    .from(contactRequest)
    .where(where)
    .orderBy(desc(contactRequest.createdAt), desc(contactRequest.id))
    .limit(PAGE_SIZE)
    .offset(offsetFor(current));

  return { rows, total, page: current, pages: pageCount(total) };
}
