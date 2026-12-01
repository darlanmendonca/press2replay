<p align="center">
  <img src="Press2Replay.png" alt="Press2Replay" width="280">
</p>

# Press2Replay

Replay instantâneo para esportes amadores (futsal, padel etc.): uma câmera
filma a quadra o tempo todo, e quando alguém aperta o botão de replay o
sistema entrega o vídeo do lance, sem operador de câmera nem edição.

Apresentação do projeto: [`Presentation.pdf`](Presentation.pdf).

> Estado: POC em andamento. O `edge-server` está implementado; o `web-server`
> acabou de ser criado (ainda no template do Next.js).

## Como funciona

```
[Câmera] --stream--> [edge-server (Raspberry Pi)] --upload--> [web-server (cloud)]
                         |                                         |
                grava chunks de ~1s                      usuário entra e baixa
                POST /replay corta o lance               seus vídeos
```

1. As câmeras (uma ou mais por quadra; um edge atende o lugar todo) enviam vídeo continuamente pro **edge-server** (RTSP numa câmera IP;
   RTMP na fase de testes com celular).
2. O edge grava chunks de ~1s numa janela circular em disco.
3. `POST /replay` junta os chunks de antes + 5s depois do clique em um mp4 (duração: 1 min por padrão, padel 1 min 30 s)
   (ffmpeg, sem reencode) e gera um spritesheet com frames do vídeo.
4. O mp4 sobe pro **web-server**, onde o usuário o acessa e baixa.

## Estrutura

Monorepo simples: cada projeto tem seu próprio `package.json` e
`node_modules` (sem workspaces, para o `edge-server` poder ser copiado
sozinho pro Raspberry Pi).

| Pasta | O que é | Stack |
| --- | --- | --- |
| [`edge-server/`](edge-server/README.md) | Ingest, chunks e geração do replay. Roda no Raspberry Pi. | Node.js, Express, ffmpeg |
| `web-server/` | Hotsite, área do usuário e API que recebe os uploads. | Next.js 16 (App Router), React 19, TypeScript |
| [`AGENT.md`](AGENT.md) | Contexto e decisões do projeto (para sessões de IA). | — |

## Requisitos

- Node.js 25+ (`engines` do `edge-server`) e npm
- `ffmpeg` e `ffprobe` no `PATH` (`brew install ffmpeg` no Mac,
  `sudo apt install ffmpeg` no Raspberry Pi)

## Subindo tudo com Docker (dev)

Somente para desenvolvimento (em prod o `web-server` vai pra Vercel e o edge
roda direto no Raspberry Pi). Com o Docker instalado, da raiz:

```bash
docker compose up --build
```

| Serviço | URL no host |
| --- | --- |
| `edge-server` | http://localhost:3000 (RTMP em `:1935`) |
| `web-server` | http://localhost:3001 |

O código vem por bind mount, então há hot reload nos dois. Um `.env` em cada
pasta é opcional e, se existir, é carregado. Ao subir, cada container roda `npm install`, então mudanças
no `package.json` entram sozinhas (basta reiniciar com `docker compose restart`).
Para zerar tudo, incluindo os volumes de cache: `docker compose down -v`.
Sem publisher RTMP, o edge fica reiniciando o ffmpeg e logando "nenhum chunk
novo": é o comportamento esperado até algo começar a transmitir.

### Login do web-server (dev)

Não existe cadastro público: funcionários são criados por um admin. Para
conseguir o primeiro acesso, crie um admin pelo script (com o compose de pé):

```bash
docker compose exec -e ADMIN_EMAIL=voce@exemplo.com -e ADMIN_PASSWORD='uma-senha-forte' web-server npm run db:create-admin
```

Depois entre em http://localhost:3001/login (painel em `/admin`).

## Rodando o edge-server

```bash
cd edge-server
cp .env.example .env
npm install
npm run dev
```

Endpoints (porta `3000` por padrão):

| Rota | O que faz |
| --- | --- |
| `GET /health` | Liveness: `{"ok": true}`. |
| `GET /status` | Estado do ingest, chunks em disco e se o stream está ao vivo. |
| `POST /replay/:courtId` | Dispara todas as câmeras da quadra (um momento, com um replay por ângulo): cada uma corta a janela do lance e sobe o seu `.mp4` e `.jpg` (`output/{courtId}/{cameraId}/` se o upload falha). `POST /replay` só com uma quadra. |
| `POST /replay/:courtId/:cameraId` | Dispara só essa câmera da quadra (botão por câmera): um momento com um ângulo. |

Principais variáveis (`.env`, defaults em `edge-server/src/config.ts`):

| Variável | Default | |
| --- | --- | --- |
| `INGEST_MODE` | `rtmp` | `rtmp` (POC) ou `external` (câmera RTSP) |
| `CAMERAS_FILE` | `./cameras.json` | Lista de câmeras (uma ou mais por quadra: `courtId`, `cameraId`, `sport`, `inputUrl`); modelo em `cameras.example.json`. Sem o arquivo, vale uma câmera só via `COURT_ID`/`SPORT`/`INPUT_URL` |
| `INPUT_URL` | `rtmp://127.0.0.1:1935/live/stream` | Fonte do stream (modo de uma câmera) |
| `SPORT` | vazio | (modo de uma câmera; no `cameras.json` é o `sport` de cada uma) `futsal`, `futebol`, `basket` (60s) ou `padel` (90s): define a duração do replay; outro valor não sobe |
| `REPLAY_POST_ROLL_SECONDS` | `5` | Parte "depois do clique" (o resto da duração é "antes") |
| `CHUNK_WINDOW_SECONDS` | `120` | Quanto de vídeo fica em disco |
| `SPRITE_FRAMES` | `12` | Frames do spritesheet (`0` desliga) |
| `WEB_SERVER_URL` / `EDGE_API_KEY` / `VENUE_ID` | vazio | Upload pro web-server: URL, chave do lugar (gerada no admin) e id do lugar. Sem eles o replay fica só local |

A câmera (ou o app de teste) precisa ter **keyframe a cada 1–2s**, senão os
chunks saem maiores que o esperado. Detalhes, troubleshooting e recomendação de
deploy (chunks em tmpfs para poupar o cartão SD) em
[`edge-server/README.md`](edge-server/README.md).

## Rodando o web-server

```bash
cd web-server
npm install
npm run dev     # http://localhost:3000 (use PORT=3100 se o edge já ocupar a 3000)
```

O `web-server/AGENTS.md` pede para ler `node_modules/next/dist/docs/` antes de
escrever código: esta versão do Next tem mudanças em relação ao que é comum.

## Deploy do edge no Raspberry Pi

Alvo: Raspberry Pi 4 Model B, Raspberry Pi OS Lite 64-bit em microSD de 32GB.

1. Gravar o SO com o Raspberry Pi Imager (hostname, usuário, SSH e Wi-Fi nas
   configurações avançadas).
2. `sudo apt update && sudo apt full-upgrade -y && sudo apt install -y ffmpeg git`
   e instalar o Node LTS.
3. Copiar o `edge-server/` (sem `node_modules`, `chunks` e `output`), `npm ci`
   e configurar o `.env`.
4. IP fixo: preferir reserva DHCP no roteador pelo MAC do Pi.
5. Rodar como serviço systemd e, se possível, `CHUNKS_DIR` em `/dev/shm`.

Passos 4 e 5 ainda por fazer.

## Próximos passos

- Preparar o Raspberry Pi (serviço systemd, IP fixo, tmpfs).
- Modelar local/quadra no `web-server` (hoje o replay carrega esses dados do edge).
- Trocar o celular de teste pela câmera RTSP real.
