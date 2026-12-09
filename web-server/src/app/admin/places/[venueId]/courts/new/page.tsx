import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/session";
import { ID_PATTERN } from "@/lib/storage";
import { getVenue } from "@/lib/venues";
import { PageHeader } from "../../../../_components/page-header";
import { CourtForm } from "../../court-form";

export default function NewCourtPage({
  params,
}: PageProps<"/admin/places/[venueId]/courts/new">) {
  return (
    <main className="py-10">
      <Suspense fallback={<p className="text-muted">A carregar…</p>}>
        <NewCourtContent params={params} />
      </Suspense>
    </main>
  );
}

async function NewCourtContent({
  params,
}: Pick<PageProps<"/admin/places/[venueId]/courts/new">, "params">) {
  await requireAdmin(); // cada pagina confere o admin sozinha (ver src/lib/session.ts)
  const { venueId } = await params;
  if (!ID_PATTERN.test(venueId)) notFound();
  const venue = await getVenue(venueId);
  if (!venue) notFound();

  return (
    <>
      <PageHeader
        title="Nova quadra"
        description={`Em ${venue.name}. O QR da quadra aponta para /replays/${venue.id}/<id>; o apelido é um segundo endereço, mais legível.`}
        back={{ href: `/admin/places/${venue.id}`, label: venue.name }}
      />
      <CourtForm venueId={venue.id} />
    </>
  );
}
