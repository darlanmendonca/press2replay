"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { MAX_PASSWORD, MIN_PASSWORD } from "@/lib/invite-config";
import { acceptInvite } from "@/lib/invites";

export type InviteState = { error?: string };

// Rota publica: a posse do token e a credencial. Define a senha, consome o
// convite e inicia a sessao.
export async function acceptInviteAction(
  token: string,
  _prev: InviteState,
  formData: FormData,
): Promise<InviteState> {
  const password = formData.get("password");
  const confirm = formData.get("confirm");
  if (typeof password !== "string" || password.length < MIN_PASSWORD || password.length > MAX_PASSWORD) {
    return { error: `A senha precisa de ter entre ${MIN_PASSWORD} e ${MAX_PASSWORD} caracteres.` };
  }
  if (password !== confirm) return { error: "As senhas não coincidem." };

  const email = await acceptInvite(token, password);
  if (!email) return { error: "Este link já não é válido. Peça um novo ao administrador." };

  try {
    await auth.api.signInEmail({ body: { email, password }, headers: await headers() });
  } catch {
    redirect("/login"); // senha definida, mas o login automatico falhou: entra manualmente
  }
  redirect("/admin");
}
