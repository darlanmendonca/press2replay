import Link from "next/link";
import { Suspense } from "react";
import { PlusIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { parsePage, parseQuery } from "@/lib/admin-list";
import { ROLE_LABELS } from "@/lib/roles";
import { requireAdmin } from "@/lib/session";
import { listStaffPage } from "@/lib/staff";
import { ListPagination } from "../_components/list-pagination";
import { ListSearch } from "../_components/list-search";
import { PageHeader } from "../_components/page-header";

const MAX_VENUE_BADGES = 3;

export default function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  return (
    <main className="py-10">
      <PageHeader
        title="Users"
        description="Quem acede ao painel e a que places cada utilizador staff tem acesso."
      >
        <Button asChild>
          <Link href="/admin/users/new">
            <PlusIcon data-icon="inline-start" />
            Novo utilizador
          </Link>
        </Button>
      </PageHeader>
      <Suspense fallback={<p className="text-muted">A carregar…</p>}>
        <UsersContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function UsersContent({ searchParams }: Pick<PageProps<"/admin/users">, "searchParams">) {
  await requireAdmin(); // cada pagina confere o admin sozinha (ver src/lib/session.ts)
  const raw = await searchParams;
  const query = parseQuery(raw.q);
  const { rows, total, page, pages } = await listStaffPage({ query, page: parsePage(raw.page) });

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <ListSearch query={query} placeholder="Pesquisar por nome ou e-mail…" />
        <p className="text-sm text-muted">
          {total} {total === 1 ? "utilizador" : "utilizadores"}
        </p>
      </div>

      <div className="rounded-xl border border-border bg-surface">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nome</TableHead>
              <TableHead>Papel</TableHead>
              <TableHead>Places</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={3} className="py-10 text-center text-muted">
                  {query ? `Nenhum utilizador encontrado para “${query}”.` : "Ainda não há utilizadores."}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((u) => (
                <TableRow key={u.id} className="relative cursor-pointer">
                  <TableCell className="font-medium">
                    {/* Link esticado: o clique em qualquer celula abre a edicao. */}
                    <Link
                      href={`/admin/users/${u.id}/edit`}
                      className="after:absolute after:inset-0 after:content-[''] hover:text-brand"
                    >
                      {u.firstName} {u.lastName}
                    </Link>
                    <p className="text-xs font-normal text-muted">{u.email}</p>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1">
                      <Badge variant={u.role === "admin" ? "default" : "outline"}>{ROLE_LABELS[u.role]}</Badge>
                      {u.pendingInvite && <Badge variant="secondary">Convite pendente</Badge>}
                    </div>
                  </TableCell>
                  <TableCell>
                    {u.role === "admin" ? (
                      <span className="text-muted">Todos</span>
                    ) : u.venues.length === 0 ? (
                      <span className="text-muted">Nenhum</span>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1">
                        {u.venues.slice(0, MAX_VENUE_BADGES).map((v) => (
                          <Badge key={v.id} variant="outline">
                            {v.name}
                          </Badge>
                        ))}
                        {u.venues.length > MAX_VENUE_BADGES && (
                          <span className="text-xs text-muted">+{u.venues.length - MAX_VENUE_BADGES}</span>
                        )}
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <ListPagination basePath="/admin/users" page={page} pages={pages} params={{ q: query || undefined }} />
    </>
  );
}
