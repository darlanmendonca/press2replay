"use client";

import { useActionState, useRef } from "react";
import { ArrowLeftIcon, ArrowRightIcon, Trash2Icon, UploadIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MAX_SPONSORS } from "@/lib/branding-config";
import { FormError } from "../../_components/form-error";
import {
  addSponsorAction,
  moveSponsorAction,
  removeSponsorAction,
  type SponsorState,
} from "./sponsor-actions";

// Logos dos patrocinadores do place: a ordem (esquerda para a direita) e a do video.
export function SponsorsPanel({
  venueId,
  sponsors,
}: {
  venueId: string;
  sponsors: { id: string }[];
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(
    async (prev: SponsorState, formData: FormData) => {
      const result = await addSponsorAction(venueId, prev, formData);
      if (result.added) formRef.current?.reset();
      return result;
    },
    {} as SponsorState,
  );
  const full = sponsors.length >= MAX_SPONSORS;

  return (
    <div className="flex flex-col gap-4">
      {sponsors.length === 0 ? (
        <p className="text-sm text-muted">Ainda sem patrocinadores: os vídeos ficam sem logos.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {sponsors.map((s, i) => (
            <li key={s.id} className="flex flex-col gap-2 rounded-xl border border-border p-3">
              <div className="flex h-16 items-center justify-center rounded-md bg-bg">
                {/* eslint-disable-next-line @next/next/no-img-element -- miniatura de rota autenticada */}
                <img
                  src={`/api/sponsors/${s.id}`}
                  alt={`Patrocinador ${i + 1}`}
                  className="max-h-14 max-w-full object-contain"
                />
              </div>
              <div className="flex items-center justify-between">
                <div className="flex">
                  <form action={moveSponsorAction.bind(null, venueId, s.id, -1)}>
                    <Button
                      type="submit"
                      variant="ghost"
                      size="icon-sm"
                      disabled={i === 0}
                      aria-label="Mover para a esquerda"
                    >
                      <ArrowLeftIcon />
                    </Button>
                  </form>
                  <form action={moveSponsorAction.bind(null, venueId, s.id, 1)}>
                    <Button
                      type="submit"
                      variant="ghost"
                      size="icon-sm"
                      disabled={i === sponsors.length - 1}
                      aria-label="Mover para a direita"
                    >
                      <ArrowRightIcon />
                    </Button>
                  </form>
                </div>
                <form action={removeSponsorAction.bind(null, venueId, s.id)}>
                  <Button
                    type="submit"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Remover patrocinador"
                  >
                    <Trash2Icon />
                  </Button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}

      <form ref={formRef} action={action} className="flex flex-col gap-3">
        <FormError message={state.error} />
        <div className="flex flex-wrap items-center gap-2">
          <Input
            name="logo"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            required
            disabled={full || pending}
            className="max-w-xs"
            aria-label="Logo do patrocinador"
          />
          <Button type="submit" variant="outline" disabled={full || pending}>
            <UploadIcon data-icon="inline-start" />
            {pending ? "A enviar…" : "Adicionar"}
          </Button>
        </div>
        <p className="text-sm text-muted">
          PNG com fundo transparente é o ideal (também JPEG e WebP, até 1 MB). Máximo de{" "}
          {MAX_SPONSORS} logos. Aparecem no canto superior direito dos vídeos <strong>novos</strong>
          , da esquerda para a direita nesta ordem. Os replays já enviados não mudam.
        </p>
      </form>
    </div>
  );
}
