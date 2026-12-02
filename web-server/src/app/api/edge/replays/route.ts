import { after, NextResponse } from "next/server";
import { db } from "@/db";
import { replay } from "@/db/schema";
import { brandReplay } from "@/lib/branding";
import { authenticateEdge } from "@/lib/edge-auth";
import { expiryFrom } from "@/lib/replays";
import { countSponsors } from "@/lib/sponsors";
import { parseSport, SPORTS } from "@/lib/sports";
import { ID_PATTERN, spritePathname, statObject, videoPathname } from "@/lib/storage";
import { getCourt } from "@/lib/venues";

// O burn-in dos logos corre em `after()`, depois de responder ao edge (a resposta
// continua imediata). Limite maximo de uma funcao no plano Hobby (Fluid compute).
export const maxDuration = 300;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function positiveInt(value: unknown) {
  return Number.isInteger(value) && (value as number) > 0 ? (value as number) : null;
}

// Segundo passo do envio do edge: depois de subir o mp4 (e o sprite) direto
// pro Blob, ele registra o replay aqui (um por camera; as cameras da mesma
// quadra compartilham o `momentId` de um aperto do botao). O local vem da CHAVE
// (o venueId do corpo so e conferido contra ela), a quadra tem de existir nesse
// local, os caminhos no storage sao derivados de venueId + courtId + cameraId +
// replayId (nao vem do cliente) e a existencia dos arquivos e confirmada antes
// de criar a linha.
export async function POST(request: Request) {
  const edge = await authenticateEdge(request);
  if (!edge) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const id = typeof body?.replayId === "string" && UUID.test(body.replayId) ? body.replayId : null;
  const venueId =
    typeof body?.venueId === "string" && ID_PATTERN.test(body.venueId) ? body.venueId : null;
  const courtId =
    typeof body?.courtId === "string" && ID_PATTERN.test(body.courtId) ? body.courtId : null;
  const cameraId =
    typeof body?.cameraId === "string" && ID_PATTERN.test(body.cameraId) ? body.cameraId : null;
  const momentId =
    typeof body?.momentId === "string" && UUID.test(body.momentId) ? body.momentId : null;
  const sport = parseSport(body?.sport);
  if (!body || !id || !venueId || !courtId || !cameraId || !momentId || !sport) {
    return NextResponse.json(
      {
        error: `replayId, momentId, venueId, courtId, cameraId e sport sao obrigatorios (e validos; sport: ${SPORTS.join(", ")})`,
      },
      { status: 400 },
    );
  }
  if (venueId !== edge.venueId) {
    return NextResponse.json({ error: "a chave nao pertence a este local" }, { status: 403 });
  }
  if (!(await getCourt(venueId, courtId))) {
    return NextResponse.json({ error: "quadra nao encontrada neste local" }, { status: 404 });
  }

  const videoPath = videoPathname(venueId, courtId, cameraId, id);
  const video = await statObject(videoPath);
  if (!video) {
    return NextResponse.json({ error: "video nao encontrado no storage" }, { status: 422 });
  }

  // Sprite e opcional (SPRITE_FRAMES=0 ou falha ao gerar no edge).
  let spritePath: string | null = null;
  let spriteFrames: number | null = null;
  let spriteColumns: number | null = null;
  if (body.sprite) {
    const sprite = body.sprite as Record<string, unknown>;
    spriteFrames = positiveInt(sprite.frames);
    spriteColumns = positiveInt(sprite.columns);
    const path = spritePathname(venueId, courtId, cameraId, id);
    if (spriteFrames && spriteColumns && (await statObject(path))) spritePath = path;
    else spriteFrames = spriteColumns = null;
  }

  // Local com patrocinadores: o replay entra "pending" (oculto ate os logos serem
  // queimados, ou ate o tempo-limite) e o processamento corre depois da resposta.
  const hasSponsors = (await countSponsors(venueId)) > 0;
  const createdAt = new Date();
  const [row] = await db
    .insert(replay)
    .values({
      id,
      venueId,
      courtId,
      cameraId,
      momentId,
      sport,
      videoPath,
      spritePath,
      spriteFrames,
      spriteColumns,
      durationSeconds: positiveInt(body.durationSeconds),
      sizeBytes: video.size,
      brandingStatus: hasSponsors ? "pending" : "none",
      createdAt,
      expiresAt: expiryFrom(createdAt),
    })
    .onConflictDoNothing() // retry do edge apos resposta perdida: idempotente
    .returning({ id: replay.id });

  // So na 1.a vez (um retry do edge nao volta a processar).
  if (row && hasSponsors) after(() => brandReplay(id));

  return NextResponse.json({ ok: true, id, created: Boolean(row) }, { status: row ? 201 : 200 });
}
