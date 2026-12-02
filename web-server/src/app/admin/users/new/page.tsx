import { Suspense } from "react";
import { requireAdmin } from "@/lib/session";
import { listVenueOptions } from "@/lib/staff";
import { PageHeader } from "../../_components/page-header";
import { UserForm } from "../user-form";

export default function NewUserPage() {
  return (
    <main className="py-10">
      <PageHeader
        title="Novo utilizador"
        description="Escolha o papel e, para staff, os places a que terá acesso."
        back={{ href: "/admin/users", label: "Users" }}
      />
      <Suspense fallback={<p className="text-muted">A carregar…</p>}>
        <NewUserContent />
      </Suspense>
    </main>
  );
}

async function NewUserContent() {
  await requireAdmin(); // cada pagina confere o admin sozinha (ver src/lib/session.ts)
  const venues = await listVenueOptions();
  return <UserForm venues={venues} />;
}
