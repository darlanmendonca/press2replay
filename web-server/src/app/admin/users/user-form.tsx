"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ROLES, ROLE_LABELS, isRole, type Role } from "@/lib/roles";
import { FormCard } from "../_components/form-card";
import { FormError } from "../_components/form-error";
import { InviteLink } from "./invite-link";
import { createUserAction, updateUserAction, type UserFormState } from "./actions";

const initialState: UserFormState = {};

type UserValues = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
  role: Role;
  venueIds: string[];
};

// Criar (sem `user`) ou editar (com `user`) um utilizador do painel. Os places so
// valem para o papel staff; o admin ve todos.
export function UserForm({
  venues,
  user,
  isSelf = false,
}: {
  venues: { id: string; name: string }[];
  user?: UserValues;
  isSelf?: boolean; // a editar a si mesmo: nao pode deixar de ser admin
}) {
  const [state, formAction, pending] = useActionState(
    user ? updateUserAction.bind(null, user.id) : createUserAction,
    initialState,
  );
  const [role, setRole] = useState<Role>(user?.role ?? "staff");

  // Utilizador criado: mostra o link de convite (uma vez) em vez do formulario.
  if (!user && state.inviteUrl) {
    return (
      <div className="flex max-w-xl flex-col gap-4">
        <h2 className="text-lg font-bold">Utilizador criado</h2>
        <InviteLink url={state.inviteUrl} />
        <div>
          <Button asChild>
            <Link href="/admin/users">Ver utilizadores</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form action={formAction} autoComplete="off" className="flex max-w-2xl flex-col gap-6">
      <FormCard title="Dados" description="Quem é esta pessoa. O e-mail é o login.">
        <FieldGroup>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="firstName">Nome</FieldLabel>
              <Input
                id="firstName"
                name="firstName"
                required
                maxLength={80}
                defaultValue={user?.firstName}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="lastName">Apelido</FieldLabel>
              <Input
                id="lastName"
                name="lastName"
                required
                maxLength={80}
                defaultValue={user?.lastName}
              />
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor="email">E-mail</FieldLabel>
            <Input
              id="email"
              name="email"
              type="email"
              required
              maxLength={254}
              defaultValue={user?.email}
              disabled={Boolean(user)}
              autoCapitalize="none"
            />
            {user && (
              <FieldDescription>O e-mail é o login e não pode ser alterado.</FieldDescription>
            )}
          </Field>
          <Field>
            <FieldLabel htmlFor="phoneNumber">Telefone (opcional)</FieldLabel>
            <Input
              id="phoneNumber"
              name="phoneNumber"
              type="tel"
              maxLength={30}
              defaultValue={user?.phoneNumber}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="role">Papel</FieldLabel>
            <Select
              value={role}
              onValueChange={(value) => isRole(value) && setRole(value)}
              disabled={isSelf}
            >
              <SelectTrigger id="role" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {/* O Select desativado nao envia valor: o papel vai num campo escondido. */}
            <input type="hidden" name="role" value={role} />
            <FieldDescription>
              {isSelf
                ? "Não pode remover o seu próprio papel de admin."
                : role === "admin"
                  ? "Admin gere tudo: places, quadras, chaves de edge, contacts e utilizadores."
                  : "Staff vê apenas os places que escolher abaixo."}
            </FieldDescription>
          </Field>

          {role === "staff" && (
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-1 text-sm font-medium">Places</legend>
              {venues.length === 0 ? (
                <p className="text-sm text-muted">Ainda não há places para associar.</p>
              ) : (
                <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto rounded-xl border border-border p-3">
                  {venues.map((v) => (
                    <li key={v.id} className="flex items-center gap-2">
                      <Checkbox
                        id={`venue-${v.id}`}
                        name="venueId"
                        value={v.id}
                        defaultChecked={user?.venueIds.includes(v.id)}
                      />
                      <Label htmlFor={`venue-${v.id}`} className="flex-1 cursor-pointer">
                        {v.name} <span className="font-mono text-xs text-muted">{v.id}</span>
                      </Label>
                    </li>
                  ))}
                </ul>
              )}
            </fieldset>
          )}
        </FieldGroup>
      </FormCard>

      <FormError message={state.error} />
      <div className="flex items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "A guardar…" : user ? "Guardar" : "Criar e gerar convite"}
        </Button>
        <Button asChild variant="ghost">
          <Link href="/admin/users">Cancelar</Link>
        </Button>
      </div>
    </form>
  );
}
