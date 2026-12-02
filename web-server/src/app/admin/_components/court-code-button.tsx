"use client";

import { useActionState, useRef } from "react";
import { KeyRoundIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ACCESS_CODE_TTL_HOURS } from "@/lib/access-config";
import { generateCodeAction, revokeCodeAction, type CodeState } from "../codes-actions";
import { FormError } from "./form-error";

export type ActiveCode = { id: string; code: string; expiresAt: string };

const timeFormat = new Intl.DateTimeFormat("pt-PT", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Lisbon",
});

// Botao "Código de acesso" de uma quadra: abre um modal para gerar o codigo (a
// ditar ao cliente depois do pagamento) e ver/revogar os que ainda valem.
export function CourtCodeButton({
  venueId,
  courtId,
  courtName,
  active,
}: {
  venueId: string;
  courtId: string;
  courtName: string;
  active: ActiveCode[];
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, action, pending] = useActionState(
    () => generateCodeAction(venueId, courtId),
    {} as CodeState,
  );

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="relative z-10" // acima do link esticado do card
        onClick={() => dialog.current?.showModal()}
      >
        <KeyRoundIcon data-icon="inline-start" />
        Código de acesso
      </Button>
      <dialog
        ref={dialog}
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        aria-label={`Código de acesso: ${courtName}`}
        className="m-auto w-[min(92vw,28rem)] rounded-xl border border-border bg-surface p-6 text-foreground backdrop:bg-black/60"
      >
        <h2 className="text-lg font-bold">Código de acesso</h2>
        <p className="mt-1 text-sm text-muted">
          {courtName}: dite o código ao cliente depois do pagamento. Vale {ACCESS_CODE_TTL_HOURS}{" "}
          horas e só desbloqueia os replays desta quadra.
        </p>

        <form action={action} className="mt-4 flex flex-col gap-3">
          <FormError message={state.error} />
          {state.code && (
            <div className="rounded-xl border border-brand/40 bg-bg p-4 text-center">
              <p className="font-mono text-5xl font-extrabold tracking-[0.25em] text-brand">
                {state.code}
              </p>
              <p className="mt-2 text-sm text-muted">
                Válido até às {timeFormat.format(new Date(state.expiresAt!))}.
              </p>
            </div>
          )}
          <div className="flex gap-2">
            <Button type="submit" disabled={pending}>
              {pending ? "A gerar…" : state.code ? "Gerar outro código" : "Gerar código"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => dialog.current?.close()}>
              Fechar
            </Button>
          </div>
        </form>

        {active.length > 0 && (
          <div className="mt-6">
            <h3 className="mb-2 text-sm font-medium">Códigos ainda válidos</h3>
            <ul className="flex flex-col divide-y divide-border rounded-xl border border-border">
              {active.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span className="font-mono text-lg font-bold tracking-widest">{c.code}</span>
                  <span className="text-sm text-muted">
                    até às {timeFormat.format(new Date(c.expiresAt))}
                  </span>
                  <form action={revokeCodeAction.bind(null, venueId, courtId, c.id)}>
                    <Button type="submit" variant="ghost" size="sm">
                      Revogar
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          </div>
        )}
      </dialog>
    </>
  );
}
