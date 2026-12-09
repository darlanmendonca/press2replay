import express from 'express';
import { cameraKey, config } from './config';
import { Segmenter } from './ingest/segmenter';
import { startRtmpIngest } from './ingest/rtmpServer';
import { replayRouter } from './routes/replay';
import { buttonsRouter } from './routes/buttons';
import { buildStatusRouter } from './routes/status';
import { flushButtons } from './services/buttonRegistry';
import { startHeartbeat, stopHeartbeat } from './services/heartbeat';

if (config.ingestMode === 'rtmp') {
  startRtmpIngest();
}

// Um Segmenter (e um ffmpeg) por camera, indexados por quadra/camera.
const segmenters = new Map<string, Segmenter>();
for (const camera of config.cameras) {
  const segmenter = new Segmenter(camera);
  segmenters.set(cameraKey(camera), segmenter);
  segmenter.start();
}

const app = express();
app.use(buildStatusRouter(segmenters));
app.use(replayRouter);
app.use(buttonsRouter);

app.listen(config.port, () => {
  console.log(`[edge-server] API ouvindo na porta ${config.port}`);
  console.log(
    `[edge-server] modo de ingestao: ${config.ingestMode}, ${config.cameras.length} camera(s): ` +
    config.cameras.map((camera) => cameraKey(camera)).join(', '),
  );
  startHeartbeat(segmenters);
});

function shutdown(): void {
  console.log('[edge-server] encerrando...');
  stopHeartbeat();
  flushButtons();
  for (const segmenter of segmenters.values()) segmenter.stop();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
