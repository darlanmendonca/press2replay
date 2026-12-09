import fs from 'node:fs';
import os from 'node:os';
import { cameraKey, config } from '../config';
import type { Segmenter } from '../ingest/segmenter';
import { cameraStatus } from '../routes/status';
import { isButtonOnline, listButtons } from './buttonRegistry';

const REQUEST_TIMEOUT_MS = 10_000;
const TICK_MS = 5_000; // de quanto em quanto tempo checa se algo mudou

let timer: NodeJS.Timeout | null = null;
let sending = false;
let lastFailureLogged = false;
let lastSentAt = 0;
let lastSignature = '';

function diskFreeBytes(): number | null {
  try {
    const stats = fs.statfsSync(process.cwd());
    return stats.bavail * stats.bsize;
  } catch {
    return null;
  }
}

// O que o web-server recebe: o mesmo estado por camera do /status (sem a URL
// RTSP, que carrega a senha), os botoes e a saude da maquina. Os botoes vao com
// "ha quantos segundos deram sinal" (nao um horario): o relogio do Pi e o da nuvem
// podem divergir.
function buildSnapshot(segmenters: Map<string, Segmenter>) {
  const now = Date.now();
  return {
    venueId: config.venueId,
    sentAt: new Date(now).toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    systemUptimeSeconds: Math.round(os.uptime()),
    diskFreeBytes: diskFreeBytes(),
    staleAfterSeconds: config.staleAfterSeconds,
    cameras: config.cameras.map((camera) => {
      const { courtId, cameraId, sport, ingest, chunks } = cameraStatus(camera, segmenters.get(cameraKey(camera)));
      return {
        courtId,
        cameraId,
        sport,
        live: chunks.live,
        staleForSeconds: chunks.staleForSeconds,
        running: ingest?.running ?? false,
        restartCount: ingest?.restartCount ?? 0,
        lastError: ingest?.lastError ?? null,
      };
    }),
    buttons: listButtons().map((button) => ({
      buttonId: button.buttonId,
      court: button.court,
      camera: button.camera,
      configStatus: button.configStatus,
      online: isButtonOnline(button),
      lastSeenSecondsAgo: Math.round((now - button.lastSeenAt) / 1000),
      fw: button.fw,
      rssi: button.rssi,
      uptimeSeconds: button.uptimeSeconds,
      pressedForSeconds: button.pressedSince ? Math.round((now - button.pressedSince) / 1000) : null,
      lastClick: button.lastClick
        ? { code: button.lastClick.code, secondsAgo: Math.round((now - button.lastClick.at) / 1000) }
        : null,
    })),
  };
}

// So o que MUDA o estado mostrado (camera ao vivo/parada, botao online/offline/config):
// quando isto muda, o heartbeat sai na hora em vez de esperar o proximo ciclo.
function signatureOf(snapshot: ReturnType<typeof buildSnapshot>): string {
  return JSON.stringify([
    snapshot.cameras.map((c) => [c.courtId, c.cameraId, c.live]),
    snapshot.buttons.map((b) => [b.buttonId, b.court, b.camera, b.configStatus, b.online, b.pressedForSeconds !== null]),
  ]);
}

async function tick(segmenters: Map<string, Segmenter>): Promise<void> {
  if (sending) return;
  const snapshot = buildSnapshot(segmenters);
  const signature = signatureOf(snapshot);
  const due = Date.now() - lastSentAt >= config.heartbeatIntervalSeconds * 1000;
  if (!due && signature === lastSignature) return;

  sending = true;
  try {
    const response = await fetch(`${config.webServerUrl}/api/edge/heartbeat`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.edgeApiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(snapshot),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`status ${response.status}`);
    lastSentAt = Date.now();
    lastSignature = signature;
    if (lastFailureLogged) console.log('[heartbeat] voltou a chegar no web-server');
    lastFailureLogged = false;
  } catch (err) {
    // Loga so a 1.a falha da sequencia (sem rede o log encheria). Sem atualizar
    // lastSentAt/lastSignature: tenta de novo no proximo tick.
    if (!lastFailureLogged) console.error(`[heartbeat] falha ao enviar: ${err instanceof Error ? err.message : err}`);
    lastFailureLogged = true;
  } finally {
    sending = false;
  }
}

export function startHeartbeat(segmenters: Map<string, Segmenter>): void {
  const { webServerUrl, edgeApiKey, venueId, heartbeatIntervalSeconds } = config;
  if (heartbeatIntervalSeconds <= 0 || !webServerUrl || !edgeApiKey || !venueId) {
    console.log('[heartbeat] desligado (precisa de WEB_SERVER_URL, EDGE_API_KEY, VENUE_ID e HEARTBEAT_INTERVAL_SECONDS > 0)');
    return;
  }
  void tick(segmenters);
  timer = setInterval(() => void tick(segmenters), Math.min(TICK_MS, heartbeatIntervalSeconds * 1000));
  console.log(`[heartbeat] a cada ${heartbeatIntervalSeconds}s (e na hora quando algo muda) para ${webServerUrl}`);
}

export function stopHeartbeat(): void {
  if (timer) clearInterval(timer);
  timer = null;
}
