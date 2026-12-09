import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Binario do ffmpeg (burn-in dos logos, src/lib/branding.ts): fora do bundle e
  // incluido no trace da funcao que o executa.
  serverExternalPackages: ["ffmpeg-static"],
  outputFileTracingIncludes: {
    "/api/edge/replays": ["./node_modules/ffmpeg-static/ffmpeg"],
  },
  // Upload dos logos pelo admin (Server Action): imagens de ate 1 MB + multipart.
  experimental: { serverActions: { bodySizeLimit: "2mb" } },
  // A lista de quadras do local passou de /clubes/{id} para /replays/{id}: links antigos seguem valendo.
  async redirects() {
    return [{ source: "/clubes/:venueId", destination: "/replays/:venueId", permanent: true }];
  },
};

export default nextConfig;
