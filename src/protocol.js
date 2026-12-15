/**
 * Valkyr Duo Protocol v1 (`valkyr-duo-v1`)
 * Shared constants, validation, room codes, and input arbitration helpers
 * matched identically across Web Guest, Cloudflare/Node Relay, macOS Desktop (Rust), and Android (Kotlin).
 */

export const PROTOCOL_VERSION = 1;
export const ROOM_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const ROOM_CODE_LENGTH = 6;
export const GUEST_WATCHDOG_MS = 1500;

export const DUO_MODES = Object.freeze(["relay", "copilot", "player2"]);
export const DUO_TURNS = Object.freeze(["host", "guest"]);
export const VIDEO_MODES = Object.freeze(["webrtc", "controller_only"]);

/**
 * Standard XInput button bitmask (identical across GFN, Desktop SDL/Rust, Android, and Web).
 */
export const XINPUT_BUTTONS = Object.freeze({
  DPAD_UP: 0x0001,
  DPAD_DOWN: 0x0002,
  DPAD_LEFT: 0x0004,
  DPAD_RIGHT: 0x0008,
  START: 0x0010,
  BACK: 0x0020,
  LEFT_THUMB: 0x0040,
  RIGHT_THUMB: 0x0080,
  LEFT_SHOULDER: 0x0100,
  RIGHT_SHOULDER: 0x0200,
  GUIDE: 0x0400,
  A: 0x1000,
  B: 0x2000,
  X: 0x4000,
  Y: 0x8000,
});

export const NEUTRAL_GAMEPAD = Object.freeze({
  buttons: 0,
  lt: 0,
  rt: 0,
  lx: 0,
  ly: 0,
  rx: 0,
  ry: 0,
});

export const DEFAULT_ICE_SERVERS = Object.freeze([
  { urls: ["stun:stun.cloudflare.com:3478"] },
  { urls: ["stun:stun.l.google.com:19302"] },
  { urls: ["stun:stun1.l.google.com:19302"] },
]);

/**
 * Normalize and validate a 6-character room code.
 */
export function normalizeRoomCode(raw) {
  if (typeof raw !== "string") return "";
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  if (cleaned.length < 4 || cleaned.length > 12) return "";
  return cleaned;
}

/**
 * Generate a 6-character human-friendly room code (excludes ambiguous 0/O/1/I/L).
 */
export function generateRoomCode(randomBytesFn) {
  const bytes = new Uint8Array(ROOM_CODE_LENGTH);
  if (typeof randomBytesFn === "function") {
    randomBytesFn(bytes);
  } else if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = "";
  for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
    out += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return out;
}

/** Avatar ids name pictures bundled in every app (e.g. "cat-1"); never URLs or markup. */
export function sanitizeAvatarId(value) {
  return typeof value === "string" && /^[a-z0-9-]{1,32}$/.test(value) ? value : "";
}

export function sanitizeDisplayName(name, fallback) {
  if (typeof name !== "string") return fallback;
  const trimmed = name.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 28);
  return trimmed || fallback;
}

export function createDefaultDuoState(overrides = {}) {
  return {
    type: "duo_state",
    version: PROTOCOL_VERSION,
    mode: DUO_MODES.includes(overrides.mode) ? overrides.mode : "relay",
    turn: DUO_TURNS.includes(overrides.turn) ? overrides.turn : "host",
    hostName: sanitizeDisplayName(overrides.hostName, "Anfitrión"),
    guestName: sanitizeDisplayName(overrides.guestName, "Invitado"),
    hostChar: sanitizeDisplayName(overrides.hostChar, ""),
    guestChar: sanitizeDisplayName(overrides.guestChar, ""),
    gameTitle: sanitizeDisplayName(overrides.gameTitle, ""),
    videoMode: VIDEO_MODES.includes(overrides.videoMode) ? overrides.videoMode : "webrtc",
    allowGuestKbMouse: Boolean(overrides.allowGuestKbMouse),
  };
}

/**
 * Fuse two analog stick axes for Co-Pilot mode:
 * Picks the higher-magnitude vector smoothly so both players can steer without
 * fighting a 50/50 averaged dead-zone.
 */
export function fuseStickPair(hostX, hostY, guestX, guestY) {
  const clampI16 = (v) => Math.max(-32767, Math.min(32767, Math.round(v)));
  const hMag = Math.hypot(hostX, hostY);
  const gMag = Math.hypot(guestX, guestY);
  if (hMag === 0 && gMag === 0) return [0, 0];
  if (hMag >= gMag) {
    return [clampI16(hostX), clampI16(hostY)];
  }
  return [clampI16(guestX), clampI16(guestY)];
}

/**
 * Fuse Host and Guest gamepad snapshots for Co-Pilot mode (Slot 0).
 */
export function fuseCoPilotGamepads(host, guest) {
  const h = host || NEUTRAL_GAMEPAD;
  const g = guest || NEUTRAL_GAMEPAD;
  const [lx, ly] = fuseStickPair(h.lx, h.ly, g.lx, g.ly);
  const [rx, ry] = fuseStickPair(h.rx, h.ry, g.rx, g.ry);
  return {
    buttons: ((h.buttons | g.buttons) & 0xffff) >>> 0,
    lt: Math.max(h.lt | 0, g.lt | 0) & 0xff,
    rt: Math.max(h.rt | 0, g.rt | 0) & 0xff,
    lx,
    ly,
    rx,
    ry,
  };
}

/**
 * Check if a keyboard virtual key + modifier chord is dangerous for Guest input
 * (Alt+F4, Win/Meta, Ctrl+Shift+Q, Ctrl+Alt+Del).
 */
export function isDangerousGuestKey(vk, mods = 0) {
  const ALT = 0x04;
  const CTRL = 0x02;
  const SHIFT = 0x01;
  const META = 0x08;
  if (vk === 0x5b || vk === 0x5c || (mods & META) !== 0) return true; // Meta/Win/Cmd
  if (vk === 0x73 && (mods & ALT) !== 0) return true; // Alt+F4
  if (vk === 0x51 && (mods & CTRL) !== 0 && (mods & SHIFT) !== 0) return true; // Ctrl+Shift+Q
  if (vk === 0x2e && (mods & CTRL) !== 0 && (mods & ALT) !== 0) return true; // Ctrl+Alt+Del
  if (vk === 0x09 && (mods & ALT) !== 0) return true; // Alt+Tab
  return false;
}

/**
 * Clamp and validate a normalized Laser Ping payload.
 */
export function sanitizeLaserPing(msg, senderRole) {
  const x = Number(msg.x);
  const y = Number(msg.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const color =
    typeof msg.color === "string" && /^#[0-9a-fA-F]{6}$/.test(msg.color)
      ? msg.color
      : senderRole === "host"
        ? "#FF3B5C"
        : "#38BDF8";
  return {
    type: "laser_ping",
    x: Math.max(0, Math.min(1, x)),
    y: Math.max(0, Math.min(1, y)),
    sender: senderRole,
    color,
    label: sanitizeDisplayName(msg.label, ""),
    ts: Date.now(),
  };
}

/**
 * Allowed message types relayed directly between Host and Guest peers.
 */
export const RELAYABLE_TYPES = new Set([
  "sdp_offer",
  "sdp_answer",
  "ice_candidate",
  "keyframe_request",
  "duo_state",
  "gamepad",
  "key",
  "mouse_rel",
  "mouse_btn",
  "mouse_wheel",
  "request_control",
  "request_response",
  "panic_handoff",
  "laser_ping",
  "ping",
  "pong",
]);
