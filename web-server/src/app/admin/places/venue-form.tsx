"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { DOWNLOAD_MODES, isDownloadMode, type DownloadMode } from "@/lib/download-mode";
import { FormCard } from "../_components/form-card";
import { FormError } from "../_components/form-error";
import { createVenueAction, updateVenueAction, type FormState } from "./actions";

const initialState: FormState = {};

const MODE_OPTIONS: Record<DownloadMode, { label: string; description: string }> = {
  free: {
    label: "Free download",
    description: "Qualquer pessoa com o link da quadra baixa os replays, sem pagar nem código.",
  },
  code: {
    label: "Access code",
    description:
      "Ver a lista e as pré-visualizações é livre; baixar pede um código que o staff gera na receção, depois do pagamento.",
  },
  payment: {
    label: "Online payment",
    description: "O atleta paga online (Stripe), por replay ou pelo pacote da quadra, para baixar.",
  },
};

// Criar (sem `venue`) ou editar (com `venue`) um place. O id nao muda depois:
// esta nos QRs impressos das quadras.
export function VenueForm({
  venue,
}: {
  venue?: { id: string; name: string; downloadMode: DownloadMode };
}) {
  const [state, formAction, pending] = useActionState(
    venue ? updateVenueAction.bind(null, venue.id) : createVenueAction,
    initialState,
  );
  const [mode, setMode] = useState<DownloadMode>(venue?.downloadMode ?? "free");
  const cancelHref = venue ? `/admin/places/${venue.id}` : "/admin/places";

  return (
    <form action={formAction} autoComplete="off" className="flex max-w-2xl flex-col gap-6">
      <FormCard
        title="Dados do place"
        description="Como o place aparece no painel e nos QRs das quadras."
      >
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="name">Nome</FieldLabel>
            <Input
              id="name"
              name="name"
              required
              maxLength={120}
              placeholder="Arena Central"
              defaultValue={venue?.name}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="id">Id</FieldLabel>
            <Input
              id="id"
              name="id"
              required
              maxLength={64}
              pattern="[A-Za-z0-9_\-]{1,64}"
              title="Letras, números, - e _"
              placeholder="arena-central"
              defaultValue={venue?.id}
              disabled={Boolean(venue)}
              className="font-mono"
            />
            <FieldDescription>
              {venue
                ? "O id não pode ser alterado: está nos QRs impressos das quadras."
                : "Vai na URL e no QR; não pode ser alterado depois."}
            </FieldDescription>
          </Field>
        </FieldGroup>
      </FormCard>

      <FormCard
        title="Download dos replays"
        description="Como os jogadores baixam os vídeos. Ver a lista e as pré-visualizações é sempre livre."
      >
        <fieldset className="flex flex-col gap-3">
          <legend className="sr-only">Download dos replays</legend>
          <input type="hidden" name="downloadMode" value={mode} />
          <RadioGroup
            value={mode}
            onValueChange={(value) => isDownloadMode(value) && setMode(value)}
            aria-label="Download dos replays"
          >
            {DOWNLOAD_MODES.map((m) => (
              <Label
                key={m}
                htmlFor={`mode-${m}`}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-xl border p-4 font-normal transition-colors",
                  mode === m
                    ? "border-brand bg-brand/5 ring-1 ring-brand"
                    : "border-border hover:border-brand/50",
                )}
              >
                <RadioGroupItem value={m} id={`mode-${m}`} className="mt-0.5" />
                <span className="flex flex-col gap-1">
                  <span className="text-sm font-bold">{MODE_OPTIONS[m].label}</span>
                  <span className="text-sm text-muted">{MODE_OPTIONS[m].description}</span>
                </span>
              </Label>
            ))}
          </RadioGroup>
        </fieldset>
      </FormCard>

      <FormError message={state.error} />
      <div className="flex items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "A guardar…" : venue ? "Guardar" : "Criar place"}
        </Button>
        <Button asChild variant="ghost">
          <Link href={cancelHref}>Cancelar</Link>
        </Button>
      </div>
    </form>
  );
}
