import { notFound } from "next/navigation";
import { Suspense } from "react";
import { usersWithoutPassword } from "@/lib/invites";
import { requireAdmin } from "@/lib/session";
import { UUID_PATTERN, getStaffMember, listVenueOptions } from "@/lib/staff";
import { PageHeader } from "../../../_components/page-header";
import { InvitePanel } from "../../invite-panel";
import { UserForm } from "../../user-form";

export default function EditUserPage({ params }: PageProps<"/admin/users/[userId]/edit">) {
  return (
    <main className="py-10">
      <Suspense fallback={<p className="text-muted">A carregar…</p>}>
        <EditUserContent params={params} />
      </Suspense>
    </main>
  );
}

async function EditUserContent({ params }: Pick<PageProps<"/admin/users/[userId]/edit">, "params">) {
  const admin = await requireAdmin(); // cada pagina confere o admin sozinha (ver src/lib/session.ts)
  const { userId } = await params;
  if (!UUID_PATTERN.test(userId)) notFound();
  const [member, venues] = await Promise.all([getStaffMember(userId), listVenueOptions()]);
  if (!member) notFound();
  const pendingInvite = (await usersWithoutPassword([member.id])).has(member.id);

  return (
    <>
      <PageHeader
        title={`${member.firstName} ${member.lastName}`}
        description={member.email}
        back={{ href: "/admin/users", label: "Users" }}
      />
      <UserForm
        venues={venues}
        isSelf={member.id === admin.id}
        user={{
          id: member.id,
          firstName: member.firstName,
          lastName: member.lastName,
          email: member.email,
          phoneNumber: member.phoneNumber,
          role: member.role,
          venueIds: member.venueIds,
        }}
      />
      <InvitePanel userId={member.id} hasPassword={!pendingInvite} />
    </>
  );
}
