"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { FormError } from "../_components/form-error";
import { createInviteLinkAction, type UserFormState } from "./actions";
import { InviteLink } from "./invite-link";

// Na edicao: estado da senha e botao para gerar um novo link de convite.
export function InvitePanel({ userId, hasPassword }: { userId: string; hasPassword: boolean }) {
  const [state, action, pending] = useActionState(
    () => createInviteLinkAction(userId),
    {} as UserFormState,
  );

  return (
    <section className="mt-10 max-w-xl border-t border-border pt-6">
      <h2 className="text-lg font-bold">Acesso</h2>
      <p className="mb-4 mt-1 text-sm text-muted">
        {hasPassword
          ? "Esta pessoa já definiu a senha. Gere um link se ela a esqueceu: ao abri-lo define uma nova."
          : "Convite pendente: esta pessoa ainda não definiu a senha e não consegue entrar."}
      </p>
      <form action={action} className="flex flex-col gap-3">
        <FormError message={state.error} />
        {state.inviteUrl && <InviteLink url={state.inviteUrl} />}
        <div>
          <Button type="submit" variant="outline" disabled={pending}>
            {pending ? "A gerar…" : state.inviteUrl ? "Gerar outro link" : "Gerar link de convite"}
          </Button>
        </div>
      </form>
    </section>
  );
}
