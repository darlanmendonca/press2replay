import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  BUTTON_OFFLINE_AFTER_MS,
  EDGE_OFFLINE_AFTER_MS,
  type EdgeButtonHealth,
  type EdgeCameraHealth,
  type EdgeSnapshot,
} from "@/lib/edge-health";

type Health = { ageMs: number; snapshot: EdgeSnapshot } | null;
type CourtRow = { id: string; name: string };
type Row = { courtName: string; camera: EdgeCameraHealth | null; orphan: boolean };

function ago(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  return `${Math.floor(s / 86400)} d`;
}

function gigabytes(bytes: number) {
  return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
}

type Tone = "ok" | "bad" | "unknown";

// Botao parado com o pino lendo "premido" ha mais que isto = solto/estragado.
const STUCK_PRESSED_SECONDS = 60;

// Estado de um botao: o edge diz se a config bate com o que ele conhece; a nuvem
// soma o tempo desde o ultimo sinal (a idade do heartbeat + o que o edge informou)
// e confere a quadra contra as do admin.
function buttonState(
  button: EdgeButtonHealth,
  edgeAgeMs: number,
  edgeOnline: boolean,
  courtIds: Set<string>,
): { tone: Tone; label: string; problem: string | null } {
  if (!edgeOnline) return { tone: "unknown", label: "desconhecido", problem: null };
  const silentMs = edgeAgeMs + button.lastSeenSecondsAgo * 1000;
  if (silentMs > BUTTON_OFFLINE_AFTER_MS) {
    return { tone: "bad", label: "offline", problem: `sem sinal há ${ago(silentMs)}` };
  }
  if (button.configStatus === "UNKNOWN_COURT") {
    return { tone: "bad", label: "config errada", problem: `a quadra "${button.court}" não tem câmera no edge` };
  }
  if (button.configStatus === "UNKNOWN_CAMERA") {
    return { tone: "bad", label: "config errada", problem: `a câmera "${button.camera}" não existe na quadra "${button.court}"` };
  }
  if (!courtIds.has(button.court)) {
    return { tone: "bad", label: "config errada", problem: `a quadra "${button.court}" não existe neste place` };
  }
  if (button.pressedForSeconds !== null && button.pressedForSeconds >= STUCK_PRESSED_SECONDS) {
    return { tone: "bad", label: "premido", problem: `lê "premido" há ${ago(button.pressedForSeconds * 1000)} (fio solto?)` };
  }
  return { tone: "ok", label: "online", problem: null };
}

function Status({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <Badge variant={tone === "ok" ? "default" : tone === "bad" ? "destructive" : "outline"}>
      {children}
    </Badge>
  );
}

// Estado do edge, das cameras e dos botoes. O "offline" e calculado
// ao ler (ageMs), nao guardado.
export function HealthPanel({ health, courts }: { health: Health; courts: CourtRow[] }) {
  if (!health) {
    return (
      <p className="text-sm text-muted">
        Nenhum heartbeat recebido ainda. O edge envia um a cada 30 s quando tem a chave deste place
        configurada.
      </p>
    );
  }

  const age = health.ageMs;
  const online = age <= EDGE_OFFLINE_AFTER_MS;
  const { snapshot } = health;
  const courtIds = new Set(courts.map((c) => c.id));
  const courtName = new Map(courts.map((c) => [c.id, c.name]));
  const buttons = [...snapshot.buttons].sort(
    (a, b) => a.court.localeCompare(b.court) || a.buttonId.localeCompare(b.buttonId),
  );

  // Uma linha por camera do edge, na ordem das quadras do admin; cameras de quadras
  // que nao existem no admin vao no fim (o edge esta configurado errado).
  const rows: Row[] = [
    ...courts.flatMap((court): Row[] => {
      const cams = snapshot.cameras.filter((c) => c.courtId === court.id);
      return cams.length > 0
        ? cams.map((camera) => ({ courtName: court.name, camera, orphan: false }))
        : [{ courtName: court.name, camera: null, orphan: false }];
    }),
    ...snapshot.cameras
      .filter((c) => !courtIds.has(c.courtId))
      .map((camera) => ({ courtName: camera.courtId, camera, orphan: true })),
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span className="flex items-center gap-2">
          Edge: <Status tone={online ? "ok" : "bad"}>{online ? "online" : "offline"}</Status>
        </span>
        <span className="text-muted">último sinal há {ago(age)}</span>
        {online && (
          <span className="text-muted">
            serviço ligado há {ago(snapshot.uptimeSeconds * 1000)}
            {snapshot.diskFreeBytes !== null && ` · disco livre ${gigabytes(snapshot.diskFreeBytes)}`}
          </span>
        )}
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Quadra</TableHead>
            <TableHead>Câmera</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead>Detalhe</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={4} className="py-6 text-center text-muted">
                O edge não reporta câmeras.
              </TableCell>
            </TableRow>
          ) : (
            rows.map(({ courtName, camera, orphan }, i) => {
              if (!camera) {
                return (
                  <TableRow key={`${courtName}-${i}`}>
                    <TableCell className="font-medium">{courtName}</TableCell>
                    <TableCell className="text-muted">—</TableCell>
                    <TableCell><Status tone="unknown">sem câmera</Status></TableCell>
                    <TableCell className="text-muted">Nenhuma câmera desta quadra no edge.</TableCell>
                  </TableRow>
                );
              }
              // Edge offline: o ultimo estado das cameras e velho, nao diz nada.
              const tone: Tone = !online ? "unknown" : camera.live ? "ok" : "bad";
              const label = !online ? "desconhecido" : camera.live ? "ao vivo" : "parada";
              return (
                <TableRow key={`${camera.courtId}/${camera.cameraId}`}>
                  <TableCell className="font-medium">{courtName}</TableCell>
                  <TableCell className="font-mono text-xs">{camera.cameraId}</TableCell>
                  <TableCell><Status tone={tone}>{label}</Status></TableCell>
                  <TableCell className="text-xs text-muted">
                    {orphan && <span className="block text-destructive">quadra não existe neste place</span>}
                    {/* Reinicios e erro so importam se a camera esta parada (numa ao vivo e historico velho). */}
                    {online && !camera.live &&
                      [
                        camera.staleForSeconds === null
                          ? "sem vídeo recebido"
                          : `último vídeo há ${ago(camera.staleForSeconds * 1000)}`,
                        camera.restartCount > 0 && `${camera.restartCount} reinício(s) do ffmpeg`,
                        camera.lastError,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>

      <h3 className="text-sm font-medium">Botões</h3>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Quadra</TableHead>
            <TableHead>Botão</TableHead>
            <TableHead>Dispara</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead>Detalhe</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {buttons.length === 0 ? (
            <TableRow>
              <TableCell colSpan={5} className="py-6 text-center text-muted">
                Nenhum botão deu sinal ainda. Cada botão avisa o edge ao ligar e a cada 15 s.
              </TableCell>
            </TableRow>
          ) : (
            buttons.map((button) => {
              const state = buttonState(button, age, online, courtIds);
              const click = button.lastClick;
              return (
                <TableRow key={button.buttonId}>
                  <TableCell className="font-medium">{courtName.get(button.court) ?? button.court}</TableCell>
                  <TableCell className="font-mono text-xs">{button.buttonId}</TableCell>
                  <TableCell className="font-mono text-xs">
                    {button.camera ? `câmera ${button.camera}` : "quadra toda"}
                  </TableCell>
                  <TableCell><Status tone={state.tone}>{state.label}</Status></TableCell>
                  <TableCell className="text-xs text-muted">
                    {state.problem && <span className="block text-destructive">{state.problem}</span>}
                    {[
                      button.rssi !== null && `Wi-Fi ${button.rssi} dBm`,
                      button.fw && `fw ${button.fw}`,
                      click
                        ? `último clique há ${ago(click.secondsAgo * 1000)} (${click.code >= 200 && click.code < 300 ? "enviado" : `falhou, ${click.code}`})`
                        : "sem cliques",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </div>
  );
}
