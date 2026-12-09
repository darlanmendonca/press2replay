import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PencilIcon, PlusIcon } from "lucide-react";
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
import { getEdgeHealth } from "@/lib/edge-health";
import { DOWNLOAD_MODE_LABELS, downloadModeOf } from "@/lib/download-mode";
import { requireAdmin } from "@/lib/session";
import { SPORT_LABELS, type Sport } from "@/lib/sports";
import { ID_PATTERN } from "@/lib/storage";
import { listSponsors } from "@/lib/sponsors";
import { courtPublicPath, getVenue, listCourts } from "@/lib/venues";
import { PageHeader } from "../../_components/page-header";
import { AutoRefresh } from "./auto-refresh";
import { EdgeKeyPanel } from "./edge-key-panel";
import { HealthPanel } from "./health-panel";
import { SponsorsPanel } from "./sponsors-panel";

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

  const mode = downloadModeOf(venue);
  const [courts, sponsors, health] = await Promise.all([
    listCourts(venueId),
    listSponsors(venueId),
    getEdgeHealth(venueId),
  ]);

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
          <Badge variant={mode === "free" ? "outline" : "default"}>
            {DOWNLOAD_MODE_LABELS[mode]}
          </Badge>
        </p>

        <Card>
          <CardHeader>
            <CardTitle>Estado do local</CardTitle>
            <CardDescription>
              Edge e câmeras, segundo o último heartbeat (atualiza sozinho a cada 15 s).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <HealthPanel
              health={health}
              courts={courts.map((c) => ({ id: c.id, name: c.name }))}
            />
            <AutoRefresh seconds={15} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Patrocínios</CardTitle>
            <CardDescription>
              Logos queimados no canto superior direito dos vídeos novos deste place.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <SponsorsPanel venueId={venue.id} sponsors={sponsors.map((s) => ({ id: s.id }))} />
          </CardContent>
        </Card>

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
                  <TableHead>Esporte</TableHead>
                  <TableHead>Endereço público</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {courts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="py-8 text-center text-muted">
                      Este place ainda não tem quadras.
                    </TableCell>
                  </TableRow>
                ) : (
                  courts.map((c) => {
                    const publicPath = courtPublicPath(venue.id, c);
                    return (
                      <TableRow key={c.id} className="relative cursor-pointer">
                        <TableCell className="font-medium">
                          {/* Link esticado: o clique em qualquer celula abre a edicao da quadra. */}
                          <Link
                            href={`/admin/places/${venue.id}/courts/${c.id}/edit`}
                            className="after:absolute after:inset-0 after:content-[''] hover:text-brand"
                          >
                            {c.name}
                          </Link>
                        </TableCell>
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
                            className="relative z-10 font-mono text-xs text-brand hover:underline"
                          >
                            {publicPath}
                          </a>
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
    </>
  );
}
