import { NextResponse, type NextRequest } from "next/server";
import { findValidCode, isThrottled, recordFailure, venueRequiresCode } from "@/lib/access-codes";
import { accessCookieName } from "@/lib/access-config";
import { ID_PATTERN } from "@/lib/storage";

// Publica: o jogador digita o codigo que recebeu na recepcao. Acertando, o
// codigo vai num cookie httpOnly valido ate o codigo expirar; o download
// (/api/replays/{id}/video) confere esse cookie a cada pedido.
export async function POST(request: NextRequest) {
  let body: { venueId?: unknown; courtId?: unknown; code?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  }
  const venueId = typeof body.venueId === "string" ? body.venueId : "";
  const courtId = typeof body.courtId === "string" ? body.courtId : "";
  const code = typeof body.code === "string" ? body.code.slice(0, 32) : "";
  if (!ID_PATTERN.test(venueId) || !ID_PATTERN.test(courtId) || !code) {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  }
  if (!(await venueRequiresCode(venueId))) return NextResponse.json({ ok: true });

  // Atras da Vercel o primeiro valor de x-forwarded-for e o do cliente.
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (await isThrottled(venueId, ip)) {
    return NextResponse.json(
      { error: "Demasiadas tentativas. Aguarde uns minutos e tente de novo." },
      { status: 429 },
    );
  }

  const valid = await findValidCode(venueId, courtId, code);
  if (!valid) {
    await recordFailure(venueId, ip);
    return NextResponse.json({ error: "Código inválido ou expirado." }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(accessCookieName(venueId, courtId), valid.code, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: valid.expiresAt,
  });
  return response;
}
