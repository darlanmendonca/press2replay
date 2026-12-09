import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { InboxIcon, MapPinIcon, UsersIcon } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { listActiveCodes } from "@/lib/access-codes";
import { isAdmin } from "@/lib/roles";
import { requireStaff } from "@/lib/session";
import { SPORT_LABELS, type Sport } from "@/lib/sports";
import { listVenuesForStaff } from "@/lib/staff";
import { courtPublicPath } from "@/lib/venues";
import { CourtCodeButton } from "./_components/court-code-button";

export default function AdminPage() {
  return (
    <main className="py-10">
      <h1 className="text-3xl font-extrabold">
        Painel do <span className="text-brand">clube</span>
      </h1>
      <Suspense fallback={null}>
        <AdminHome />
      </Suspense>
    </main>
  );
}

const ADMIN_SECTIONS = [
  {
    href: "/admin/places",
    title: "Places",
    description: "Places, quadras, chaves de edge e replays enviados.",
    icon: MapPinIcon,
  },
  {
    href: "/admin/contacts",
    title: "Contacts",
    description: "Pedidos enviados pelo formulário da página inicial.",
    icon: InboxIcon,
  },
  {
    href: "/admin/users",
    title: "Users",
    description: "Utilizadores do painel, papéis e acesso de cada staff aos places.",
    icon: UsersIcon,
  },
];

async function AdminHome() {
  const user = await requireStaff();
  if (!isAdmin(user)) return <StaffHome staffId={user.id} />;

  return (
    <ul className="mt-8 grid gap-4 sm:grid-cols-2">
      {ADMIN_SECTIONS.map(({ href, title, description, icon: Icon }) => (
        <li key={href}>
          <Link href={href} className="block">
            <Card className="transition-colors hover:ring-brand/60">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg font-bold">
                  <Icon className="size-5 text-brand" />
                  {title}
                </CardTitle>
                <CardDescription>{description}</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        </li>
      ))}
    </ul>
  );
}

// Painel do staff: so os places a que o admin o associou, com o endereco publico
// (o do QR) de cada quadra.
async function StaffHome({ staffId }: { staffId: string }) {
  await connection(); // a validade dos codigos de acesso depende da hora atual
  const venues = await listVenuesForStaff(staffId);
  const activeByVenue = new Map(
    await Promise.all(
      venues
        .filter((v) => v.accessCodeRequired)
        .map(async (v) => [v.id, await listActiveCodes(v.id)] as const),
    ),
  );
  if (venues.length === 0) {
    return (
      <p className="mt-2 text-muted">
        Ainda não tem places associados. Peça a um admin para lhe dar acesso.
      </p>
    );
  }
  return (
    <div className="mt-8 flex flex-col gap-10">
      {venues.map((v) => (
        <section key={v.id}>
          <h2 className="text-xl font-extrabold">{v.name}</h2>
          <p className="mt-0.5 font-mono text-xs text-muted">{v.id}</p>
          {v.courts.length === 0 ? (
            <p className="mt-4 text-sm text-muted">Este place ainda não tem quadras.</p>
          ) : (
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {v.courts.map((c) => (
                <li key={c.id}>
                  <Card className="relative h-full transition-colors hover:ring-brand/60">
                    <CardHeader>
                      <CardTitle className="text-lg font-bold">
                        <a
                          href={courtPublicPath(v.id, c)}
                          target="_blank"
                          rel="noreferrer"
                          className="after:absolute after:inset-0 after:content-[''] hover:text-brand"
                        >
                          {c.name}
                        </a>
                      </CardTitle>
                      <CardDescription className="flex flex-col gap-1">
                        <span>{SPORT_LABELS[c.sport as Sport] ?? c.sport}</span>
                        <span className={c.moments > 0 ? "text-brand" : undefined}>
                          {c.moments === 0
                            ? "Sem vídeos na sessão atual"
                            : `${c.moments} ${c.moments === 1 ? "vídeo" : "vídeos"} na sessão atual`}
                        </span>
                      </CardDescription>
                    </CardHeader>
                    {v.accessCodeRequired && (
                      <CardContent>
                        <CourtCodeButton
                          venueId={v.id}
                          courtId={c.id}
                          courtName={c.name}
                          active={(activeByVenue.get(v.id) ?? [])
                            .filter((a) => a.courtId === c.id)
                            .map((a) => ({
                              id: a.id,
                              code: a.code,
                              expiresAt: a.expiresAt.toISOString(),
                            }))}
                        />
                      </CardContent>
                    )}
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
