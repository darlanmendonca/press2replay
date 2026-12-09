import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/session";
import { ID_PATTERN } from "@/lib/storage";
import { getCourt, getVenue } from "@/lib/venues";
import { PageHeader } from "../../../../../_components/page-header";
import { CourtForm } from "../../../court-form";

export default function EditCourtPage({
  params,
}: PageProps<"/admin/places/[venueId]/courts/[courtId]/edit">) {
  return (
    <main className="py-10">
      <Suspense fallback={<p className="text-muted">A carregar…</p>}>
        <EditCourtContent params={params} />
      </Suspense>
    </main>
  );
}

async function EditCourtContent({
  params,
}: Pick<PageProps<"/admin/places/[venueId]/courts/[courtId]/edit">, "params">) {
  await requireAdmin(); // cada pagina confere o admin sozinha (ver src/lib/session.ts)
  const { venueId, courtId } = await params;
  if (!ID_PATTERN.test(venueId) || !ID_PATTERN.test(courtId)) notFound();
  const [venue, court] = await Promise.all([getVenue(venueId), getCourt(venueId, courtId)]);
  if (!venue || !court) notFound();

  return (
    <>
      <PageHeader
        title="Editar quadra"
        description={<span className="font-mono text-sm">{court.id}</span>}
        back={{ href: `/admin/places/${venue.id}`, label: venue.name }}
      />
      <CourtForm venueId={venue.id} court={{ id: court.id, name: court.name, sport: court.sport, friendlyId: court.friendlyId }} />
    </>
  );
}
