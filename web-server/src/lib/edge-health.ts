import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { venueHealth } from "@/db/schema";

// Heartbeat do edge (edge-server/src/services/heartbeat.ts), a cada ~30 s.
export interface EdgeCameraHealth {
  courtId: string;
  cameraId: string;
  sport: string | null;
  live: boolean;
  staleForSeconds: number | null;
  running: boolean;
  restartCount: number;
  lastError: string | null;
}

export type ButtonConfigStatus = "ok" | "UNKNOWN_COURT" | "UNKNOWN_CAMERA";

export interface EdgeButtonHealth {
  buttonId: string;
  court: string;
  camera: string; // "" = o botao dispara a quadra toda
  configStatus: ButtonConfigStatus;
  online: boolean; // segundo o edge, no momento do heartbeat
  lastSeenSecondsAgo: number; // no momento do heartbeat
  fw: string | null;
  rssi: number | null;
  uptimeSeconds: number | null;
  pressedForSeconds: number | null; // pino lendo "premido" ha tanto tempo (solto/estragado)
  lastClick: { code: number; secondsAgo: number } | null;
}

export interface EdgeSnapshot {
  sentAt: string;
  uptimeSeconds: number;
  systemUptimeSeconds: number | null;
  diskFreeBytes: number | null;
  cameras: EdgeCameraHealth[];
  buttons: EdgeButtonHealth[];
}

// Botao sem sinal ha mais que isto = offline (o botao bate a cada 15 s).
export const BUTTON_OFFLINE_AFTER_MS = 45_000;

// Sem heartbeat ha mais que isto = edge offline (batidas de 30 s: 3 perdidas).
export const EDGE_OFFLINE_AFTER_MS = 90_000;

const str = (value: unknown, max = 200) => (typeof value === "string" ? value.slice(0, max) : null);
const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);

// O corpo vem do edge autenticado, mas so guardamos campos conhecidos e de
// tipo certo (o JSON e renderizado no admin).
export function parseSnapshot(body: unknown): EdgeSnapshot | null {
  const b = body as Record<string, unknown> | null;
  if (!b || !Array.isArray(b.cameras) || b.cameras.length > 100) return null;
  const cameras: EdgeCameraHealth[] = [];
  for (const raw of b.cameras) {
    const c = raw as Record<string, unknown>;
    const courtId = str(c?.courtId, 64);
    const cameraId = str(c?.cameraId, 64);
    if (!courtId || !cameraId) return null;
    cameras.push({
      courtId,
      cameraId,
      sport: str(c.sport, 32) || null,
      live: c.live === true,
      staleForSeconds: num(c.staleForSeconds),
      running: c.running === true,
      restartCount: num(c.restartCount) ?? 0,
      lastError: str(c.lastError),
    });
  }
  const buttons: EdgeButtonHealth[] = [];
  for (const raw of Array.isArray(b.buttons) ? b.buttons.slice(0, 200) : []) {
    const x = raw as Record<string, unknown>;
    const buttonId = str(x?.buttonId, 32);
    const court = str(x?.court, 64);
    if (!buttonId || !court) continue;
    const status = x.configStatus;
    const click = x.lastClick as Record<string, unknown> | null | undefined;
    const clickCode = num(click?.code);
    const clickAgo = num(click?.secondsAgo);
    buttons.push({
      buttonId,
      court,
      camera: str(x.camera, 64) ?? "",
      configStatus: status === "UNKNOWN_COURT" || status === "UNKNOWN_CAMERA" ? status : "ok",
      online: x.online === true,
      lastSeenSecondsAgo: num(x.lastSeenSecondsAgo) ?? 0,
      fw: str(x.fw, 32),
      rssi: num(x.rssi),
      uptimeSeconds: num(x.uptimeSeconds),
      pressedForSeconds: num(x.pressedForSeconds),
      lastClick: clickCode !== null && clickAgo !== null ? { code: clickCode, secondsAgo: clickAgo } : null,
    });
  }
  return {
    sentAt: str(b.sentAt, 40) ?? new Date().toISOString(),
    uptimeSeconds: num(b.uptimeSeconds) ?? 0,
    systemUptimeSeconds: num(b.systemUptimeSeconds),
    diskFreeBytes: num(b.diskFreeBytes),
    cameras,
    buttons,
  };
}

export async function saveHeartbeat(venueId: string, snapshot: EdgeSnapshot) {
  const reportedAt = new Date();
  await db
    .insert(venueHealth)
    .values({ venueId, reportedAt, snapshot })
    .onConflictDoUpdate({ target: venueHealth.venueId, set: { reportedAt, snapshot } });
}

export async function getEdgeHealth(venueId: string) {
  const [row] = await db.select().from(venueHealth).where(eq(venueHealth.venueId, venueId)).limit(1);
  if (!row) return null;
  // ageMs calculado aqui (fora do render): quanto faz que o ultimo heartbeat chegou.
  const snapshot = row.snapshot as EdgeSnapshot;
  // Heartbeats guardados antes dos botoes existirem nao tem o campo.
  return { ageMs: Date.now() - row.reportedAt.getTime(), snapshot: { ...snapshot, buttons: snapshot.buttons ?? [] } };
}
