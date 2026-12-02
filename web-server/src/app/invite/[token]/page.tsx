import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { findValidInvite } from "@/lib/invites";
import { InviteForm } from "./invite-form";

// O token vai no URL: sem indexar e sem enviar o endereco como referrer.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function InvitePage({ params }: PageProps<"/invite/[token]">) {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-6">
      <Suspense fallback={<div className="h-64" />}>
        <InviteContent params={params} />
      </Suspense>
    </main>
  );
}

async function InviteContent({ params }: Pick<PageProps<"/invite/[token]">, "params">) {
  const { token } = await params;
  await connection(); // a validade do convite depende da hora atual
  const invite = await findValidInvite(token);

  if (!invite) {
    return (
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-brand">Press2Replay</p>
        <h1 className="mt-2 text-3xl font-extrabold">Link inválido</h1>
        <p className="mt-2 text-muted">
          Este convite já foi usado ou expirou. Peça um novo link ao administrador.
        </p>
        <Link href="/login" className="mt-4 inline-block text-brand hover:underline">
          Ir para o login
        </Link>
      </div>
    );
  }

  return (
    <>
      <div>
        <p className="text-sm font-bold uppercase tracking-widest text-brand">Press2Replay</p>
        <h1 className="mt-2 text-3xl font-extrabold">Olá, {invite.firstName}</h1>
        <p className="mt-1 text-muted">
          Defina a senha para entrar com <span className="text-foreground">{invite.email}</span>.
        </p>
      </div>
      <InviteForm token={token} />
    </>
  );
}
