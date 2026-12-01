#pragma once
#include <Arduino.h>

// LED de feedback (portal, a pedir, sucesso, erro).
//  - ESP32 classico: LED azul do devkit no GPIO 2 (digitalWrite).
//  - ESP32-S3: costuma ter so um LED RGB enderecavel (WS2812). Compilar com
//    -DLED_RGB e -DLED_PIN_NUM=<pino do LED> (ver [env:esp32s3] no platformio.ini).
#ifndef LED_PIN_NUM
#define LED_PIN_NUM 2
#endif

inline bool &ledState() {
  static bool on = false;
  return on;
}

inline void ledSet(bool on) {
  ledState() = on;
#ifdef LED_RGB
  neopixelWrite(LED_PIN_NUM, 0, 0, on ? 40 : 0);  // azul, para igualar o LED do clássico
#else
  digitalWrite(LED_PIN_NUM, on ? HIGH : LOW);
#endif
}

inline void ledToggle() { ledSet(!ledState()); }

inline void ledInit() {
#ifndef LED_RGB
  pinMode(LED_PIN_NUM, OUTPUT);
#endif
  ledSet(false);
}
