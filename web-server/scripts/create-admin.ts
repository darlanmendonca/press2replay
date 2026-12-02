// Cria um funcionario com o papel ADMIN (pra conseguir o primeiro login - nao
// existe cadastro publico) ou, se o e-mail ja existe, promove-o a admin. Uso:
//   ADMIN_EMAIL=... ADMIN_PASSWORD=... [ADMIN_FIRST_NAME=.. ADMIN_LAST_NAME=.. ADMIN_PHONE=..] npm run db:create-admin
// Num utilizador que ja existe so o e-mail e preciso (a senha nao muda).
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import { venueStaff } from "../src/db/schema";
import { auth } from "../src/lib/auth";

const email = process.env.ADMIN_EMAIL;
const password = process.env.ADMIN_PASSWORD;
if (!email) {
  console.error("Defina ADMIN_EMAIL (e ADMIN_PASSWORD, para criar um utilizador novo).");
  process.exit(1);
}

async function main(email: string, password: string | undefined) {
  const [existing] = await db.select().from(venueStaff).where(eq(venueStaff.email, email));
  if (existing) {
    if (existing.role === "admin") {
      console.log(`${email} ja e admin; nada a fazer.`);
      return;
    }
    await db.update(venueStaff).set({ role: "admin" }).where(eq(venueStaff.id, existing.id));
    console.log(`${email} promovido a admin.`);
    return;
  }
  if (!password) {
    console.error("Utilizador novo: defina tambem ADMIN_PASSWORD.");
    process.exit(1);
  }

  // Usa o internalAdapter (sem passar pelo `disableSignUp`, que vale so pra
  // rota publica) e o hash de senha do proprio Better Auth.
  const ctx = await auth.$context;
  const user = await ctx.internalAdapter.createUser(
    {
      email,
      name: process.env.ADMIN_FIRST_NAME ?? "Admin",
      lastName: process.env.ADMIN_LAST_NAME ?? "Press2Replay",
      phoneNumber: process.env.ADMIN_PHONE ?? "",
      role: "admin",
      emailVerified: true,
    },
    { method: "admin" },
  );
  await ctx.internalAdapter.linkAccount({
    userId: user.id,
    providerId: "credential",
    accountId: user.id,
    password: await ctx.password.hash(password),
  });
  console.log(`Admin criado: ${email}`);
}

main(email, password)
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
