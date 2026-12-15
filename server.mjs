import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_ICE_SERVERS, normalizeRoomCode } from "./src/protocol.js";
import { DuoRoomCore } from "./src/room-logic.js";

const WS_MAGIC = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const MAX_FRAME_BYTES = 2 * 1024 * 1024;
const root = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(root, "public");

/**
 * Minimal, standards-compliant RFC 6455 WebSocket server connection over raw Node net.Socket.
 * Keeps `valkyr-duo-relay` completely zero-dependency for LAN, Tailscale, Docker, and VPS use.
 */
export function encodeWsFrame(opcode, payloadBuf) {
  const payload = Buffer.isBuffer(payloadBuf) ? payloadBuf : Buffer.from(payloadBuf);
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function attachWebSocket(socket, onMessage, onClose) {
  let buffer = Buffer.alloc(0);
  let closed = false;
  let fragmentedOpcode = null;
  let fragmentedChunks = [];

  const cleanup = () => {
    if (closed) return;
    closed = true;
    onClose();
  };

  const conn = {
    role: null,
    name: "",
    platform: "",
    send(text) {
      if (closed || socket.destroyed) return;
      socket.write(encodeWsFrame(0x1, Buffer.from(text, "utf8")));
    },
    close(code = 1000, reason = "") {
      if (closed || socket.destroyed) return;
      const reasonBuf = Buffer.from(reason, "utf8").subarray(0, 120);
      const body = Buffer.alloc(2 + reasonBuf.length);
      body.writeUInt16BE(code, 0);
      reasonBuf.copy(body, 2);
      try {
        socket.write(encodeWsFrame(0x8, body));
      } catch {}
      socket.end();
      cleanup();
    },
  };

  socket.on("data", (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 2) {
      const b0 = buffer[0];
      const b1 = buffer[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (buffer.length < 4) return;
        payloadLen = buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (buffer.length < 10) return;
        const bigLen = buffer.readBigUInt64BE(2);
        if (bigLen > BigInt(MAX_FRAME_BYTES)) {
          conn.close(1009, "Message too big");
          return;
        }
        payloadLen = Number(bigLen);
        offset = 10;
      }

      if (payloadLen > MAX_FRAME_BYTES) {
        conn.close(1009, "Message too big");
        return;
      }

      const maskLen = masked ? 4 : 0;
      const frameLen = offset + maskLen + payloadLen;
      if (buffer.length < frameLen) return;

      let payload = Buffer.from(buffer.subarray(offset + maskLen, frameLen));
      if (masked) {
        const mask = buffer.subarray(offset, offset + 4);
        for (let i = 0; i < payload.length; i += 1) {
          payload[i] ^= mask[i & 3];
        }
      }
      buffer = buffer.subarray(frameLen);

      if (opcode === 0x8) {
        conn.close(1000, "Normal closure");
        return;
      }
      if (opcode === 0x9) {
        // Ping -> Pong
        if (!closed && !socket.destroyed) {
          socket.write(encodeWsFrame(0xa, payload));
        }
        continue;
      }
      if (opcode === 0xa) {
        // Pong
        continue;
      }

      if (opcode === 0x1 || opcode === 0x2) {
        if (fin) {
          onMessage(conn, payload.toString("utf8"));
        } else {
          fragmentedOpcode = opcode;
          fragmentedChunks = [payload];
        }
      } else if (opcode === 0x0 && fragmentedOpcode !== null) {
        fragmentedChunks.push(payload);
        if (fin) {
          const full = Buffer.concat(fragmentedChunks);
          fragmentedOpcode = null;
          fragmentedChunks = [];
          onMessage(conn, full.toString("utf8"));
        }
      }
    }
  });

  socket.on("close", cleanup);
  socket.on("error", cleanup);
  socket.on("end", cleanup);

  return conn;
}

async function resolveNodeIceServers() {
  const servers = [...DEFAULT_ICE_SERVERS];
  const tokenId = process.env.CF_TURN_TOKEN_ID;
  const apiToken = process.env.CF_TURN_API_TOKEN;
  if (!tokenId || !apiToken) return servers;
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
    if (resp.ok) {
      const data = await resp.json();
      if (Array.isArray(data.iceServers)) return [...data.iceServers, ...servers];
      if (data.iceServers) return [data.iceServers, ...servers];
    }
  } catch {}
  return servers;
}

export function createValkyrDuoServer(options = {}) {
  const rooms = new Map();
  const getIce = options.getIceServers || resolveNodeIceServers;

  const getOrCreateRoom = (code) => {
    let room = rooms.get(code);
    if (!room) {
      room = new DuoRoomCore(code, getIce);
      rooms.set(code, room);
    }
    return room;
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const { pathname } = url;

    res.setHeader("Access-Control-Allow-Origin", "*");
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    if (pathname === "/api/health") {
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(
        JSON.stringify({
          ok: true,
          service: "valkyr-duo-relay",
          mode: "node",
          activeRooms: rooms.size,
        })
      );
      return;
    }

    if (pathname === "/api/ice") {
      const iceServers = await getIce();
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ iceServers }));
      return;
    }

    if (pathname === "/style.css") {
      res.writeHead(200, { "Content-Type": "text/css; charset=utf-8" });
      res.end(fs.readFileSync(path.join(publicDir, "style.css"), "utf8"));
      return;
    }

    if (pathname === "/avatars.js") {
      res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
      res.end(fs.readFileSync(path.join(publicDir, "avatars.js"), "utf8"));
      return;
    }

    if (pathname === "/app.js") {
      res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
      res.end(fs.readFileSync(path.join(publicDir, "app.js"), "utf8"));
      return;
    }

    if (pathname === "/" || pathname.startsWith("/join/")) {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(fs.readFileSync(path.join(publicDir, "index.html"), "utf8"));
      return;
    }

    res.writeHead(404);
    res.end("Not Found");
  });

  server.on("upgrade", (req, socket) => {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    if (!url.pathname.startsWith("/ws/")) {
      socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
      socket.destroy();
      return;
    }
    const rawCode = url.pathname.slice(4).split("/")[0] || "";
    const roomCode = normalizeRoomCode(rawCode);
    const key = req.headers["sec-websocket-key"];
    if (!roomCode || !key) {
      socket.write("HTTP/1.1 400 Bad Request\r\n\r\n");
      socket.destroy();
      return;
    }

    const accept = crypto.createHash("sha1").update(key + WS_MAGIC).digest("base64");
    socket.write(
      [
        "HTTP/1.1 101 Switching Protocols",
        "Upgrade: websocket",
        "Connection: Upgrade",
        `Sec-WebSocket-Accept: ${accept}`,
        "\r\n",
      ].join("\r\n")
    );
    socket.setNoDelay(true);

    const room = getOrCreateRoom(roomCode);
    const conn = attachWebSocket(
      socket,
      (c, text) => {
        room.handleMessage(c, text);
      },
      () => {
        room.handleClose(conn);
        if (!room.hasPeers()) {
          rooms.delete(roomCode);
        }
      }
    );
  });

  return { server, rooms };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 47820);
  const host = process.env.HOST || "0.0.0.0";
  const { server } = createValkyrDuoServer();
  server.listen(port, host, () => {
    console.log(`[Valkyr Duo Relay] Listening on http://${host}:${port}`);
    console.log(`[Valkyr Duo Web]   Open http://localhost:${port}/join/VK492X`);
  });
}
