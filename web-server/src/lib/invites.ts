import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { account, session, staffInvite, venueStaff } from "@/db/schema";
import { auth } from "@/lib/auth";

// Convite por link (sem email): o admin gera, copia e envia como preferir. O token
// tem 256 bits e so o sha256 vai para o banco; o link em claro aparece uma vez.
import { INVITE_TTL_DAYS } from "@/lib/invite-config";

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

// Cria um convite novo (e invalida os anteriores ainda nao usados desse utilizador).
export async function createInvite(staffId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000);
  await db.transaction(async (tx) => {
    await tx.delete(staffInvite).where(and(eq(staffInvite.staffId, staffId), isNull(staffInvite.usedAt)));
    await tx.insert(staffInvite).values({ staffId, tokenHash: hashToken(token), expiresAt });
  });
  return token;
}

// Convite valido (existe, nao usado, nao expirado) com os dados de quem o recebe.
export async function findValidInvite(token: string) {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  const [row] = await db
    .select({
      id: staffInvite.id,
      staffId: staffInvite.staffId,
      firstName: venueStaff.firstName,
      email: venueStaff.email,
    })
    .from(staffInvite)
    .innerJoin(venueStaff, eq(venueStaff.id, staffInvite.staffId))
    .where(
      and(
        eq(staffInvite.tokenHash, hashToken(token)),
        isNull(staffInvite.usedAt),
        gt(staffInvite.expiresAt, new Date()),
      ),
    )
    .limit(1);
  return row ?? null;
}

// Consome o convite e define a senha. O "usar" e atomico (so um pedido ganha).
// Devolve o e-mail para o login automatico, ou null se o link ja nao vale.
export async function acceptInvite(token: string, password: string) {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  const [claimed] = await db
    .update(staffInvite)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(staffInvite.tokenHash, hashToken(token)),
        isNull(staffInvite.usedAt),
        gt(staffInvite.expiresAt, new Date()),
      ),
    )
    .returning({ id: staffInvite.id, staffId: staffInvite.staffId });
  if (!claimed) return null;

  try {
    const ctx = await auth.$context;
    const hash = await ctx.password.hash(password);
    const [existing] = await db
      .select({ id: account.id })
      .from(account)
      .where(and(eq(account.userId, claimed.staffId), eq(account.providerId, "credential")))
      .limit(1);
    if (existing) await ctx.internalAdapter.updatePassword(claimed.staffId, hash);
    else {
      await ctx.internalAdapter.linkAccount({
        userId: claimed.staffId,
        providerId: "credential",
        accountId: claimed.staffId,
        password: hash,
      });
    }
    await db.delete(session).where(eq(session.userId, claimed.staffId)); // sessoes antigas deixam de valer
    const [user] = await db
      .select({ email: venueStaff.email })
      .from(venueStaff)
      .where(eq(venueStaff.id, claimed.staffId));
    return user?.email ?? null;
  } catch (err) {
    // Falhou a meio: devolve o convite para o link voltar a servir.
    await db.update(staffInvite).set({ usedAt: null }).where(eq(staffInvite.id, claimed.id));
    throw err;
  }
}

// Quais destes utilizadores ainda nao tem senha (convite pendente).
export async function usersWithoutPassword(staffIds: string[]) {
  if (staffIds.length === 0) return new Set<string>();
  const rows = await db
    .select({ userId: account.userId })
    .from(account)
    .where(and(eq(account.providerId, "credential"), inArray(account.userId, staffIds)));
  const withPassword = new Set(rows.map((r) => r.userId));
  return new Set(staffIds.filter((id) => !withPassword.has(id)));
}
