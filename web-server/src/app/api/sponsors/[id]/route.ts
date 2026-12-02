import { NextResponse, type NextRequest } from "next/server";
import { isAdmin } from "@/lib/roles";
import { getStaff } from "@/lib/session";
import { getSponsor } from "@/lib/sponsors";
import { openObject } from "@/lib/storage";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// Miniatura de um logo para o admin. O store e privado, entao so admins logados
// chegam ao arquivo, por aqui.
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/sponsors/[id]">) {
  const user = await getStaff();
  if (!user || !isAdmin(user)) return new NextResponse("Not found", { status: 404 });
  const { id } = await ctx.params;
  if (!UUID.test(id)) return new NextResponse("Not found", { status: 404 });
  const sponsor = await getSponsor(id);
  const object = sponsor && (await openObject(sponsor.blobPath));
  if (!sponsor || !object) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(object.stream, {
    headers: {
      "Content-Type": sponsor.contentType,
      "Content-Length": String(object.size),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=300",
    },
  });
}
