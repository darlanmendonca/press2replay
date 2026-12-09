import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { CheckoutBanner } from "@/components/checkout-banner";
import { MomentCard } from "@/components/moment-card";
import { TrackOnMount } from "@/components/track-on-mount";
import { getMyPurchases } from "@/lib/access";
import { canDownload } from "@/lib/access-session";
import { purchaseCovers } from "@/lib/purchases";
import { groupMoments, momentCardProps } from "@/lib/moments";
import { listRecentReplays, REPLAY_TTL_MINUTES } from "@/lib/replays";
import { ID_PATTERN } from "@/lib/storage";
import { courtPublicPath, getCourtByRef, getVenue } from "@/lib/venues";

// /replays/{venueId}/{courtId ou friendlyId}: destino do QR fixo do botao da quadra. Publica
// (o jogador chega pelo telemovel, sem login) e so le replays desta quadra,
// dentro do TTL.
export default function CourtPage({ params, searchParams }: PageProps<"/replays/[venueId]/[courtId]">) {
  return (
    <main className="mx-auto min-h-screen max-w-3xl px-6 py-8">
      <p className="text-sm font-extrabold">
        press2<span className="text-brand">replay</span>
      </p>
      <Suspense fallback={<p className="mt-8 text-muted">A carregar…</p>}>
        <CourtReplays params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function CourtReplays({
  params,
  searchParams,
}: Pick<PageProps<"/replays/[venueId]/[courtId]">, "params" | "searchParams">) {
  const { venueId, courtId: courtRef } = await params;
  if (!ID_PATTERN.test(venueId) || !ID_PATTERN.test(courtRef)) notFound();

  // A URL traz o id OU o friendlyId da quadra. Local/quadra desconhecidos (ou
  // digitados errado no QR): 404. Dai em diante tudo usa o id real.
  const court = await getCourtByRef(venueId, courtRef);
  if (!court) notFound();
  const courtId = court.id;

  // A quadra tem apelido e a URL veio pelo id (o QR impresso): leva para o endereco
  // com apelido, que e o que se partilha. A query segue junto (o retorno do Stripe
  // traz ?checkout=...&session_id=...). Temporario (307): o apelido pode mudar.
  if (court.friendlyId && courtRef !== court.friendlyId) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(await searchParams)) {
      for (const v of Array.isArray(value) ? value : value === undefined ? [] : [value]) query.append(key, v);
    }
    const qs = query.size > 0 ? `?${query}` : "";
    redirect(`${courtPublicPath(venueId, court)}${qs}`);
  }

  await connection(); // depende da hora atual (janela de expiracao): sempre dinamico
  const [replays, venue] = await Promise.all([
    listRecentReplays(venueId, courtId),
    getVenue(venueId),
  ]);
  const moments = groupMoments(replays);

  // Cobranca: quais replays este dispositivo ja comprou (cookie de acesso).
  const payment = venue?.requireDownloadPayment
    ? { venueId, courtId, replayCount: replays.length }
    : undefined;
  const purchases = payment ? await getMyPurchases() : [];
  const unlockedIds = replays.filter((r) => purchases.some((p) => purchaseCovers(p, r))).map((r) => r.id);

  // Codigo de acesso: place que o exige e visitante ainda sem ele (exclusivo da cobranca).
  const locked = Boolean(venue?.accessCodeRequired) && !(await canDownload(venueId, courtId));

  return (
    <>
      <TrackOnMount
        event="replays_page_open"
        properties={{ venueId, courtId, sport: court.sport, replays: replays.length }}
      />
      <CheckoutBanner />
      <h1 className="mt-6 text-3xl font-extrabold">Replays</h1>
      <ul className="mt-3 flex flex-wrap gap-2">
        {[court.sport, court.name].map((label, i) => (
          <li
            key={i}
            // 1.a etiqueta = esporte (guardado em minusculas): so ele leva a 1.a letra maiuscula.
            className={`rounded-full border border-brand px-3 py-1 text-xs font-bold text-brand ${
              i === 0 ? "first-letter:uppercase" : ""
            }`}
          >
            {label}
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-muted">
        Os replays ficam disponíveis durante {REPLAY_TTL_MINUTES / 60} horas.
      </p>
      {locked && (
        <p className="mt-2 text-sm text-muted">
          Para baixar um replay precisa do código de acesso: peça-o na receção.
        </p>
      )}

      {replays.length === 0 ? (
        <p className="mt-10 rounded-2xl border border-border bg-surface p-6 text-center text-muted">
          Ainda não há replays nas últimas {REPLAY_TTL_MINUTES / 60} horas. Carregue no botão
          da quadra depois de um grande lance!
        </p>
      ) : (
        <ul className="mt-8 grid gap-6 sm:grid-cols-2">
          {moments.map((moment) => (
            <li key={moment.id}>
              <MomentCard
                {...momentCardProps(moment)}
                venueId={venueId}
                courtId={courtId}
                locked={locked}
                payment={payment}
                unlockedIds={unlockedIds}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
