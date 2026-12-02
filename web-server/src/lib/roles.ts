// Papeis dos utilizadores do painel (coluna `venue_staff.role`).
//  - admin: equipa Press2Replay. Ve e gere tudo (places, quadras, chaves de edge,
//    contacts) e cria outros utilizadores.
//  - staff: funcionario de um clube (sem acesso as telas de admin).
// Para acrescentar um papel: somar o valor aqui e numa migration (check do banco).
export const ROLES = ["admin", "staff"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Admin",
  staff: "Staff",
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function isAdmin(user: { role?: string | null }) {
  return user.role === "admin";
}
