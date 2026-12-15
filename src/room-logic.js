import {
  DEFAULT_ICE_SERVERS,
  PROTOCOL_VERSION,
  RELAYABLE_TYPES,
  createDefaultDuoState,
  sanitizeAvatarId,
  sanitizeDisplayName,
  sanitizeLaserPing,
} from "./protocol.js";

/**
 * Transport-agnostic Valkyr Duo Room coordinator.
 * Shared verbatim by both Cloudflare Durable Object (`src/worker.js`)
 * and the standalone Node.js LAN/VPS server (`server.mjs`).
 */
export class DuoRoomCore {
  constructor(roomCode, getIceServersFn = async () => DEFAULT_ICE_SERVERS) {
    this.roomCode = roomCode;
    this.getIceServers = getIceServersFn;
    this.peers = {
      host: null,
      guest: null,
    };
    this.latestState = createDefaultDuoState();
    this.createdAt = Date.now();
  }

  hasPeers() {
    return Boolean(this.peers.host || this.peers.guest);
  }

  _send(peer, payload) {
    if (!peer || !peer.send) return;
    try {
      peer.send(JSON.stringify(payload));
    } catch {
      // Peer disconnected; handled by onClose
    }
  }

  async handleMessage(conn, rawText) {
    let msg;
    try {
      msg = JSON.parse(rawText);
    } catch {
      this._send(conn, { type: "error", code: "invalid_json", message: "Invalid JSON payload" });
      return;
    }
    if (!msg || typeof msg.type !== "string") {
      this._send(conn, { type: "error", code: "missing_type", message: "Missing message type" });
      return;
    }

    if (msg.type === "hello") {
      await this._handleHello(conn, msg);
      return;
    }

    const role = conn.role;
    if (role !== "host" && role !== "guest") {
      this._send(conn, { type: "error", code: "not_registered", message: "Send hello first" });
      return;
    }

    const otherRole = role === "host" ? "guest" : "host";
    const other = this.peers[otherRole];

    if (msg.type === "ping") {
      // If peer is connected, forward end-to-end ping; otherwise echo relay RTT.
      if (other) {
        this._send(other, { type: "ping", ts: msg.ts ?? Date.now(), from: role });
      } else {
        this._send(conn, { type: "pong", ts: msg.ts ?? Date.now(), from: "relay" });
      }
      return;
    }

    if (msg.type === "pong") {
      if (other) {
        this._send(other, { type: "pong", ts: msg.ts ?? Date.now(), from: role });
      }
      return;
    }

    if (msg.type === "duo_diag") {
      // Connection diagnostics from the apps (ICE states, candidate pairs). Logged, never relayed.
      console.log(`[diag] ${this.roomCode} ${role} ${JSON.stringify(msg).slice(0, 4000)}`);
      return;
    }

    if (!RELAYABLE_TYPES.has(msg.type)) {
      this._send(conn, { type: "error", code: "unknown_type", message: `Unsupported type: ${msg.type}` });
      return;
    }

    if (msg.type === "duo_state") {
      if (role !== "host") {
        // Only Host is authoritative for duo_state
        return;
      }
      this.latestState = createDefaultDuoState({
        ...this.latestState,
        ...msg,
        hostName: msg.hostName ?? this.peers.host?.name,
        guestName: msg.guestName ?? this.peers.guest?.name,
      });
      if (other) {
        this._send(other, this.latestState);
      }
      return;
    }

    if (msg.type === "panic_handoff") {
      // Immediately reflect turn=host in cached state so even a rapid reconnect stays safe
      this.latestState = createDefaultDuoState({
        ...this.latestState,
        turn: "host",
      });
      if (other) {
        this._send(other, {
          type: "panic_handoff",
          reason: sanitizeDisplayName(msg.reason, "salvame"),
          from: role,
          ts: Date.now(),
        });
      }
      return;
    }

    if (msg.type === "laser_ping") {
      const sanitized = sanitizeLaserPing(msg, role);
      if (sanitized && other) {
        this._send(other, sanitized);
      }
      return;
    }

    if (other) {
      this._send(other, { ...msg, from: role });
    }
  }

  async _handleHello(conn, msg) {
    const role = msg.role === "host" ? "host" : msg.role === "guest" ? "guest" : null;
    if (!role) {
      this._send(conn, { type: "error", code: "invalid_role", message: "Role must be host or guest" });
      return;
    }

    const name = sanitizeDisplayName(msg.name, role === "host" ? "Anfitrión" : "Invitado");
    const platform = sanitizeDisplayName(msg.platform, "unknown");
    const avatar = sanitizeAvatarId(msg.avatar);
    const gameTitle = sanitizeDisplayName(msg.game, "");

    // Replace stale connection with the same role cleanly
    const existing = this.peers[role];
    if (existing && existing !== conn) {
      existing.role = null;
      try {
        existing.close?.(4001, "Replaced by newer connection");
      } catch {
        // ignore
      }
    }

    conn.role = role;
    conn.name = name;
    conn.platform = platform;
    conn.avatar = avatar;
    this.peers[role] = conn;

    if (role === "host") {
      this.latestState = createDefaultDuoState({
        ...this.latestState,
        hostName: name,
        gameTitle: gameTitle || this.latestState.gameTitle,
      });
    } else {
      this.latestState = createDefaultDuoState({
        ...this.latestState,
        guestName: name,
      });
    }

    const otherRole = role === "host" ? "guest" : "host";
    const other = this.peers[otherRole];
    const iceServers = await this.getIceServers();
    console.log(`[room] ${this.roomCode} hello ${role} platform=${String(msg.platform || "").slice(0, 20)} peer=${Boolean(other)} turn=${iceServers.some((x) => [].concat(x.urls).some((u) => String(u).startsWith("turn")))}`);

    this._send(conn, {
      type: "room_ready",
      version: PROTOCOL_VERSION,
      roomCode: this.roomCode,
      role,
      iceServers,
      peerConnected: Boolean(other),
      peerName: other?.name ?? "",
      peerPlatform: other?.platform ?? "",
      peerAvatar: other?.avatar ?? "",
      state: this.latestState,
    });

    if (other) {
      this._send(other, {
        type: "peer_joined",
        role,
        name,
        platform,
        avatar,
      });
      if (role === "guest") {
        // Send cached authoritative state immediately to newly joined Guest
        this._send(conn, this.latestState);
      }
    }
  }

  handleClose(conn) {
    const role = conn.role;
    if (role !== "host" && role !== "guest") return;
    if (this.peers[role] !== conn) return;

    this.peers[role] = null;
    conn.role = null;

    if (role === "guest") {
      // Safety: if Guest disconnects mid-turn, revert cached turn to Host
      this.latestState = createDefaultDuoState({
        ...this.latestState,
        turn: "host",
      });
    }

    const otherRole = role === "host" ? "guest" : "host";
    const other = this.peers[otherRole];
    if (other) {
      this._send(other, {
        type: "peer_left",
        role,
      });
    }
  }
}
