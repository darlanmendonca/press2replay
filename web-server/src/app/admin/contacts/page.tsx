import Link from "next/link";
import { Suspense } from "react";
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
import { listContactsPage, parseContactStatus, type ContactStatus } from "@/lib/contacts";
import { parsePage, parseQuery } from "@/lib/admin-list";
import { requireAdmin } from "@/lib/session";
import { ListPagination } from "../_components/list-pagination";
import { ListSearch } from "../_components/list-search";
import { PageHeader } from "../_components/page-header";
import { HandledButton } from "./handled-button";

const STATUS_FILTERS: { value: ContactStatus; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "pending", label: "Por responder" },
  { value: "handled", label: "Respondidos" },
];

export default function ContactsPage({ searchParams }: PageProps<"/admin/contacts">) {
  return (
    <main className="py-10">
      <PageHeader title="Contacts" description="Pedidos enviados pelo formulário da página inicial." />
      <Suspense fallback={<p className="text-muted">A carregar…</p>}>
        <ContactsContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const dateFormat = new Intl.DateTimeFormat("pt-PT", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Europe/Lisbon",
});

async function ContactsContent({ searchParams }: Pick<PageProps<"/admin/contacts">, "searchParams">) {
  await requireAdmin(); // cada pagina confere o admin sozinha (ver src/lib/session.ts)
  const raw = await searchParams;
  const query = parseQuery(raw.q);
  const rawStatus = Array.isArray(raw.status) ? raw.status[0] : raw.status;
  const status = parseContactStatus(rawStatus);
  const { rows, total, page, pages } = await listContactsPage({
    query,
    status,
    page: parsePage(raw.page),
  });

  function filterHref(value: ContactStatus) {
    const search = new URLSearchParams();
    if (query) search.set("q", query);
    if (value !== "all") search.set("status", value);
    const qs = search.toString();
    return qs ? `/admin/contacts?${qs}` : "/admin/contacts";
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <ListSearch
          query={query}
          placeholder="Pesquisar por clube, nome, contacto ou mensagem…"
          keep={{ status: status === "all" ? undefined : status }}
        />
        <nav aria-label="Estado" className="flex items-center gap-1">
          {STATUS_FILTERS.map((filter) => (
            <Button
              key={filter.value}
              asChild
              size="sm"
              variant={status === filter.value ? "secondary" : "ghost"}
            >
              <Link
                href={filterHref(filter.value)}
                aria-current={status === filter.value ? "true" : undefined}
              >
                {filter.label}
              </Link>
            </Button>
          ))}
        </nav>
      </div>
      <p className="mb-2 text-sm text-muted">
        {total} {total === 1 ? "pedido" : "pedidos"}
      </p>

      <div className="rounded-xl border border-border bg-surface">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Data</TableHead>
              <TableHead>Clube</TableHead>
              <TableHead>Contacto</TableHead>
              <TableHead>Mensagem</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="text-right">
                <span className="sr-only">Ações</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted">
                  {query || status !== "all"
                    ? "Nenhum pedido encontrado com estes filtros."
                    : "Ainda não há pedidos."}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="whitespace-nowrap text-muted">
                    {dateFormat.format(r.createdAt)}
                  </TableCell>
                  <TableCell className="font-medium">{r.club}</TableCell>
                  <TableCell>
                    <p>{r.name}</p>
                    <a
                      href={
                        r.contactKind === "phone"
                          ? `tel:${r.email.replace(/[^0-9+]/g, "")}`
                          : `mailto:${encodeURIComponent(r.email)}`
                      }
                      className="text-sm text-brand hover:underline"
                    >
                      {r.email}
                    </a>
                  </TableCell>
                  <TableCell className="max-w-xs whitespace-pre-wrap">{r.message || "—"}</TableCell>
                  <TableCell>
                    {r.handledAt ? <Badge variant="outline">Respondido</Badge> : <Badge>Novo</Badge>}
                  </TableCell>
                  <TableCell className="text-right">
                    <HandledButton id={r.id} handled={r.handledAt !== null} />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <ListPagination
        basePath="/admin/contacts"
        page={page}
        pages={pages}
        params={{ q: query || undefined, status: status === "all" ? undefined : status }}
      />
    </>
  );
}
