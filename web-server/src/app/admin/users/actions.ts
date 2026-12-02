"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { venueStaff } from "@/db/schema";
import { auth } from "@/lib/auth";
import { createInvite } from "@/lib/invites";
import { isRole } from "@/lib/roles";
import { requireAdmin } from "@/lib/session";
import { UUID_PATTERN, existingVenueIds, setStaffVenues } from "@/lib/staff";
import { ID_PATTERN } from "@/lib/storage";

// Estado devolvido ao useActionState dos formularios.
// `inviteUrl`: link de convite recem-gerado (aparece uma vez, so o admin o ve).
export type UserFormState = { error?: string; inviteUrl?: string };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function field(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

// O driver pode lancar o erro do Postgres direto ou embrulhado (`cause`).
function isUniqueViolation(err: unknown) {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
}

// Campos comuns a "novo" e "editar". Tudo vem do cliente: valida aqui.
function parseCommon(formData: FormData) {
  const firstName = field(formData, "firstName");
  const lastName = field(formData, "lastName");
  const phoneNumber = field(formData, "phoneNumber");
  const role = field(formData, "role");
  const venueIds = [
    ...new Set(
      formData
        .getAll("venueId")
        .filter((v): v is string => typeof v === "string" && ID_PATTERN.test(v)),
    ),
  ];

  if (!firstName || firstName.length > 80) return { error: "Indique o nome (até 80 caracteres)." } as const;
  if (!lastName || lastName.length > 80) return { error: "Indique o apelido (até 80 caracteres)." } as const;
  if (phoneNumber.length > 30) return { error: "Telefone demasiado longo (até 30 caracteres)." } as const;
  if (!isRole(role)) return { error: "Escolha o papel." } as const;
  return { firstName, lastName, phoneNumber, role, venueIds } as const;
}

// Link de convite para a origem por onde o admin esta a aceder (o deploy responde
// em varios dominios).
async function inviteUrlFor(token: string) {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}/invite/${token}`;
}

// Toda action confere o admin ela mesma: o guard do layout nao protege chamadas
// diretas a uma Server Action (ver src/lib/session.ts).

export async function createUserAction(
  _prev: UserFormState,
  formData: FormData,
): Promise<UserFormState> {
  await requireAdmin();
  const common = parseCommon(formData);
  if ("error" in common) return { error: common.error };

  const email = field(formData, "email").toLowerCase();
  if (!EMAIL_PATTERN.test(email) || email.length > 254) return { error: "E-mail inválido." };

  const [existing] = await db.select({ id: venueStaff.id }).from(venueStaff).where(eq(venueStaff.email, email));
  if (existing) return { error: "Já existe um utilizador com esse e-mail." };

  let userId: string;
  try {
    // Usa o internalAdapter (o cadastro publico esta desligado) e o hash de senha do Better Auth.
    const ctx = await auth.$context;
    const user = await ctx.internalAdapter.createUser(
      {
        email,
        name: common.firstName,
        lastName: common.lastName,
        phoneNumber: common.phoneNumber,
        role: common.role,
        emailVerified: true,
      },
      { method: "admin" },
    );
    // Sem senha: a pessoa define a sua pelo link de convite.
    userId = user.id;
  } catch (err) {
    if (isUniqueViolation(err)) return { error: "Já existe um utilizador com esse e-mail." };
    throw err;
  }

  if (common.role === "staff") await setStaffVenues(userId, await existingVenueIds(common.venueIds));
  revalidatePath("/admin/users");
  return { inviteUrl: await inviteUrlFor(await createInvite(userId)) };
}

// Novo link de convite (convites anteriores deixam de valer). Serve tambem para quem
// esqueceu a senha: aceitar o convite define uma senha nova.
export async function createInviteLinkAction(userId: string): Promise<UserFormState> {
  await requireAdmin();
  if (!UUID_PATTERN.test(userId)) return { error: "Utilizador não encontrado." };
  const [member] = await db.select({ id: venueStaff.id }).from(venueStaff).where(eq(venueStaff.id, userId));
  if (!member) return { error: "Utilizador não encontrado." };
  return { inviteUrl: await inviteUrlFor(await createInvite(userId)) };
}

export async function updateUserAction(
  userId: string,
  _prev: UserFormState,
  formData: FormData,
): Promise<UserFormState> {
  const admin = await requireAdmin();
  if (!UUID_PATTERN.test(userId)) return { error: "Utilizador não encontrado." };
  const common = parseCommon(formData);
  if ("error" in common) return { error: common.error };

  // Evita o admin se trancar fora: quem edita a si mesmo continua admin.
  if (userId === admin.id && common.role !== "admin") {
    return { error: "Não pode remover o seu próprio papel de admin." };
  }

  const updated = await db
    .update(venueStaff)
    .set({
      firstName: common.firstName,
      lastName: common.lastName,
      phoneNumber: common.phoneNumber,
      role: common.role,
    })
    .where(eq(venueStaff.id, userId))
    .returning({ id: venueStaff.id });
  if (updated.length === 0) return { error: "Utilizador não encontrado." };

  // Admin ve todos os places: a lista so vale para staff (e nao a apagamos ao promover,
  // para voltar a valer se o papel for revertido).
  if (common.role === "staff") await setStaffVenues(userId, await existingVenueIds(common.venueIds));

  revalidatePath("/admin/users");
  redirect("/admin/users");
}
