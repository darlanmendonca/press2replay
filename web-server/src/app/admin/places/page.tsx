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
import { requireAdmin } from "@/lib/session";
import { listVenuesPage } from "@/lib/venues";
import { ListPagination } from "../_components/list-pagination";
import { ListSearch } from "../_components/list-search";
import { PageHeader } from "../_components/page-header";

export default function VenuesPage({ searchParams }: PageProps<"/admin/places">) {
  return (
    <main className="py-10">
      <PageHeader
        title="Places"
        description="Cada place tem as suas quadras, uma chave de edge e os replays que o edge envia."
      >
        <Button asChild>
          <Link href="/admin/places/new">
            <PlusIcon data-icon="inline-start" />
            Novo place
          </Link>
        </Button>
      </PageHeader>
      <Suspense fallback={<p className="text-muted">A carregar…</p>}>
        <VenuesContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function VenuesContent({ searchParams }: Pick<PageProps<"/admin/places">, "searchParams">) {
  await requireAdmin(); // cada pagina confere o admin sozinha (ver src/lib/session.ts)
  const raw = await searchParams;
  const query = parseQuery(raw.q);
  const { rows, total, page, pages } = await listVenuesPage({ query, page: parsePage(raw.page) });

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <ListSearch query={query} placeholder="Pesquisar por nome ou id…" />
        <p className="text-sm text-muted">
          {total} {total === 1 ? "place" : "places"}
        </p>
      </div>

      <div className="rounded-xl border border-border bg-surface">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nome</TableHead>
              <TableHead>Quadras</TableHead>
              <TableHead>Chave do edge</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={3} className="py-10 text-center text-muted">
                  {query ? `Nenhum place encontrado para “${query}”.` : "Ainda não há places."}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((v) => (
                <TableRow key={v.id} className="relative cursor-pointer">
                  <TableCell className="font-medium">
                    {/* Link esticado: o ::after cobre a linha toda, entao o clique em qualquer
                        celula abre o place (e Ctrl/Cmd+clique abre em nova aba). */}
                    <Link
                      href={`/admin/places/${v.id}`}
                      className="after:absolute after:inset-0 after:content-[''] hover:text-brand"
                    >
                      {v.name}
                    </Link>
                    <p className="font-mono text-xs font-normal text-muted">{v.id}</p>
                  </TableCell>
                  <TableCell>{v.courts}</TableCell>
                  <TableCell>
                    {v.hasEdgeKey ? <Badge>Ativa</Badge> : <Badge variant="outline">Sem chave</Badge>}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <ListPagination
        basePath="/admin/places"
        page={page}
        pages={pages}
        params={{ q: query || undefined }}
      />
    </>
  );
}
