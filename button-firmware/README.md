# Botão de replay (ESP32)

Firmware do botão da quadra. Ao premir, faz `POST http://<edge>:3000/replay/<quadra>`
(dispara todas as câmeras da quadra) ou, se o botão tem o **id da câmera** configurado,
`POST http://<edge>:3000/replay/<quadra>/<câmera>` (só essa câmera). O primeiro é o
mesmo pedido do `sim:button` do edge. Instalar e configurar num cliente:
`CLIENT_SETUP.md`.

## Hardware

- ESP32 devkit (testado com ESP32-WROOM, micro-USB), alimentado por USB 5 V.
- Botão de mola ligado entre o **GPIO 4** e o **GND** (o pull-up é interno, não precisa de
  resistência). O contacto do botão actual é **NC** (bloco Tracon NYAE-102, parafusos `1` e `2`).
  Com um bloco **NO** (fecha ao premir, ex.: NYAE-101) compilar com o ambiente `*_no`
  (`pio run -e esp32s3_no -t upload ...`), que define `BUTTON_NO` e muda `PRESSED_LEVEL` para `LOW`.
  Gravar o ambiente errado deixa o botão preso no arranque (o contacto lê-se "premido" em repouso).
- O LED azul da placa (GPIO 2) dá o feedback.
- **ESP32-S3** (testado com a ESP32-S3 Super Mini, 4 MB de flash, porta `usbmodem`): ambiente
  `esp32s3`. O feedback usa o LED RGB da placa (`GPIO 48`, `LED_PIN_NUM` no `platformio.ini`).
  Nessa placa os furos do lado esquerdo (`1` a `7`) vêm sem pinos: ou se solda um pino no `4`,
  ou se muda o pino do botão. O `GPIO 4` está fixo em `BUTTON_PIN` (`src/main.cpp`).

## Compilar e enviar

Precisa do [PlatformIO](https://platformio.org) (`brew install platformio`).

```bash
cd button-firmware
pio run                                              # compila (ESP32 clássico, o padrão)
pio run -t upload --upload-port /dev/cu.usbserial-*  # envia (ver a porta com: ls /dev/cu.*)

pio run -e esp32s3                                   # ESP32-S3
pio run -e esp32s3 -t upload --upload-port /dev/cu.usbmodem*
```

Não use a imagem de um ambiente na placa do outro: um ESP32 clássico não arranca com a imagem
do S3, e vice-versa (o chip aparece com `esptool.py chip_id`).

A placa tem de estar ligada por um cabo USB **de dados**. Se a porta aparecer como ocupada
(`Resource busy`), repita o comando. Não há nada para configurar no código:
Wi-Fi, endereço do edge, quadra e câmera são preenchidos pelo portal e ficam na flash do ESP32.
Regravar o firmware não apaga essa configuração.

## Como funciona

- `src/main.cpp`: leitura do botão (debounce 30 ms, ignora o ruído dos primeiros 0,5 s depois
  de ligar, intervalo mínimo de 8 s entre disparos) e o pedido ao edge.
- `src/config.*`: configuração guardada na flash (`Preferences`).
- `src/portal.*`: portal cativo (Wi-Fi próprio `P2R-Botao-XXXX`, DNS e página em `192.168.4.1`).
- O endereço do edge pode ser um IP ou um nome `.local` (resolvido por mDNS), com porta opcional.

## Ver o que a placa diz

```bash
pio device monitor --baud 115200      # Ctrl+C para sair
```

O replay dispara **ao soltar** o botão. Manter o botão premido **15 s** (com ele já a funcionar)
abre o portal de configuração, sem gerar replay. Mensagens: `CLIQUE: a pedir replay`, `replay: POST <url> -> <código>`, `wifi: ligado, IP ...`.

## Limitações conhecidas

- Só liga a Wi-Fi de **2,4 GHz**.
- O edge só responde ao fim de uns segundos (espera o pós-roll e faz o upload), e o botão
  espera pela resposta, por isso não aceita outro toque nesse tempo.
- O `POST /replay` do edge não tem autenticação; antes de ter botões em clientes convém um
  token partilhado.
- Contacto NC: um fio solto ou partido lê-se como "premido": o botão fica preso no arranque
  (LED fixo) ou dispara cliques falsos. Confirmar a cablagem antes de pôr o botão em campo.
