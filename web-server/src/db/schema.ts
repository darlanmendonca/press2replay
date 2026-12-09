import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { BRANDING_STATUSES } from "../lib/branding-config";
import { ROLES } from "../lib/roles";

// Funcionarios da quadra/clube que usam o painel de administracao. Esta e
// tambem a tabela de usuarios do Better Auth (ver src/lib/auth.ts): `email`,
// `emailVerified` e `image` sao colunas que ele exige.
// `role` define o que o utilizador pode fazer (ver src/lib/roles.ts): `admin`
// gere tudo e cria outros funcionarios; `staff` e o funcionario do clube.
export const venueStaff = pgTable(
  "venue_staff",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    phoneNumber: text("phone_number").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    role: text("role", { enum: ROLES }).notNull().default("staff"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    check(
      "venue_staff_role_check",
      // literais (nao parametros): DDL nao aceita $1, $2. Os valores vem de ROLES (constante).
      sql`${table.role} in (${sql.raw(ROLES.map((role) => `'${role}'`).join(", "))})`,
    ),
  ],
);

// --- Tabelas do Better Auth (geradas por `npx auth@latest generate`) ---

export const session = pgTable(
  "session",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: uuid("user_id")
      .notNull()
      .references(() => venueStaff.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_user_id_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => venueStaff.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("account_user_id_idx").on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const venueStaffRelations = relations(venueStaff, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  venueStaff: one(venueStaff, { fields: [session.userId], references: [venueStaff.id] }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  venueStaff: one(venueStaff, { fields: [account.userId], references: [venueStaff.id] }),
}));

// Local (clube/arena). `id` e o que vai na URL publica e no QR impresso da
// quadra (/replays/{venueId}/{courtId}): definido na criacao e imutavel depois.
// Cada local tem UMA chave de edge (o edge e um so por local e sobe replays de
// qualquer quadra dele): guardamos so o hash sha256; o valor em claro aparece
// uma unica vez, quando o admin a gera.
export const venue = pgTable("venue", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  edgeKeyHash: text("edge_key_hash").unique(),
  edgeKeyCreatedAt: timestamp("edge_key_created_at", { withTimezone: true }),
  // Quando ligado, baixar o video exige um codigo de acesso gerado pelo staff na
  // recepcao (ver src/lib/access-codes.ts). Listar e ver previews continua livre.
  accessCodeRequired: boolean("access_code_required").notNull().default(false),
  // Opt-in de pagamento: false (padrao) = download gratis (o local paga a
  // Press2Replay, ou e piloto); true = o atleta paga pra baixar (por replay ou
  // pacote), via Stripe Checkout. Ver src/lib/pricing.ts.
  requireDownloadPayment: boolean("require_download_payment").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

// Quadra de um local. `id` so e unico dentro do local (PK composta) e, como o
// do local, e imutavel (esta impresso no QR). `sport` e o esporte padrao.
export const court = pgTable(
  "court",
  {
    venueId: text("venue_id")
      .notNull()
      .references(() => venue.id, { onDelete: "restrict" }),
    id: text("id").notNull(),
    name: text("name").notNull(),
    sport: text("sport").notNull(),
    // Apelido na URL publica (/replays/{venue}/{friendlyId}), alem do `id` (que continua
    // valendo e e o do QR impresso). Editavel; unico no local (varios null podem coexistir).
    friendlyId: text("friendly_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    primaryKey({ columns: [table.venueId, table.id] }),
    unique("court_venue_friendly_id_unique").on(table.venueId, table.friendlyId),
  ],
);

// Places a que cada utilizador staff tem acesso (muitos-para-muitos: um staff
// pode ter varios places, e um place varios staff). Admin ve todos os places e
// nao depende desta tabela.
export const venueStaffVenue = pgTable(
  "venue_staff_venue",
  {
    staffId: uuid("staff_id")
      .notNull()
      .references(() => venueStaff.id, { onDelete: "cascade" }),
    venueId: text("venue_id")
      .notNull()
      .references(() => venue.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.staffId, table.venueId] }),
    index("venue_staff_venue_venue_idx").on(table.venueId),
  ],
);

// Convites para o utilizador definir a propria senha (link de uso unico, sem
// email: o admin copia e envia). So o sha256 do token fica no banco.
export const staffInvite = pgTable(
  "staff_invite",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => venueStaff.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("staff_invite_staff_idx").on(table.staffId)],
);

// Codigos de acesso a sessao, por quadra: curtos e legiveis (5 caracteres), gerados pelo
// staff do place depois do pagamento na recepcao. Valem ate `expiresAt`, para
// qualquer numero de pessoas/aparelhos. Apagar a linha revoga o codigo.
export const accessCode = pgTable(
  "access_code",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    venueId: text("venue_id").notNull(),
    courtId: text("court_id").notNull(),
    code: text("code").notNull(),
    createdBy: uuid("created_by").references(() => venueStaff.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    unique("access_code_court_code_unique").on(table.venueId, table.courtId, table.code),
    foreignKey({
      columns: [table.venueId, table.courtId],
      foreignColumns: [court.venueId, court.id],
      name: "access_code_court_fk",
    }).onDelete("cascade"),
  ],
);

// Tentativas erradas de codigo (para limitar adivinhacao por forca bruta).
export const accessCodeFailure = pgTable(
  "access_code_failure",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    venueId: text("venue_id").notNull(),
    ip: text("ip").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("access_code_failure_created_idx").on(table.createdAt)],
);

// Patrocinadores de um local: imagens (logos) queimadas no canto superior direito
// dos videos novos. `position` define a ordem, da esquerda para a direita.
export const venueSponsor = pgTable(
  "venue_sponsor",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    venueId: text("venue_id")
      .notNull()
      .references(() => venue.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    blobPath: text("blob_path").notNull(), // sponsors/{venueId}/{id}.{ext}, fora de replays/
    contentType: text("content_type").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("venue_sponsor_venue_idx").on(table.venueId, table.position)],
);

export type VenueSponsor = typeof venueSponsor.$inferSelect;
export type Venue = typeof venue.$inferSelect;
export type Court = typeof court.$inferSelect;

// Replays enviados pelo edge-server. Uma quadra pode ter varias cameras
// (angulos): um aperto do botao gera UM momento (`momentId`, o mesmo em todas)
// com um replay por camera (`cameraId`, livre e unico so dentro da quadra; nao
// ha tabela de cameras, o edge manda o id). Replays antigos viram momentos de
// uma camera so ('main'). `venueId`/`courtId` ficam denormalizados
// (sem FK: o replay e efemero, expira em 2h, e nao deve travar mudancas nas
// quadras) e `sport` e o esporte "publicado" naquele momento: o do edge, que
// cortou o video com a duracao dele. So guardamos as chaves (pathnames) do
// storage, nunca URLs: o storage e privado e o acesso e sempre via
// /api/replays/[id]/... (ver src/lib/storage.ts). A linha so e criada depois do
// upload dos arquivos confirmado, entao nao ha "pendente".
export const replay = pgTable(
  "replay",
  {
    id: uuid("id").primaryKey(), // gerado pelo edge; faz parte da chave no storage
    venueId: text("venue_id").notNull(),
    courtId: text("court_id").notNull(),
    cameraId: text("camera_id").notNull().default("main"),
    momentId: uuid("moment_id").notNull().defaultRandom(),
    sport: text("sport").notNull(),
    videoPath: text("video_path").notNull(),
    spritePath: text("sprite_path"),
    spriteFrames: integer("sprite_frames"),
    spriteColumns: integer("sprite_columns"),
    durationSeconds: integer("duration_seconds"),
    sizeBytes: integer("size_bytes").notNull(),
    // Logos dos patrocinadores queimados no video (ver src/lib/branding.ts):
    // "none" (o local nao tem patrocinadores), "pending" (a processar: o replay
    // fica oculto ate acabar, ou ate BRANDING_TIMEOUT_MINUTES), "done" ou "failed"
    // (serve-se o video original).
    brandingStatus: text("branding_status", { enum: BRANDING_STATUSES }).notNull().default("none"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("replay_court_created_idx").on(table.venueId, table.courtId, table.createdAt),
    index("replay_expires_idx").on(table.expiresAt),
  ],
);

export type Replay = typeof replay.$inferSelect;
export type NewReplay = typeof replay.$inferInsert;
export type VenueStaff = typeof venueStaff.$inferSelect;
export type NewVenueStaff = typeof venueStaff.$inferInsert;

// Pedidos de contacto vindos do formulario da landing (publico, sem sessao).
// So admins leem (ver /admin/contacts). `handledAt` null = ainda por responder.
export const contactRequest = pgTable(
  "contact_request",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    club: text("club").notNull(),
    // Valor do contacto: e-mail ou telefone, conforme `contactKind` (a coluna manteve o nome antigo).
    email: text("email").notNull(),
    contactKind: text("contact_kind").notNull().default("email"), // "email" | "phone"
    message: text("message").notNull().default(""),
    // sha256(IP + segredo): so serve para limitar abusos; o IP em claro nao e guardado.
    ipHash: text("ip_hash"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    handledAt: timestamp("handled_at", { withTimezone: true }),
  },
  (table) => [
    index("contact_request_created_at_idx").on(table.createdAt),
    index("contact_request_ip_hash_idx").on(table.ipHash, table.createdAt),
  ],
);

// Compras de download (places com `venue.requireDownloadPayment`). Checkout de
// convidado: sem conta, a identidade e o e-mail que o Stripe coleta. `plan`:
// "single" (um replay: `replayId`) ou "pack" (todos os replays da quadra
// existentes no pagamento + os criados ate o fim do TTL seguinte). Sem FK pro
// replay (efemero) nem pra quadra. `status` "pending" -> "paid" (webhook do
// Stripe ou a consulta de /api/checkout/status). Valor em centimos; o preco
// vem sempre do servidor (src/lib/pricing.ts). `consentAt`: o atleta aceitou o
// acesso imediato e a perda do direito de arrependimento (conteudo digital).
export const purchase = pgTable(
  "purchase",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    stripeSessionId: text("stripe_session_id").notNull().unique(),
    plan: text("plan").notNull(), // "single" | "pack"
    venueId: text("venue_id").notNull(),
    courtId: text("court_id").notNull(),
    replayId: uuid("replay_id"),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").notNull(),
    email: text("email"),
    status: text("status").notNull().default("pending"), // "pending" | "paid"
    consentAt: timestamp("consent_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
  },
  (table) => [index("purchase_email_idx").on(table.email)],
);

export type Purchase = typeof purchase.$inferSelect;

// Ultimo heartbeat do edge de cada local (uma linha por local, sobrescrita a cada
// batida). `snapshot` e o JSON enviado pelo edge (ver src/lib/edge-health.ts); se
// o edge esta offline sai de `reportedAt`, calculado ao ler.
export const venueHealth = pgTable("venue_health", {
  venueId: text("venue_id")
    .primaryKey()
    .references(() => venue.id, { onDelete: "cascade" }),
  reportedAt: timestamp("reported_at", { withTimezone: true }).notNull(),
  snapshot: jsonb("snapshot").notNull(),
});
