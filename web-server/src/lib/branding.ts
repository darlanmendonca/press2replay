import "server-only";
import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { eq } from "drizzle-orm";
import ffmpegPath from "ffmpeg-static";
import { db } from "@/db";
import { replay } from "@/db/schema";
import { LOGO_HEIGHT_RATIO, LOGO_MARGIN_RATIO } from "@/lib/branding-config";
import { listSponsors } from "@/lib/sponsors";
import { openObject, putObject, removeObjects } from "@/lib/storage";

// Queima os logos dos patrocinadores do local no canto superior direito do video,
// DEPOIS do upload do edge (o edge so junta chunks, sem reencodar). Falha segura:
// se qualquer passo falhar, o replay fica com o video original ("failed") e
// continua a servir. Tamanho e margens vem da altura do video, para o logo ficar
// proporcional em 1080p ou 4K.

const FFMPEG_TIMEOUT_MS = 240_000;

function ffmpegBinary() {
  const bin = process.env.FFMPEG_PATH || ffmpegPath;
  if (!bin) throw new Error("binario do ffmpeg nao encontrado (ffmpeg-static)");
  return bin;
}

function run(args: string[]) {
  return new Promise<{ code: number | null; stderr: string }>((resolve, reject) => {
    const child = spawn(ffmpegBinary(), args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk: Buffer) => {
      stderr = (stderr + chunk.toString()).slice(-8000);
    });
    const timer = setTimeout(() => child.kill("SIGKILL"), FFMPEG_TIMEOUT_MS);
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stderr });
    });
  });
}

async function downloadTo(pathname: string, file: string) {
  const object = await openObject(pathname);
  if (!object) throw new Error(`objeto nao encontrado: ${pathname}`);
  await pipeline(
    Readable.fromWeb(object.stream as import("node:stream/web").ReadableStream),
    createWriteStream(file),
  );
}

// O ffmpeg-static nao traz ffprobe: a resolucao sai da linha "Video: ... 1920x1080"
// do `ffmpeg -i`, que termina com erro (sem arquivo de saida) mas imprime isso.
async function videoSize(file: string) {
  const { stderr } = await run(["-hide_banner", "-i", file]);
  const line = stderr.split("\n").find((l) => l.includes("Video:"));
  const match = line && /,\s*(\d{2,5})x(\d{2,5})[\s,[]/.exec(line);
  if (!match) throw new Error("nao consegui ler a resolucao do video");
  return { width: Number(match[1]), height: Number(match[2]) };
}

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

// Filtro: cada logo na mesma altura, lado a lado (ordem do admin), no canto superior
// direito. Valores fixos calculados aqui (nada de scale2ref: varia entre versoes).
export function buildFilter(logoCount: number, videoHeight: number) {
  const h = even(videoHeight * LOGO_HEIGHT_RATIO);
  const margin = Math.round(videoHeight * LOGO_MARGIN_RATIO);
  const gap = even(margin);
  const graph: string[] = [];
  for (let i = 0; i < logoCount; i++) {
    const pad = i < logoCount - 1 ? `,pad=iw+${gap}:ih:0:0:color=black@0` : "";
    graph.push(`[${i + 1}:v]format=rgba,scale=-2:${h}${pad}[l${i}]`);
  }
  let strip = "[l0]";
  if (logoCount > 1) {
    const labels = Array.from({ length: logoCount }, (_, i) => `[l${i}]`).join("");
    graph.push(`${labels}hstack=inputs=${logoCount}[strip]`);
    strip = "[strip]";
  }
  graph.push(`[0:v]${strip}overlay=W-w-${margin}:${margin}:format=auto,format=yuv420p[v]`);
  return graph.join(";");
}

export async function brandReplay(replayId: string) {
  const started = Date.now();
  const [row] = await db.select().from(replay).where(eq(replay.id, replayId)).limit(1);
  if (!row || row.brandingStatus !== "pending") return;

  const dir = await mkdtemp(path.join(tmpdir(), "p2r-brand-"));
  try {
    const sponsors = await listSponsors(row.venueId);
    if (sponsors.length === 0) {
      await db.update(replay).set({ brandingStatus: "none" }).where(eq(replay.id, replayId));
      return;
    }

    const input = path.join(dir, "in.mp4");
    const output = path.join(dir, "out.mp4");
    await downloadTo(row.videoPath, input);
    const logoFiles: string[] = [];
    for (const [i, sponsor] of sponsors.entries()) {
      const file = path.join(dir, `logo${i}`);
      await downloadTo(sponsor.blobPath, file);
      logoFiles.push(file);
    }

    const { height } = await videoSize(input);
    const args = ["-hide_banner", "-y", "-i", input];
    for (const file of logoFiles) args.push("-i", file);
    args.push(
      "-filter_complex",
      buildFilter(logoFiles.length, height),
      "-map",
      "[v]",
      "-map",
      "0:a?",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "23",
      "-c:a",
      "copy",
      "-movflags",
      "+faststart",
      output,
    );
    const { code, stderr } = await run(args);
    if (code !== 0) throw new Error(`ffmpeg saiu com ${code}: ${stderr.slice(-600)}`);

    const size = (await stat(output)).size;
    // Chave nova (nao sobrescreve o original: sem cache velha) e so depois troca no banco.
    const brandedPath = row.videoPath.replace(/\.mp4$/, "-b.mp4");
    await putObject(brandedPath, await readFile(output), "video/mp4");
    await db
      .update(replay)
      .set({ videoPath: brandedPath, sizeBytes: size, brandingStatus: "done" })
      .where(eq(replay.id, replayId));
    await removeObjects([row.videoPath]).catch(() => {}); // o original ja nao e usado
    console.log(
      `[branding] ${replayId}: ${logoFiles.length} logo(s), ${height}p, ${Date.now() - started} ms, ${(size / 1024 / 1024).toFixed(1)} MB`,
    );
  } catch (err) {
    console.error(`[branding] ${replayId} falhou apos ${Date.now() - started} ms:`, err);
    await db
      .update(replay)
      .set({ brandingStatus: "failed" })
      .where(eq(replay.id, replayId))
      .catch(() => {});
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
