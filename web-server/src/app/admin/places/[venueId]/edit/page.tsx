import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/session";
import { ID_PATTERN } from "@/lib/storage";
import { getVenue } from "@/lib/venues";
import { PageHeader } from "../../../_components/page-header";
import { VenueForm } from "../../venue-form";

export default function EditVenuePage({ params }: PageProps<"/admin/places/[venueId]/edit">) {
  return (
    <main className="py-10">
      <Suspense fallback={<p className="text-muted">A carregar…</p>}>
        <EditVenueContent params={params} />
      </Suspense>
    </main>
  );
}

async function EditVenueContent({
  params,
}: Pick<PageProps<"/admin/places/[venueId]/edit">, "params">) {
  await requireAdmin(); // cada pagina confere o admin sozinha (ver src/lib/session.ts)
  const { venueId } = await params;
  if (!ID_PATTERN.test(venueId)) notFound();
  const venue = await getVenue(venueId);
  if (!venue) notFound();

  return (
    <>
      <PageHeader
        title="Editar place"
        description={<span className="font-mono text-sm">{venue.id}</span>}
        back={{ href: `/admin/places/${venue.id}`, label: venue.name }}
      />
      <VenueForm
        venue={{
          id: venue.id,
          name: venue.name,
          accessCodeRequired: venue.accessCodeRequired,
          requireDownloadPayment: venue.requireDownloadPayment,
        }}
      />
    </>
  );
}
