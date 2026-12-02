"use client";

import { useActionState } from "react";
import { acceptInviteAction, type InviteState } from "./actions";

export function InviteForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(acceptInviteAction.bind(null, token), {} as InviteState);
  const input =
    "w-full rounded-lg border border-border bg-surface px-3 py-2 outline-none focus:border-brand";

  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        Nova senha
        <input
          name="password"
          type="password"
          required
          minLength={8}
          maxLength={128}
          autoComplete="new-password"
          className={input}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Repita a senha
        <input
          name="confirm"
          type="password"
          required
          minLength={8}
          maxLength={128}
          autoComplete="new-password"
          className={input}
        />
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-red-400">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-brand px-4 py-2 font-bold text-bg disabled:opacity-60"
      >
        {pending ? "A guardar…" : "Definir senha e entrar"}
      </button>
    </form>
  );
}
