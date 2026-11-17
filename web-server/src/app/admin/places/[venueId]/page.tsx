import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { PencilIcon, PlusIcon } from "lucide-react";
import { MomentCard } from "@/components/moment-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { groupMoments, momentCardProps } from "@/lib/moments";
import { REPLAY_TTL_MINUTES } from "@/lib/replays";
import { requireAdmin } from "@/lib/session";
import { SPORT_LABELS, type Sport } from "@/lib/sports";
import { ID_PATTERN } from "@/lib/storage";
import { getVenue, listCourts, listVenueReplays } from "@/lib/venues";
import { PageHeader } from "../../_components/page-header";
import { EdgeKeyPanel } from "./edge-key-panel";

export default function VenuePage({ params }: PageProps<"/admin/places/[venueId]">) {
  return (
    <main className="py-10">
      <Suspense fallback={<p className="text-muted">A carregar…</p>}>
        <VenueContent params={params} />
      </Suspense>
    </main>
  );
}

const dateFormat = new Intl.DateTimeFormat("pt-PT", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Europe/Lisbon",
});

async function VenueContent({ params }: Pick<PageProps<"/admin/places/[venueId]">, "params">) {
  await requireAdmin(); // cada pagina confere o admin sozinha (ver src/lib/session.ts)
  const { venueId } = await params;
  if (!ID_PATTERN.test(venueId)) notFound();
  const venue = await getVenue(venueId);
  if (!venue) notFound();

  await connection(); // a lista de replays depende da hora atual (janela de expiracao)
  const [courts, replays] = await Promise.all([listCourts(venueId), listVenueReplays(venueId)]);

  // Momentos (um aperto do botao, com um replay por camera) por quadra, na ordem
  // das quadras.
  const byCourt = courts
    .map((c) => ({ court: c, items: groupMoments(replays.filter((r) => r.courtId === c.id)) }))
    .filter((g) => g.items.length > 0);

  return (
    <>
      <PageHeader
        title={venue.name}
        description={<span className="font-mono text-sm">{venue.id}</span>}
        back={{ href: "/admin/places", label: "Places" }}
      >
        <Button asChild variant="outline">
          <Link href={`/admin/places/${venue.id}/edit`}>
            <PencilIcon data-icon="inline-start" />
            Editar place
          </Link>
        </Button>
      </PageHeader>

      <div className="flex flex-col gap-6">
        <p className="text-sm text-muted">
          Download:{" "}
          <Badge
            variant={
              venue.accessCodeRequired || venue.requireDownloadPayment ? "default" : "outline"
            }
          >
            {venue.accessCodeRequired
              ? "Código de acesso"
              : venue.requireDownloadPayment
                ? "Pagamento online"
                : "Grátis"}
          </Badge>
        </p>

        <Card>
          <CardHeader>
            <CardTitle>Chave do edge</CardTitle>
            <CardDescription>
              O edge do Raspberry usa esta chave para enviar os replays deste place.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <EdgeKeyPanel
              venueId={venue.id}
              hasKey={Boolean(venue.edgeKeyHash)}
              createdAt={venue.edgeKeyCreatedAt ? dateFormat.format(venue.edgeKeyCreatedAt) : null}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Quadras</CardTitle>
            <CardDescription>
              O QR de cada quadra aponta para o endereço mostrado. O id da quadra só precisa de ser
              único neste place e não pode ser alterado.
            </CardDescription>
            <CardAction>
              <Button asChild size="sm">
                <Link href={`/admin/places/${venue.id}/courts/new`}>
                  <PlusIcon data-icon="inline-start" />
                  Nova quadra
                </Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Id</TableHead>
                  <TableHead>Esporte</TableHead>
                  <TableHead>Endereço público</TableHead>
                  <TableHead className="text-right">
                    <span className="sr-only">Ações</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {courts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-muted">
                      Este place ainda não tem quadras.
                    </TableCell>
                  </TableRow>
                ) : (
                  courts.map((c) => {
                    const publicPath = `/replays/${venue.id}/${c.id}`;
                    return (
                      <TableRow key={c.id}>
                        <TableCell className="font-medium">{c.name}</TableCell>
                        <TableCell className="font-mono text-xs text-muted">{c.id}</TableCell>
                        <TableCell>
                          <Badge variant="outline">
                            {SPORT_LABELS[c.sport as Sport] ?? c.sport}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <a
                            href={publicPath}
                            target="_blank"
                            rel="noreferrer"
                            className="font-mono text-xs text-brand hover:underline"
                          >
                            {publicPath}
                          </a>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button asChild variant="ghost" size="sm">
                            <Link href={`/admin/places/${venue.id}/courts/${c.id}/edit`}>
                              Editar
                            </Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <section className="mt-10">
        <h2 className="text-xl font-extrabold">Replays</h2>
        <p className="mb-6 mt-1 text-sm text-muted">
          Os replays deste place ainda disponíveis (últimas {REPLAY_TTL_MINUTES / 60} horas).
        </p>
        {byCourt.length === 0 ? (
          <p className="rounded-xl border border-border bg-surface p-6 text-center text-muted">
            Nenhum replay disponível neste momento.
          </p>
        ) : (
          byCourt.map(({ court, items }) => (
            <div key={court.id} className="mb-8">
              <h3 className="mb-3 font-bold">
                {court.name}{" "}
                <span className="font-normal text-muted">
                  · {items.length} {items.length === 1 ? "replay" : "replays"}
                </span>
              </h3>
              <ul className="grid gap-6 sm:grid-cols-2">
                {items.map((moment) => (
                  <li key={moment.id}>
                    <MomentCard {...momentCardProps(moment)} />
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>
    </>
  );
}
