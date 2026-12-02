# Press2Replay — POC de replay instantâneo para esportes amadores

## Visão geral

POC para a startup **Press2Replay** (logo em `Press2Replay.png`, apresentação em
`Presentation.pdf`, ambos na raiz): jogadores de partidas de futebol de salão, padel, etc.
apertam um botão e recebem a gravação do **momento do lance** (1 min, ou 1 min 30 s no padel), sem precisar de operador de câmera ou edição manual.

Ideia central: uma câmera fica sempre filmando e fazendo *stream* para um
servidor **edge** local (rodando num Raspberry Pi, na própria quadra). O edge
mantém uma janela deslizante dos últimos segmentos de vídeo. Quando alguém
aperta o botão de "replay", o edge junta a janela em torno do clique (duração por
esporte: 60s por padrão, 90s no padel; 5s depois) num único vídeo (com ffmpeg) e sobe esse arquivo para um servidor na **nuvem**, onde fica
disponível para o jogador acessar depois (link, app, etc).

Este arquivo existe para fixar o contexto entre sessões e é atualizado
conforme o projeto avança. A iteração é gradual, um componente por vez.

## Estrutura do repositório (monorepo)

Monorepo simples, **sem npm workspaces**: cada projeto tem seu próprio
`package.json` e `node_modules`. Isso mantém o `edge-server/` instalável e
copiável sozinho pro Raspberry Pi. Se um dia for preciso compartilhar tipos
entre os projetos, migra-se para workspaces.

```
replay/          # pasta local do repo; o produto se chama Press2Replay
├── edge-server/   # API Node/Express no Raspberry Pi (ingest + corte + replay)
├── web-server/    # Next.js: hotsite + área do usuário + API (cloud)
├── AGENT.md       # este arquivo (contexto pra sessões de IA)
└── README.md      # visão geral e como rodar
```

## Os subprojetos

### 1. Edge server (`edge-server/`, Raspberry Pi)

Responsabilidades:
- Receber o stream de vídeo de uma ou mais câmeras (uma ou mais por quadra; ver
  "Várias câmeras num edge" em Estado atual). Na POC a fonte é um celular dando push
  via RTMP (app de teste, **fora deste repo**); a câmera real (RTSP) deve
  passar a ser usada nos próximos dias — só muda `INGEST_MODE`/`INPUT_URL`.
- Gravar o stream em **chunks curtos** (~1 segundo) em disco, mantendo uma
  janela circular e descartando os mais antigos.
- Expor `POST /replay`, que:
  - corta uma janela fixa em torno do clique (duração: 60s por
    padrão, 90s no padel; 5s são pós-roll)
    concatenando os chunks com **ffmpeg** (`-c copy`, sem reencode);
  - salva o vídeo final localmente (`replay_<timestamp>.mp4`);
  - gera um **spritesheet** (`replay_<timestamp>.jpg`) com frames
    igualmente espaçados do início ao fim do vídeo;
  - faz upload pro cloud (hoje um stub).
- Rodar num Raspberry Pi 4 Model B — restrição de CPU/IO, por isso nada de
  reencode pesado no corte.

### 2. Web server (`web-server/`, cloud)

Projeto em **Next.js** (App Router, TypeScript, `src/`, sem Tailwind), criado
via `create-next-app` e ainda no template inicial. Vai ser ao mesmo tempo:
- **hotsite** do produto;
- **área dos usuários**, onde entram e baixam os próprios vídeos;
- **API** que recebe o upload dos replays vindos do edge (é o destino do
  `CLOUD_UPLOAD_URL`) e serve os vídeos.

Pontos em aberto:
- Como um replay se associa a um usuário/jogador (hoje a página da quadra é
  pública, sem login).
- O Next desta versão tem mudanças em relação ao que costuma estar nos
  modelos — `web-server/AGENTS.md` manda ler `node_modules/next/dist/docs/`
  antes de escrever código; seguir isso.

## Fluxo de dados (end-to-end)

```
[Câmera] --stream contínuo--> [Edge - Raspberry Pi]
                                      |
                            grava em chunks de ~1s
                            (janela circular, descarta os antigos)
                                      |
 [botão/cliente] --POST /replay-----> [Edge]
                                      |
                            ffmpeg concatena a janela pré+pós-roll
                            gera mp4 + spritesheet
                                      |
                            upload ----------> [web-server (Next.js)]
                                                      |
                                              armazena e disponibiliza
                                              pro usuário baixar
```

## Ordem de implementação

1. **Edge server** — feito (ver abaixo).
2. **Preparar o Raspberry Pi 4** — SD de 32GB, Raspberry Pi OS Lite 64-bit,
   Node + ffmpeg, edge-server como serviço systemd, IP fixo (reserva DHCP no
   roteador pelo MAC), `CHUNKS_DIR` em tmpfs.
3. **Web server** — receber upload, storage, listagem/download, hotsite.
4. Trocar a fonte de teste (celular) pela câmera real RTSP.

## Estado atual

- **Edge server** (`edge-server/`): implementado e testado localmente
  (ponta a ponta, com uma câmera simulada via ffmpeg). Detalhes técnicos e
  decisões (por que RTSP, requisito de GOP/keyframe, checklist de compra de
  câmera) estão em `edge-server/README.md` — este é o documento a
  consultar antes de mexer nesse subprojeto.
  - Ingestão via RTMP local (`node-media-server`) na fase POC; troca para
    RTSP direto de uma câmera real é só configuração (`INGEST_MODE=external`
    + `INPUT_URL=rtsp://...`).
  - Segmentação via muxer HLS do ffmpeg (não o `segment` cru — a playlist
    HLS dá duração real e timestamp de cada chunk, necessário pra cortar por
    tempo de forma confiável).
  - `POST /replay` corta uma janela **fixa** em torno do clique. A duração
    total vem do esporte (`SPORT` no edge, tabela em `src/config.ts`):
    **60s por padrão (futsal, futebol, basket) e 90s no padel**, sempre com 5s de pós-roll
    (`REPLAY_POST_ROLL_SECONDS`) e o resto de pré-roll; outro valor de `SPORT`
    derruba o boot (o web-server valida a mesma lista em `src/lib/sports.ts`).
    Sem `SPORT` valem `REPLAY_PRE_ROLL_SECONDS`/`REPLAY_POST_ROLL_SECONDS`
    (30s+5s). Total travado exatamente nessa soma (`-t`
    no ffmpeg) — não é "os últimos N segundos até agora". Como o pós-roll
    ainda nem aconteceu no instante do clique, o endpoint demora de
    propósito pelo menos o tempo do pós-roll pra responder (validado com
    50s/10s: request de ~8.5s, arquivo final com 60.03s, vídeo+áudio ok —
    mesma lógica vale pros valores atuais de 30s/5s). Recusa (503) se o
    stream estiver parado/travado.
  - Spritesheet: `SPRITE_FRAMES` (12), `SPRITE_COLUMNS` (4),
    `SPRITE_FRAME_WIDTH` (320); `0` em `SPRITE_FRAMES` desliga. Falha ao
    gerar não derruba o replay. A resposta do `/replay` traz o campo
    `sprite`. O uploader só envia o mp4, então o `.jpg` nunca é apagado no
    upload: a retenção (`OUTPUT_RETENTION_COUNT`) agora roda em todo
    `/replay` e limita `.mp4` e `.jpg` separadamente.
  - `GET /health` (liveness) e `GET /status` (ingest, chunks, `live`) já
    existem em `src/routes/status.ts`.
  - Upload pro cloud implementado em `src/services/uploader.ts` (ver
    "Replays no web-server" abaixo): mp4 + spritesheet direto pro Vercel Blob,
    depois registro no web-server. Config: `WEB_SERVER_URL`, `EDGE_API_KEY`
    (chave do LOCAL, gerada no admin), `VENUE_ID`, `COURT_ID`, `SPORT` (sem
    eles o replay fica só local).
  - **Várias câmeras num edge** (uma ou mais por quadra): lista em
    `cameras.json` (`courtId` = id da quadra no admin, `cameraId` = a câmera/
    ângulo dentro da quadra, `sport`, `inputUrl` opcional no modo rtmp; modelo em
    `cameras.example.json`, no `.gitignore` por ter senhas RTSP). `cameraId` é
    opcional só em quadra de uma câmera (vira `main`); com mais de uma todas
    precisam dele e o `sport` é um só por quadra. Chave RTMP: `{courtId}` sem
    `cameraId`, `{courtId}.{cameraId}` com ele. Sem o arquivo, uma câmera só via
    `COURT_ID`/`SPORT`/`INPUT_URL` (como antes). Cada câmera tem o seu
    `Segmenter`/ffmpeg, `chunks/{courtId}/{cameraId}`, `output/{courtId}/
    {cameraId}` e janela (pré/pós-roll pelo esporte). **Um aperto do botão é um
    momento**: `POST /replay/:courtId` dispara todas as câmeras da quadra (mesmo
    instante de clique, em paralelo, um `momentId` UUID), cada uma sobe e registra
    o seu replay; 200 se ao menos uma câmera gerou (as falhas vêm listadas), 503
    só se todas estavam paradas, 500 nos outros casos, 404 se não há câmera;
    `POST /replay/:courtId/:cameraId` dispara só essa câmera (botão por câmera;
    404 `UNKNOWN_COURT`/`UNKNOWN_CAMERA`); o botão tem o campo opcional "Id da
    câmera" no portal (vazio = quadra toda).
    `POST /replay` só com uma quadra, senão 400. `GET /status` devolve
    `{ cameras: [...] }` e há `/status/:courtId`. Config inválida derruba o boot.
    Câmeras ficam **só no edge** (sem cadastro no admin: o `cameraId` só tem o
    formato conferido, um typo cria um ângulo "fantasma"; o `sport` do edge é o que
    vai no replay). Testado com 2 câmeras na mesma quadra + 1 em outra, botões em
    paralelo, falha parcial e total. Custo: cada replay decodifica um vídeo pro
    spritesheet, sem fila (um aperto numa quadra de N câmeras decodifica N juntos).
    Upload confirmado apaga o `.mp4` e o `.jpg` locais na hora; falha mantém
    os arquivos com um teto de retenção (`OUTPUT_RETENTION_COUNT`).
  - Janela de retenção dos chunks (`CHUNK_WINDOW_SECONDS`) em 120s
    (era 300s; subiu de 90s quando o padel passou a 90s de replay — o boot falha se a janela for curta) — o `delete_segments` do ffmpeg já limpa continuamente a
    cada segundo, então só precisa de folga sobre o corte de 90s.
  - Recomendação de deploy (documentada em detalhe no README): colocar
    `CHUNKS_DIR`/`OUTPUT_DIR` em `tmpfs` (RAM) no Raspberry Pi, pra zerar o
    desgaste de escrita em SD/SSD — nesse cenário o SSD passa a ser
    dispensável no hardware, e RAM vira o recurso a dimensionar
    (~120MB pra 1080p, ~375MB pra 4K com janela de 120s).
- **Web server** (`web-server/`): Next 16.4, React 19.3, TS, App Router,
  Tailwind v4 (tema Press2Replay em `globals.css`, extraído do
  `Presentation.pdf`). Deploy na Vercel (Hobby, Root Directory `web-server`).
  - **Banco**: Postgres + Drizzle (driver `postgres`). Local: serviço
    `postgres` no `docker-compose.yml`; prod: Neon pelo Marketplace da Vercel
    (injeta `DATABASE_URL` com pooling e `DATABASE_URL_UNPOOLED`, usada nas
    migrations). Migrations em `web-server/drizzle/`; `npm run db:migrate`
    roda no start do container e no `vercel-build` (pula com aviso se não
    houver `DATABASE_URL`). A conexão (`src/db/index.ts`) é preguiçosa pra o
    `next build` não exigir banco.
  - **Tabela `venue_staff`** = funcionários da quadra e também a tabela de
    usuários do Better Auth (`firstName` é o `name` dele; `lastName`,
    `phoneNumber`, `isAdmin` são campos extras; `isAdmin` não vem do input).
  - **Auth**: Better Auth, e-mail + senha, **sem cadastro público**
    (`disableSignUp`). Primeiro admin: `npm run db:create-admin`. Rotas:
    `/login`, `/admin` (protegida), `/api/auth/*`. `proxy.ts` só faz redirect
    otimista pelo cookie; a validação real é `src/lib/session.ts`
    (`requireStaff`/`requireAdmin`), dentro de `<Suspense>` por causa do Cache
    Components. **Cada página/consulta deve checar a sessão por conta própria**
    — o conteúdo estático de uma página vai no payload mesmo sem sessão.
  - **Places e quadras** (admin, só `isAdmin`, em `/admin/places`): tabelas
    `venue` (`id` = o da URL/QR, **imutável**, nome, `edgeKeyHash`) e `court`
    (PK `(venueId, id)`, `id` único só dentro do place e imutável, nome, esporte
    padrão). Telas: lista de places, e por place: editar nome, chave do edge,
    quadras (criar/editar nome e esporte) e os replays ainda válidos agrupados
    por quadra. Server actions em `src/app/admin/places/actions.ts`, cada uma
    com `requireAdmin()`. Não há exclusão de place/quadra (os QRs impressos
    dependem deles). `/admin` continua só com `requireStaff` (não-admin não
    entra em loop de redirect).
  - **Chave do edge, por place**: um edge por place, uma chave por place, que
    sobe replays de qualquer quadra dele. Gerada/rotacionada no admin
    (`randomBytes(32)`, prefixo `p2r_`); só o sha256 fica no banco e o valor em
    claro aparece uma única vez. Rotacionar invalida a anterior na hora. O
    local vem **sempre da chave** (`authenticateEdge`, `src/lib/edge-auth.ts`),
    nunca do corpo; `EDGE_API_KEY` não é mais variável do web-server.
  - **Replays no web-server**:
    - **Storage**: Vercel Blob, store **privado** (criar em Storage > Blob >
      Private; `BLOB_READ_WRITE_TOKEN` em dev, OIDC na Vercel). Só
      `src/lib/storage.ts` importa o SDK. O banco guarda só os pathnames
      (`replays/{venueId}/{courtId}/{cameraId}/{replayId}.mp4|.jpg`; replays de antes das câmeras têm o caminho antigo, sem `cameraId`, guardado na linha), nunca URLs.
    - **Upload (só do edge)**: `POST /api/edge/upload` emite tokens de upload
      direto pro Blob e só emite se a chave é do place do pathname **e** a
      quadra existe nele (valida também tipo/tamanho); depois
      `POST /api/edge/replays` confere o `venueId` do corpo contra a chave, que
      a quadra existe e que os arquivos estão no storage, e cria a linha em
      `replay` (`venueId`, `courtId`, `cameraId`, `momentId`, `sport`, sprite, `expiresAt`). `sport` é
      o do edge (com o qual ele cortou o vídeo); o esporte padrão da quadra é
      informativo.
    - **Patrocínios (logos no vídeo)**: o admin (`/admin/places/[venueId]`, card
      Patrocínios) envia até 4 imagens (PNG/JPEG/WebP, ≤1 MB, validadas pelos
      primeiros bytes) para `venue_sponsor` e o Blob em `sponsors/{venueId}/…`
      (fora de `replays/`, que o cron de limpeza varre). Num place com logos,
      `POST /api/edge/replays` cria o replay `branding_status = pending` e,
      **depois de responder** ao edge (`after()`, `maxDuration = 300`), o
      `brandReplay` (`src/lib/branding.ts`, `ffmpeg-static`) reencoda o mp4 com os
      logos no canto superior direito (altura 8 % do vídeo, lado a lado na ordem do
      admin), grava com chave nova (`…-b.mp4`), troca `videoPath` e apaga o
      original. Falha segura: `failed` serve o original. Um replay `pending` fica
      oculto até acabar, ou `BRANDING_TIMEOUT_MINUTES` (5 min); **todas** as leituras
      públicas usam `visibleReplay` (`src/lib/replays.ts`). O sprite do edge não leva
      logos. Só os replays novos mudam. O `ffmpeg-static` precisa de ser aprovado
      (`allowScripts` no `package.json`) e vai no trace da rota
      (`outputFileTracingIncludes` em `next.config.ts`). Medir o tempo na Vercel (o
      log `[branding]` diz os ms): a Hobby tem 300 s por função e é para uso não
      comercial.
    - **Jogador**: `/replays/[venueId]/[courtId]` (pública, destino do QR fixo
      do botão; 404 se o place/quadra não existe no admin) lista os replays
      ainda dentro do TTL (2h, `REPLAY_TTL_MINUTES`), com chips do esporte e do
      nome da quadra. Um card por **momento** (`groupMoments` em
      `src/lib/moments.ts`, mais novo primeiro): se a quadra tem mais de uma
      câmera aparece um seletor de ângulo (rotulado pelo `cameraId`) sobre o
      mesmo card (preview por spritesheet + botão baixar do ângulo escolhido); o
      admin do place agrupa igual. A hora mostrada é a mais cedo do momento. Os
      arquivos só
      saem por `/api/replays/[id]/video|sprite` (stream via `get()`, vídeo como
      `attachment`), que checa `expiresAt` a cada request.
    - **Expiração**: a fonte da verdade é `replay.expiresAt` (listagem e
      download). O cron diário `/api/cron/purge` (`vercel.json`; Hobby só
      permite 1x/dia) só apaga storage + linhas expirados e objetos órfãos;
      exige `CRON_SECRET`.
  - Falta: criar funcionários (admin), QR por quadra no admin, edge ler do
    admin a lista de quadras/esportes (hoje o `cameras.json` repete o esporte),
    mais de uma câmera por quadra (exigiria `cameraId` no storage e no
    replay), hotsite.
- **Raspberry Pi 4 Model B**: ainda a preparar (gravar SD de 32GB, instalar
  Node/ffmpeg, serviço, IP fixo).
- Este documento deve ser atualizado conforme decisões técnicas forem tomadas.
