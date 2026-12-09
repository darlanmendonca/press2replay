"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FRIENDLY_ID_MAX, slugify } from "@/lib/slug";
import { SPORTS, SPORT_LABELS } from "@/lib/sports";
import { FormCard } from "../../_components/form-card";
import { FormError } from "../../_components/form-error";
import { createCourtAction, updateCourtAction, type FormState } from "../actions";

const initialState: FormState = {};

// Criar (sem `court`) ou editar (com `court`) uma quadra do place. O id da quadra
// so precisa de ser unico no place e tambem nao muda (esta no QR).
export function CourtForm({
  venueId,
  court,
}: {
  venueId: string;
  court?: { id: string; name: string; sport: string; friendlyId: string | null };
}) {
  const [name, setName] = useState(court?.name ?? "");
  // O apelido acompanha o nome ate ser editado a mao. Quadra ja existente (com apelido):
  // nao muda sozinho, para nao quebrar links partilhados por engano.
  const [friendlyId, setFriendlyId] = useState(court ? (court.friendlyId ?? slugify(court.name)) : "");
  const [friendlyTouched, setFriendlyTouched] = useState(Boolean(court?.friendlyId));
  const [state, formAction, pending] = useActionState(
    court ? updateCourtAction.bind(null, venueId, court.id) : createCourtAction.bind(null, venueId),
    initialState,
  );

  return (
    <form action={formAction} autoComplete="off" className="flex max-w-2xl flex-col gap-6">
      <FormCard
        title="Dados da quadra"
        description="O QR da quadra aponta para o endereço do place e da quadra."
      >
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="id">Id</FieldLabel>
            <Input
              id="id"
              name="id"
              required
              maxLength={64}
              pattern="[A-Za-z0-9_\-]{1,64}"
              title="Letras, números, - e _"
              placeholder="1"
              defaultValue={court?.id}
              disabled={Boolean(court)}
              className="font-mono"
            />
            <FieldDescription>
              {court
                ? "O id não pode ser alterado: está no QR da quadra."
                : "Único neste place; não pode ser alterado depois."}
            </FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="name">Nome</FieldLabel>
            <Input
              id="name"
              name="name"
              required
              maxLength={120}
              placeholder="Quadra 1"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!friendlyTouched) setFriendlyId(slugify(e.target.value));
              }}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="friendlyId">Apelido na URL</FieldLabel>
            <Input
              id="friendlyId"
              name="friendlyId"
              maxLength={FRIENDLY_ID_MAX}
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              title="Minúsculas, números e - entre palavras"
              placeholder="quadra-1"
              value={friendlyId}
              onChange={(e) => {
                setFriendlyTouched(true);
                setFriendlyId(e.target.value);
              }}
              className="font-mono"
            />
            <FieldDescription>
              /replays/{venueId}/{friendlyId || "apelido"} — o mesmo conteúdo do endereço pelo id.
              {court && " Mudar o apelido deixa de funcionar nos links antigos que o usavam (o id e o QR seguem valendo)."}
            </FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="sport">Esporte padrão</FieldLabel>
            <Select name="sport" required defaultValue={court?.sport}>
              <SelectTrigger id="sport" className="w-full">
                <SelectValue placeholder="Escolha o esporte…" />
              </SelectTrigger>
              <SelectContent>
                {SPORTS.map((sport) => (
                  <SelectItem key={sport} value={sport}>
                    {SPORT_LABELS[sport]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </FieldGroup>
      </FormCard>

      <FormError message={state.error} />
      <div className="flex items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "A guardar…" : court ? "Guardar" : "Adicionar quadra"}
        </Button>
        <Button asChild variant="ghost">
          <Link href={`/admin/places/${venueId}`}>Cancelar</Link>
        </Button>
      </div>
    </form>
  );
}
