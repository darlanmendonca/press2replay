import { Suspense } from "react";
import { requireAdmin } from "@/lib/session";
import { PageHeader } from "../../_components/page-header";
import { VenueForm } from "../venue-form";

export default function NewVenuePage() {
  return (
    <main className="py-10">
      <PageHeader
        title="Novo place"
        description="Depois de criar, gere a chave do edge e adicione as quadras."
        back={{ href: "/admin/places", label: "Places" }}
      />
      <Suspense fallback={<p className="text-muted">A carregar…</p>}>
        <NewVenueContent />
      </Suspense>
    </main>
  );
}

async function NewVenueContent() {
  await requireAdmin(); // cada pagina confere o admin sozinha (ver src/lib/session.ts)
  return <VenueForm />;
}
