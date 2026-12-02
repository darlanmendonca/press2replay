"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { track } from "@vercel/analytics";

const button =
  "rounded-full bg-brand px-4 py-2 text-sm font-bold text-bg transition-opacity hover:opacity-90";

// Botao "Baixar". Se o place exige codigo de acesso e o visitante ainda nao o deu,
// abre um modal a pedi-lo; acertando, o servidor poe um cookie e o download comeca.
export function DownloadButton({
  id,
  venueId,
  courtId,
  locked,
}: {
  id: string;
  venueId?: string;
  courtId?: string;
  locked: boolean;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const href = `/api/replays/${id}/video`;

  if (!locked || !venueId || !courtId) {
    return (
      <a href={href} download onClick={() => track("replay_download", { replayId: id })} className={button}>
        Baixar
      </a>
    );
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    const code = String(new FormData(event.currentTarget).get("code") ?? "");
    try {
      const res = await fetch("/api/replays/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ venueId, courtId, code }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(data?.error ?? "Não foi possível validar o código.");
        return;
      }
    } catch {
      setError("Sem ligação. Tente de novo.");
      return;
    } finally {
      setPending(false);
    }
    track("replay_unlock", { venueId });
    dialog.current?.close();
    // Os outros cards da pagina passam a "destravados" e o download deste comeca ja.
    router.refresh();
    const link = document.createElement("a");
    link.href = href;
    link.download = "";
    link.click();
  }

  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className={button}>
        Baixar
      </button>
      <dialog
        ref={dialog}
        onClose={() => setError(null)}
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        aria-labelledby={`unlock-${id}`}
        className="m-auto w-[min(90vw,24rem)] rounded-2xl border border-border bg-surface p-6 text-fg backdrop:bg-black/60"
      >
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div>
            <h2 id={`unlock-${id}`} className="text-lg font-extrabold">
              Código de acesso
            </h2>
            <p className="mt-1 text-sm text-muted">
              Peça o código na receção e escreva-o aqui para baixar os replays desta sessão.
            </p>
          </div>
          <input
            name="code"
            required
            maxLength={12}
            autoFocus
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            inputMode="text"
            placeholder="CODE"
            aria-label="Código de acesso"
            className="w-full rounded-lg border border-border bg-bg px-3 py-3 text-center font-mono text-2xl uppercase tracking-[0.3em] outline-none focus:border-brand"
          />
          {error && (
            <p role="alert" className="text-sm text-red-400">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              className="rounded-full px-4 py-2 text-sm font-bold text-muted hover:text-fg"
            >
              Cancelar
            </button>
            <button type="submit" disabled={pending} className={`${button} disabled:opacity-60`}>
              {pending ? "A validar…" : "Baixar"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
