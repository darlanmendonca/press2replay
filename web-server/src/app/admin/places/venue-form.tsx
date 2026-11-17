"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { FormError } from "../_components/form-error";
import { createVenueAction, updateVenueAction, type FormState } from "./actions";

const initialState: FormState = {};

// Criar (sem `venue`) ou editar (com `venue`) um place. O id nao muda depois:
// esta nos QRs impressos das quadras.
export function VenueForm({
  venue,
}: {
  venue?: {
    id: string;
    name: string;
    accessCodeRequired: boolean;
    requireDownloadPayment: boolean;
  };
}) {
  const [state, formAction, pending] = useActionState(
    venue ? updateVenueAction.bind(null, venue.id) : createVenueAction,
    initialState,
  );
  // Um modo de download por place: os dois checkboxes funcionam como opcoes exclusivas.
  const [accessCode, setAccessCode] = useState(venue?.accessCodeRequired ?? false);
  const [payment, setPayment] = useState(venue?.requireDownloadPayment ?? false);
  const cancelHref = venue ? `/admin/places/${venue.id}` : "/admin/places";

  return (
    <form action={formAction} autoComplete="off" className="max-w-xl">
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
        <Field orientation="horizontal">
          <Checkbox
            id="accessCodeRequired"
            name="accessCodeRequired"
            checked={accessCode}
            onCheckedChange={(v) => {
              setAccessCode(v === true);
              if (v === true) setPayment(false);
            }}
          />
          <div className="flex flex-col gap-1">
            <FieldLabel htmlFor="accessCodeRequired">
              Exigir código de acesso para baixar
            </FieldLabel>
            <FieldDescription>
              Os jogadores veem a lista e as pré-visualizações, mas baixar pede um código que o
              staff gera na receção (em Códigos), depois do pagamento.
            </FieldDescription>
          </div>
        </Field>
        <Field orientation="horizontal">
          <Checkbox
            id="requireDownloadPayment"
            name="requireDownloadPayment"
            checked={payment}
            onCheckedChange={(v) => {
              setPayment(v === true);
              if (v === true) setAccessCode(false);
            }}
          />
          <div className="flex flex-col gap-1">
            <FieldLabel htmlFor="requireDownloadPayment">
              Cobrar o download aos atletas (Stripe)
            </FieldLabel>
            <FieldDescription>
              O atleta paga online, por replay ou pelo pacote da quadra. Alternativa ao código de
              acesso: só um dos dois por place. Desligados, o download é grátis.
            </FieldDescription>
          </div>
        </Field>
        <FormError message={state.error} />
        <div className="flex items-center gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? "A guardar…" : venue ? "Guardar" : "Criar place"}
          </Button>
          <Button asChild variant="ghost">
            <Link href={cancelHref}>Cancelar</Link>
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}
