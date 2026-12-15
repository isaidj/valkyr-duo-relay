import { DEFAULT_ICE_SERVERS, normalizeRoomCode } from "./protocol.js";
import { DuoRoomCore } from "./room-logic.js";
import { APP_JS, AVATARS_JS, INDEX_HTML, STYLE_CSS } from "./web-bundle.js";

/**
 * Fetch ephemeral Cloudflare Realtime TURN credentials (1,000 GB/month free tier)
 * when CF_TURN_TOKEN_ID and CF_TURN_API_TOKEN secrets are set on the Worker.
 */
async function resolveIceServers(env) {
  const servers = [...DEFAULT_ICE_SERVERS];
  const tokenId = env?.CF_TURN_TOKEN_ID;
  const apiToken = env?.CF_TURN_API_TOKEN;
  if (!tokenId || !apiToken) {
    return servers;
  }
  try {
    const resp = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(tokenId)}/credentials/generate-ice-servers`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ttl: 86400 }),
      }
    );
    if (!resp.ok) {
      console.log(`[turn] credential request failed: HTTP ${resp.status}`);
    }
    if (resp.ok) {
      const data = await resp.json();
      console.log("[turn] credentials ok");
      if (Array.isArray(data.iceServers)) {
        return [...data.iceServers, ...servers];
      }
      if (data.iceServers && typeof data.iceServers === "object") {
        return [data.iceServers, ...servers];
      }
    }
  } catch (err) {
    // Graceful fallback to STUN-only servers
    console.log(`[turn] credential request error: ${err}`);
  }
  return servers;
}

export class DuoRoom {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.core = null;
  }

  async fetch(request) {
    const url = new URL(request.url);
    const roomCode = normalizeRoomCode(url.pathname.split("/").pop() || "") || "VALKYR";
    if (!this.core) {
      this.core = new DuoRoomCore(roomCode, () => resolveIceServers(this.env));
    }

    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Expected WebSocket upgrade", { status: 426 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();

    const conn = {
      role: null,
      name: "",
      platform: "",
      send: (text) => server.send(text),
      close: (code, reason) => server.close(code, reason),
    };

    server.addEventListener("message", (event) => {
      const text = typeof event.data === "string"
        ? event.data
        : new TextDecoder().decode(event.data);
      this.core.handleMessage(conn, text);
    });

    const onDisconnect = () => {
      this.core.handleClose(conn);
    };
    server.addEventListener("close", onDisconnect);
    server.addEventListener("error", onDisconnect);

    return new Response(null, { status: 101, webSocket: client });
  }
}

function corsHeaders(extra = {}) {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    ...extra,
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    if (pathname === "/api/health") {
      return new Response(
        JSON.stringify({
          ok: true,
          service: "valkyr-duo-relay",
          version: "1.0.0",
          turnConfigured: Boolean(env?.CF_TURN_TOKEN_ID && env?.CF_TURN_API_TOKEN),
        }),
        {
          headers: corsHeaders({ "Content-Type": "application/json; charset=utf-8" }),
        }
      );
    }

    if (pathname === "/api/ice") {
      const iceServers = await resolveIceServers(env);
      return new Response(JSON.stringify({ iceServers }), {
        headers: corsHeaders({
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        }),
      });
    }

    if (pathname.startsWith("/ws/")) {
      const rawCode = pathname.slice(4).split("/")[0] || "";
      const roomCode = normalizeRoomCode(rawCode);
      if (!roomCode) {
        return new Response("Invalid room code", { status: 400 });
      }
      const id = env.DUO_ROOMS.idFromName(roomCode);
      const stub = env.DUO_ROOMS.get(id);
      return stub.fetch(request);
    }

    if (pathname === "/style.css") {
      return new Response(STYLE_CSS, {
        headers: { "Content-Type": "text/css; charset=utf-8", "Cache-Control": "public, max-age=300" },
      });
    }

    if (pathname === "/avatars.js") {
      return new Response(AVATARS_JS, {
        headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "public, max-age=86400" },
      });
    }

    if (pathname === "/app.js") {
      return new Response(APP_JS, {
        headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "public, max-age=300" },
      });
    }

    if (pathname === "/" || pathname.startsWith("/join/")) {
      return new Response(INDEX_HTML, {
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" },
      });
    }

    return new Response("Not Found", { status: 404 });
  },
};
