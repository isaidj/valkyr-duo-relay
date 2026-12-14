# Valkyr Duo Relay & Web Guest

Servidor de señalización ultrarrápido + cliente web cero-instalación (**Valkyr Duo Web**) para jugar en pareja desde **Mac, Windows PC, iPhone o Android** con **Valkyr Play**.

## Qué incluye
- **Valkyr Duo Web** (`/join/CODIGO`): el invitado abre el enlace en cualquier navegador (Windows, Mac, iPhone, iPad o Android), sin instalar nada y sin cuenta de GeForce NOW.
- **Salas de 6 caracteres** (`DuoRoom` Durable Object en Cloudflare Workers o Node.js).
- **Video y audio en vivo por WebRTC** + **Respaldo automático de mando por WSS** (nunca pierde el control incluso bajo CGNAT).
- **Modos de control**: Relevo (turnos 0 ms), Copiloto (fusión de ambos mandos en Jugador 1) y Jugador 2 (Co-op local).
- **Mecánicas Valkyr Duo**: `✋ Pedir mando`, `🆘 ¡Sálvame!` (devuelve control en 0 ms y suelta todos los botones), `👆 Puntero Láser` en pantalla y etiquetas de personaje (`Connor / Kara`, `Leon / Claire`).

---

## Despliegue GRATIS en Cloudflare Workers (1 clic)

[![Deploy to Cloudflare Workers](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/isaidj/valkyr-duo-relay)

1. Haz clic en el botón **Deploy to Cloudflare Workers** arriba (o ejecuta `npx wrangler login && npm run deploy` desde terminal).
2. Copia tu URL de Worker (ejemplo: `https://valkyr-duo-relay.<tu-subdominio>.workers.dev`).
3. Pégala en **Valkyr Play → Valkyr Duo → URL del servidor Relay** (en Mac y Android).

### (Opcional recomendado para CGNAT en Colombia) Activar Cloudflare Realtime TURN (1,000 GB/mes GRATIS)
En el panel de Cloudflare → **Realtime → TURN** crea un token y guárdalo como secreto:
```bash
npx wrangler secret put CF_TURN_TOKEN_ID
npx wrangler secret put CF_TURN_API_TOKEN
```
El Worker generará credenciales TURN efímeras automáticamente en cada sala.

---

## Uso local / Tailscale / VPS (sin Cloudflare)
No requiere instalar paquetes (`node >= 20`):
```bash
npm start
# Escucha en http://0.0.0.0:47820
```
