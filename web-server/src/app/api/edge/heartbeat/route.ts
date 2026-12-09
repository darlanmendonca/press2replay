import { NextResponse } from "next/server";
import { authenticateEdge } from "@/lib/edge-auth";
import { parseSnapshot, saveHeartbeat } from "@/lib/edge-health";

// Heartbeat do edge: guarda o ultimo estado (cameras e maquina) do local da
// chave. O local vem SEMPRE da chave. O admin calcula o "offline" ao ler.
export async function POST(request: Request) {
  const edge = await authenticateEdge(request);
  if (!edge) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const snapshot = parseSnapshot(await request.json().catch(() => null));
  if (!snapshot) return NextResponse.json({ error: "corpo invalido" }, { status: 400 });

  await saveHeartbeat(edge.venueId, snapshot);
  return NextResponse.json({ ok: true });
}
