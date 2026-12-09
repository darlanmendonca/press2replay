import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { REPLAY_TTL_MINUTES } from "@/lib/replays";
import { ID_PATTERN } from "@/lib/storage";
import { countVenueMomentsByCourt, courtPublicPath, getVenue, listCourts } from "@/lib/venues";

// /replays/{venueId}: porta de entrada de um local. Lista as quadras em cards e cada
// um leva aos replays da quadra (/replays/{venueId}/{courtId}, o mesmo destino do QR
// do botao). Publica, como a pagina da quadra: so le o que o publico ja pode ver.
export default function ClubPage({ params }: PageProps<"/replays/[venueId]">) {
  return (
    <main className="mx-auto min-h-screen max-w-3xl px-6 py-8">
      <p className="text-sm font-extrabold">
        press2<span className="text-brand">replay</span>
      </p>
      <Suspense fallback={<p className="mt-8 text-muted">A carregar…</p>}>
        <ClubCourts params={params} />
      </Suspense>
    </main>
  );
}

async function ClubCourts({ params }: Pick<PageProps<"/replays/[venueId]">, "params">) {
  const { venueId } = await params;
  if (!ID_PATTERN.test(venueId)) notFound();

  // Local desconhecido (ou digitado errado): 404.
  const venue = await getVenue(venueId);
  if (!venue) notFound();

  await connection(); // a contagem depende da hora atual (janela de expiracao): sempre dinamico
  const [courts, momentsByCourt] = await Promise.all([
    listCourts(venueId),
    countVenueMomentsByCourt(venueId),
  ]);

  return (
    <>
      <h1 className="mt-6 text-3xl font-extrabold">{venue.name}</h1>
      <p className="mt-2 text-sm text-muted">
        Escolha a quadra para ver os replays. Ficam disponíveis durante{" "}
        {REPLAY_TTL_MINUTES / 60} horas.
      </p>

      {courts.length === 0 ? (
        <p className="mt-10 rounded-2xl border border-border bg-surface p-6 text-center text-muted">
          Este clube ainda não tem quadras.
        </p>
      ) : (
        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {courts.map((court) => {
            const moments = momentsByCourt.get(court.id) ?? 0;
            return (
              <li key={court.id}>
                <Link
                  href={courtPublicPath(venueId, court)}
                  className="group block h-full rounded-2xl border border-border bg-surface p-5 transition-colors hover:border-brand focus-visible:border-brand focus-visible:outline-none"
                >
                  <span className="inline-block rounded-full border border-brand px-3 py-1 text-xs font-bold text-brand first-letter:uppercase">
                    {court.sport}
                  </span>
                  <h2 className="mt-3 text-xl font-extrabold">{court.name}</h2>
                  <p className="mt-1 text-sm text-muted">
                    {moments === 0
                      ? "Sem replays por agora"
                      : moments === 1
                        ? "1 replay disponível"
                        : `${moments} replays disponíveis`}
                  </p>
                  <p className="mt-4 text-sm font-bold text-brand">
                    Ver replays{" "}
                    <span aria-hidden className="inline-block transition-transform group-hover:translate-x-1">
                      →
                    </span>
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
