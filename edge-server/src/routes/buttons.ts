import express, { Request, Response } from 'express';
import { ID_PATTERN } from '../config';
import { recordButton } from '../services/buttonRegistry';

export const buttonsRouter = express.Router();

const str = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : null);
const int = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : null);

// Batida do botao (a cada ~15 s e logo ao ligar): "estou vivo e configurado
// assim". A resposta diz se a quadra/camera dele existem AQUI (mesma validacao do
// clique); o botao mostra isso no LED, pro instalador ver o erro na hora.
//   200 -> { ok: true,  status: 'ok' }
//   404 -> { ok: false, status: 'UNKNOWN_COURT' | 'UNKNOWN_CAMERA', ... }
// Botao com config invalida continua registrado: e o caso que o admin precisa ver.
buttonsRouter.post('/buttons/heartbeat', express.json({ limit: '4kb' }), (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const buttonId = str(body.buttonId, 32);
  const court = str(body.court, 64);
  const camera = str(body.camera, 64) ?? '';
  if (!buttonId || !ID_PATTERN.test(buttonId) || !court || (camera && !ID_PATTERN.test(camera))) {
    res.status(400).json({ ok: false, error: 'buttonId e court sao obrigatorios (letras, numeros, - e _)', code: 'BAD_REQUEST' });
    return;
  }

  const click = body.lastClick as Record<string, unknown> | null | undefined;
  const clickCode = int(click?.code);
  const clickAge = int(click?.ageSeconds);
  const record = recordButton({
    buttonId,
    court,
    camera,
    fw: str(body.fw, 32),
    rssi: int(body.rssi),
    uptimeSeconds: int(body.uptimeSeconds),
    pressed: body.pressed === true,
    lastClick: clickCode !== null && clickAge !== null && clickAge >= 0 ? { code: clickCode, ageSeconds: clickAge } : null,
  });

  const ok = record.configStatus === 'ok';
  res.status(ok ? 200 : 404).json({ ok, status: record.configStatus });
});

// JSON invalido: 400 curto (o handler padrao do express devolveria HTML com stack trace).
buttonsRouter.use((_err: unknown, _req: Request, res: Response, _next: express.NextFunction) => {
  res.status(400).json({ ok: false, error: 'corpo invalido', code: 'BAD_REQUEST' });
});
