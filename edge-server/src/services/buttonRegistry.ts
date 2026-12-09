import fs from 'node:fs';
import path from 'node:path';
import { config, getCameras } from '../config';

// Botoes que ja deram sinal neste edge (POST /buttons/heartbeat). A chave e o
// buttonId (fim do MAC do botao): dois botoes na mesma quadra sao duas entradas.
// Guardado em disco pra um reinicio do edge nao "perder" um botao que morreu nesse
// meio tempo (ele continua na lista, como offline).

export type ConfigStatus = 'ok' | 'UNKNOWN_COURT' | 'UNKNOWN_CAMERA';

export interface ButtonRecord {
  buttonId: string;
  court: string;
  camera: string; // '' = dispara a quadra toda
  fw: string | null;
  rssi: number | null;
  uptimeSeconds: number | null;
  configStatus: ConfigStatus;
  lastSeenAt: number; // ms epoch
  pressedSince: number | null; // desde quando o pino le "premido" nos heartbeats
  lastClick: { code: number; at: number } | null; // ultimo clique e o status HTTP que o botao recebeu
}

const STATE_FILE = path.resolve(process.cwd(), process.env.BUTTONS_STATE_FILE || './buttons-state.json');
const FORGET_AFTER_MS = 7 * 24 * 3600 * 1000; // botao que sumiu ha 7 dias sai da lista
const SAVE_EVERY_MS = 60_000;

const buttons = new Map<string, ButtonRecord>();
let lastSave = 0;

function load(): void {
  try {
    const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) as ButtonRecord[];
    for (const record of parsed) buttons.set(record.buttonId, record);
  } catch {
    // sem arquivo (1.a vez) ou corrompido: comeca vazio.
  }
}
load();

function save(force = false): void {
  const now = Date.now();
  if (!force && now - lastSave < SAVE_EVERY_MS) return;
  lastSave = now;
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify([...buttons.values()]));
  } catch (err) {
    console.error(`[buttons] nao consegui gravar ${STATE_FILE}: ${err instanceof Error ? err.message : err}`);
  }
}

// A MESMA validacao do clique real (routes/replay.ts): se isto diz "ok", o clique
// desse botao acha a quadra/camera.
export function validateButtonConfig(court: string, camera: string): ConfigStatus {
  const cameras = getCameras(court);
  if (cameras.length === 0) return 'UNKNOWN_COURT';
  if (camera && !cameras.some((candidate) => candidate.cameraId === camera)) return 'UNKNOWN_CAMERA';
  return 'ok';
}

export interface ButtonReport {
  buttonId: string;
  court: string;
  camera: string;
  fw: string | null;
  rssi: number | null;
  uptimeSeconds: number | null;
  pressed: boolean;
  lastClick: { code: number; ageSeconds: number } | null;
}

export function recordButton(report: ButtonReport): ButtonRecord {
  const now = Date.now();
  const previous = buttons.get(report.buttonId);
  const configStatus = validateButtonConfig(report.court, report.camera);
  const record: ButtonRecord = {
    buttonId: report.buttonId,
    court: report.court,
    camera: report.camera,
    fw: report.fw,
    rssi: report.rssi,
    uptimeSeconds: report.uptimeSeconds,
    configStatus,
    lastSeenAt: now,
    pressedSince: report.pressed ? (previous?.pressedSince ?? now) : null,
    lastClick: report.lastClick
      ? { code: report.lastClick.code, at: now - report.lastClick.ageSeconds * 1000 }
      : (previous?.lastClick ?? null), // o botao reiniciou: guarda o clique que o edge ja conhecia
  };
  buttons.set(report.buttonId, record);
  // Mudanca de config grava na hora; o resto so a cada SAVE_EVERY_MS.
  save(!previous || previous.configStatus !== configStatus || previous.court !== report.court || previous.camera !== report.camera);
  return record;
}

export function listButtons(): ButtonRecord[] {
  const now = Date.now();
  for (const [id, record] of buttons) if (now - record.lastSeenAt > FORGET_AFTER_MS) buttons.delete(id);
  return [...buttons.values()];
}

// "online" = deu sinal ha pouco (3 batidas de 15 s).
export function isButtonOnline(record: ButtonRecord): boolean {
  return Date.now() - record.lastSeenAt <= config.buttonOfflineAfterSeconds * 1000;
}

// Grava ja (usado ao desligar o edge).
export function flushButtons(): void {
  save(true);
}
