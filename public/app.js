/**
 * Valkyr Duo Web Guest Client (`valkyr-duo-v1`)
 * Works zero-install on Windows PC, Mac, iPhone, iPad, and Android browsers.
 * Supports WebRTC H.264/HEVC/AV1 + Opus, 120Hz HTML5 Gamepad, Pointer Lock KB+M,
 * responsive multi-touch gamepad, Laser Pointer Ping, Pedir Mando, and ¡Sálvame! panic handoff.
 */

const XINPUT_STANDARD_MAP = [
  [0, 0x1000],  // A / Cross
  [1, 0x2000],  // B / Circle
  [2, 0x4000],  // X / Square
  [3, 0x8000],  // Y / Triangle
  [4, 0x0100],  // LB / L1
  [5, 0x0200],  // RB / R1
  [8, 0x0020],  // Back / View / Share
  [9, 0x0010],  // Start / Menu / Options
  [10, 0x0040], // L3
  [11, 0x0080], // R3
  [12, 0x0001], // D-Pad Up
  [13, 0x0002], // D-Pad Down
  [14, 0x0004], // D-Pad Left
  [15, 0x0008], // D-Pad Right
  [16, 0x0400], // Guide / Home
];

const DOM_CODE_TO_VK = {
  KeyA: 0x41, KeyB: 0x42, KeyC: 0x43, KeyD: 0x44, KeyE: 0x45, KeyF: 0x46,
  KeyG: 0x47, KeyH: 0x48, KeyI: 0x49, KeyJ: 0x4a, KeyK: 0x4b, KeyL: 0x4c,
  KeyM: 0x4d, KeyN: 0x4e, KeyO: 0x4f, KeyP: 0x50, KeyQ: 0x51, KeyR: 0x52,
  KeyS: 0x53, KeyT: 0x54, KeyU: 0x55, KeyV: 0x56, KeyW: 0x57, KeyX: 0x58,
  KeyY: 0x59, KeyZ: 0x5a,
  Digit0: 0x30, Digit1: 0x31, Digit2: 0x32, Digit3: 0x33, Digit4: 0x34,
  Digit5: 0x35, Digit6: 0x36, Digit7: 0x37, Digit8: 0x38, Digit9: 0x39,
  Enter: 0x0d, Escape: 0x1b, Backspace: 0x08, Tab: 0x09, Space: 0x20,
  ShiftLeft: 0xa0, ShiftRight: 0xa1, ControlLeft: 0xa2, ControlRight: 0xa3,
  AltLeft: 0xa4, AltRight: 0xa5,
  ArrowUp: 0x26, ArrowDown: 0x28, ArrowLeft: 0x25, ArrowRight: 0x27,
  F1: 0x70, F2: 0x71, F3: 0x72, F4: 0x73, F5: 0x74, F6: 0x75,
  F7: 0x76, F8: 0x77, F9: 0x78, F10: 0x79, F11: 0x7a, F12: 0x7b,
  Minus: 0xbd, Equal: 0xbb, BracketLeft: 0xdb, BracketRight: 0xdd,
  Backslash: 0xdc, Semicolon: 0xba, Quote: 0xde, Backquote: 0xc0,
  Comma: 0xbc, Period: 0xbe, Slash: 0xbf,
};

const $ = (id) => document.getElementById(id);

const ui = {
  joinScreen: $("joinScreen"),
  sessionScreen: $("sessionScreen"),
  joinForm: $("joinForm"),
  roomCodeInput: $("roomCodeInput"),
  nicknameInput: $("nicknameInput"),
  controllerOnlyInput: $("controllerOnlyInput"),
  joinError: $("joinError"),
  lobbyGamepadStatus: $("lobbyGamepadStatus"),
  videoStage: $("videoStage"),
  streamVideo: $("streamVideo"),
  controllerOnlyBackdrop: $("controllerOnlyBackdrop"),
  coGameTitle: $("coGameTitle"),
  coHint: $("coHint"),
  coLivePad: $("coLivePad"),
  waitingOverlay: $("waitingOverlay"),
  waitingTitle: $("waitingTitle"),
  waitingSub: $("waitingSub"),
  unmuteBtn: $("unmuteBtn"),
  laserLayer: $("laserLayer"),
  turnBanner: $("turnBanner"),
  turnPill: $("turnPill"),
  turnPillText: $("turnPillText"),
  roomTag: $("roomTag"),
  rttText: $("rttText"),
  transportText: $("transportText"),
  requestControlBtn: $("requestControlBtn"),
  panicBtn: $("panicBtn"),
  laserToggleBtn: $("laserToggleBtn"),
  kbMouseBtn: $("kbMouseBtn"),
  touchToggleBtn: $("touchToggleBtn"),
  fullscreenBtn: $("fullscreenBtn"),
  leaveBtn: $("leaveBtn"),
  avatarBtn: $("avatarBtn"),
  hostAvatar: $("hostAvatar"),
  avatarPreview: $("avatarPreview"),
  avatarDialog: $("avatarDialog"),
  avatarGrid: $("avatarGrid"),
  avatarDoneBtn: $("avatarDoneBtn"),
  resumeCard: $("resumeCard"),
  resumeTitle: $("resumeTitle"),
  resumeBtn: $("resumeBtn"),
  reconnectBanner: $("reconnectBanner"),
  reconnectText: $("reconnectText"),
  reconnectCancelBtn: $("reconnectCancelBtn"),
  leaveConfirm: $("leaveConfirm"),
  leaveStayBtn: $("leaveStayBtn"),
  leaveGoBtn: $("leaveGoBtn"),
  touchOverlay: $("touchOverlay"),
  leftStickZone: $("leftStickZone"),
  leftStickBase: $("leftStickBase"),
  leftStickKnob: $("leftStickKnob"),
  rightStickZone: $("rightStickZone"),
  rightStickBase: $("rightStickBase"),
  rightStickKnob: $("rightStickKnob"),
  toast: $("toast"),
};

const state = {
  roomCode: "",
  nickname: "",
  controllerOnly: false,
  ws: null,
  pc: null,
  dc: null,
  inputDc: null,
  inputReady: false,
  iceServers: [],
  pendingIce: [],
  hostConnected: false,
  duo: {
    mode: "relay",
    turn: "host",
    hostName: "Anfitrión",
    guestName: "Invitado",
    hostChar: "",
    guestChar: "",
    gameTitle: "",
    videoMode: "webrtc",
    allowGuestKbMouse: false,
  },
  laserMode: false,
  touchVisible: false,
  rttMs: null,
  pingTimer: null,
  gamepadTimer: null,
  seq: 0,
  lastSentPad: { buttons: 0, lt: 0, rt: 0, lx: 0, ly: 0, rx: 0, ry: 0 },
  lastPadSentAt: 0,
  touchPad: { buttons: 0, lt: 0, rt: 0, lx: 0, ly: 0, rx: 0, ry: 0 },
  toastTimer: null,
  bannerTimer: null,
  pendingRequest: false,
};

function isTouchDevice() {
  return (
    "ontouchstart" in window ||
    navigator.maxTouchPoints > 0 ||
    window.matchMedia("(pointer: coarse)").matches
  );
}

function showToast(msg, durationMs = 2600) {
  ui.toast.textContent = msg;
  ui.toast.hidden = false;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    ui.toast.hidden = true;
  }, durationMs);
}

function showTurnBanner(msg, accent = "#10B981") {
  ui.turnBanner.textContent = msg;
  ui.turnBanner.style.borderColor = accent;
  ui.turnBanner.hidden = false;
  clearTimeout(state.bannerTimer);
  state.bannerTimer = setTimeout(() => {
    ui.turnBanner.hidden = true;
  }, 2100);
}

function renderLaserPing(x, y, color = "#38BDF8", label = "") {
  const el = document.createElement("div");
  el.className = "laser-ping";
  el.style.left = `${(x * 100).toFixed(2)}%`;
  el.style.top = `${(y * 100).toFixed(2)}%`;
  el.style.setProperty("--ping-color", color);

  const ring = document.createElement("div");
  ring.className = "laser-ring";
  const dot = document.createElement("div");
  dot.className = "laser-dot";
  el.appendChild(ring);
  el.appendChild(dot);

  if (label) {
    const tag = document.createElement("div");
    tag.className = "laser-label";
    tag.textContent = label;
    el.appendChild(tag);
  }

  ui.laserLayer.appendChild(el);
  setTimeout(() => el.remove(), 2200);
}

function canGuestControl() {
  if (!state.hostConnected) return false;
  if (state.duo.mode === "copilot" || state.duo.mode === "player2") return true;
  return state.duo.turn === "guest";
}

function updateDuoHud(announceChange = false, prevDuo = null) {
  const d = state.duo;
  const active = canGuestControl();
  ui.turnPill.className = "turn-pill";

  if (!state.hostConnected) {
    ui.turnPill.classList.add("state-watch");
    ui.turnPillText.textContent = "Esperando al anfitrión...";
  } else if (d.mode === "copilot") {
    ui.turnPill.classList.add("state-copilot");
    const tag = d.guestChar ? ` · ${d.guestChar}` : "";
    ui.turnPillText.textContent = `🤝 Copiloto activo${tag}`;
  } else if (d.mode === "player2") {
    ui.turnPill.classList.add("state-p2");
    const tag = d.guestChar ? ` · ${d.guestChar}` : "";
    ui.turnPillText.textContent = `🎮 Jugador 2${tag}`;
  } else if (d.turn === "guest") {
    ui.turnPill.classList.add("state-active");
    const charLabel = d.guestChar || state.nickname || "Tu turno";
    ui.turnPillText.textContent = `🎮 Tu turno · ${charLabel}`;
  } else {
    ui.turnPill.classList.add("state-watch");
    const hostLabel = d.hostChar || d.hostName || "Anfitrión";
    ui.turnPillText.textContent = `👀 Turno de ${hostLabel}`;
  }

  ui.requestControlBtn.hidden = !(state.hostConnected && d.mode === "relay" && d.turn === "host");
  ui.panicBtn.hidden = !(state.hostConnected && d.mode === "relay" && d.turn === "guest");
  ui.kbMouseBtn.hidden = !(state.hostConnected && active && d.allowGuestKbMouse && !isTouchDevice());

  const showControllerOnly = state.controllerOnly || d.videoMode === "controller_only";
  ui.controllerOnlyBackdrop.hidden = !showControllerOnly;
  if (showControllerOnly) {
    ui.waitingOverlay.hidden = true;
    ui.coGameTitle.textContent = d.gameTitle
      ? `${d.gameTitle} — Modo Solo Mando`
      : "Valkyr Duo — Modo Solo Mando";
    ui.coHint.textContent = active
      ? "Tienes el control activo. Usa tu mando Bluetooth/USB o los controles táctiles."
      : `Viendo el turno de ${d.hostChar || d.hostName}. Toca "Pedir mando" cuando quieras entrar.`;
  }

  ui.transportText.textContent =
    state.dc && state.dc.readyState === "open" ? "P2P" : "WSS";

  if (announceChange && prevDuo) {
    if (prevDuo.turn !== d.turn && d.mode === "relay") {
      if (d.turn === "guest") {
        const who = d.guestChar ? ` (${d.guestChar})` : "";
        showTurnBanner(`🎮 ¡Es tu turno${who}!`, "#10B981");
        if (navigator.vibrate) navigator.vibrate([30, 40, 50]);
      } else {
        const who = d.hostChar || d.hostName;
        showTurnBanner(`🔄 Turno de ${who}`, "#F59E0B");
      }
    } else if (prevDuo.mode !== d.mode) {
      const names = {
        relay: "Modo Relevo (Turnos)",
        copilot: "Modo Copiloto (Ambos controlan)",
        player2: "Modo Jugador 2 (Co-op)",
      };
      showTurnBanner(`⚡ ${names[d.mode] || d.mode}`, "#8B5CF6");
    }
  }
}

function isNeutralPad(p) {
  return !p.buttons && !p.lt && !p.rt && !p.lx && !p.ly && !p.rx && !p.ry;
}

function sendControl(payload) {
  const raw = JSON.stringify(payload);
  // Full gamepad states and relative mouse moves are superseded by the next message: send them on the
  // unordered, no-retransmit channel so a lost packet never stalls the inputs behind it. A neutral pad
  // stays reliable so a lost "release" can't leave a button held.
  const continuous = (payload.type === "gamepad" && !isNeutralPad(payload)) || payload.type === "mouse_rel";
  if (continuous && state.inputReady && state.inputDc && state.inputDc.readyState === "open") {
    try {
      state.inputDc.send(raw);
      return;
    } catch {
      // Fall through to the reliable channel
    }
  }
  if (state.dc && state.dc.readyState === "open") {
    try {
      state.dc.send(raw);
      return;
    } catch {
      // Fall through to WSS
    }
  }
  if (state.ws && state.ws.readyState === WebSocket.OPEN) {
    state.ws.send(raw);
  }
}

function sendSignal(payload) {
  if (state.ws && state.ws.readyState === WebSocket.OPEN) {
    state.ws.send(JSON.stringify(payload));
  }
}

/* ==================== WEBRTC RECEIVER ==================== */
function cleanupPeer() {
  if (state.dc) {
    try { state.dc.close(); } catch {}
    state.dc = null;
  }
  if (state.pc) {
    try { state.pc.close(); } catch {}
    state.pc = null;
  }
  state.pendingIce = [];
  ui.streamVideo.srcObject = null;
  ui.unmuteBtn.hidden = true;
}

function ensurePeerConnection() {
  if (state.pc) return state.pc;

  const pc = new RTCPeerConnection({
    iceServers: state.iceServers.length > 0 ? state.iceServers : [
      { urls: "stun:stun.cloudflare.com:3478" },
      { urls: "stun:stun.l.google.com:19302" },
    ],
    bundlePolicy: "max-bundle",
  });
  // Pre-negotiated (never announced) input channel on SCTP stream 42: unordered, no retransmits.
  // Used only after the host confirms it with "host_caps", so older hosts keep getting input reliably.
  state.inputReady = false;
  try {
    state.inputDc = pc.createDataChannel("valkyr-input", { negotiated: true, id: 42, ordered: false, maxRetransmits: 0 });
  } catch {
    state.inputDc = null;
  }
  state.pc = pc;

  pc.onicecandidate = (ev) => {
    if (ev.candidate) {
      sendSignal({
        type: "ice_candidate",
        candidate: ev.candidate.candidate,
        sdpMid: ev.candidate.sdpMid,
        sdpMLineIndex: ev.candidate.sdpMLineIndex,
      });
    }
  };

  pc.ondatachannel = (ev) => {
    attachDataChannel(ev.channel);
  };

  const remoteStream = new MediaStream();
  pc.ontrack = (ev) => {
    if (ev.receiver) {
      if ("playoutDelayHint" in ev.receiver) {
        try { ev.receiver.playoutDelayHint = 0.0; } catch {}
      }
      if ("jitterBufferTarget" in ev.receiver) {
        try { ev.receiver.jitterBufferTarget = 0; } catch {}
      }
    }
    remoteStream.addTrack(ev.track);
    ui.streamVideo.srcObject = remoteStream;
    ui.waitingOverlay.hidden = true;
    tryPlayVideo();
    sendSignal({ type: "keyframe_request" });
  };

  // Connection report for the relay logs (never relayed to the other peer).
  const reportDiag = async (event) => {
    try {
      const stats = await pc.getStats();
      const byId = new Map();
      stats.forEach((r) => byId.set(r.id, r));
      const cand = (id) => { const c = byId.get(id); return c ? `${c.candidateType}/${c.protocol}${c.relayProtocol ? "-" + c.relayProtocol : ""}` : "?"; };
      const count = (type) => { const out = {}; stats.forEach((r) => { if (r.type === type) out[r.candidateType] = (out[r.candidateType] || 0) + 1; }); return JSON.stringify(out); };
      const pairs = [];
      stats.forEach((r) => {
        if (r.type === "candidate-pair") pairs.push(`${cand(r.localCandidateId)}->${cand(r.remoteCandidateId)} ${r.state} nom=${r.nominated} req=${r.requestsSent} resp=${r.responsesReceived} rx=${r.bytesReceived} tx=${r.bytesSent}`);
      });
      let videoIn = "";
      stats.forEach((r) => { if (r.type === "inbound-rtp" && r.kind === "video") videoIn = `recv=${r.framesReceived} dec=${r.framesDecoded} drop=${r.framesDropped} bytes=${r.bytesReceived} impl=${r.decoderImplementation || ""} pli=${r.pliCount}`; });
      sendSignal({ type: "duo_diag", role: "guest-web", event, ice: pc.iceConnectionState, conn: pc.connectionState, local: count("local-candidate"), remote: count("remote-candidate"), pairs: pairs.slice(0, 10), videoIn });
    } catch {}
  };
  setTimeout(() => { if (state.pc === pc && !(document.getElementById("streamVideo")?.videoWidth > 0)) reportDiag("no_video_12s"); }, 12000);
  setTimeout(() => { if (state.pc === pc && !(document.getElementById("streamVideo")?.videoWidth > 0)) reportDiag("no_video_30s"); }, 30000);

  pc.onconnectionstatechange = () => {
    if (["connected", "failed", "disconnected"].includes(pc.connectionState)) reportDiag(`conn_${pc.connectionState}`);
    if (pc.connectionState === "connected") {
      ui.transportText.textContent = state.dc?.readyState === "open" ? "P2P" : "WebRTC";
    } else if (pc.connectionState === "failed" || pc.connectionState === "disconnected") {
      ui.transportText.textContent = "WSS";
    }
  };

  return pc;
}

function attachDataChannel(channel) {
  state.dc = channel;
  channel.onopen = () => {
    updateDuoHud(false);
  };
  channel.onclose = () => {
    if (state.dc === channel) state.dc = null;
    updateDuoHud(false);
  };
  channel.onmessage = (ev) => {
    if (typeof ev.data === "string") {
      try {
        handleDuoMessage(JSON.parse(ev.data));
      } catch {}
    }
  };
}

async function tryPlayVideo() {
  try {
    ui.streamVideo.muted = false;
    await ui.streamVideo.play();
    ui.unmuteBtn.hidden = true;
  } catch {
    // Autoplay blocked with sound; start muted and offer 1-tap unmute button
    try {
      ui.streamVideo.muted = true;
      await ui.streamVideo.play();
    } catch {}
    ui.unmuteBtn.hidden = false;
  }
}

async function handleSdpOffer(sdp) {
  if (state.controllerOnly) return;
  cleanupPeer();
  const pc = ensurePeerConnection();
  try {
    await pc.setRemoteDescription({ type: "offer", sdp });
    while (state.pendingIce.length > 0) {
      const c = state.pendingIce.shift();
      await pc.addIceCandidate(c).catch(() => {});
    }
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    sendSignal({ type: "sdp_answer", sdp: answer.sdp });
  } catch (err) {
    showToast(`WebRTC: ${err.message || err} (usando WSS para mando)`);
  }
}

async function handleIceCandidate(msg) {
  if (state.controllerOnly || !msg.candidate) return;
  const candidate = {
    candidate: msg.candidate,
    sdpMid: msg.sdpMid ?? "0",
    sdpMLineIndex: msg.sdpMLineIndex ?? 0,
  };
  if (state.pc && state.pc.remoteDescription) {
    await state.pc.addIceCandidate(candidate).catch(() => {});
  } else {
    state.pendingIce.push(candidate);
  }
}

/* ==================== SIGNALING & DUO EVENTS ==================== */
function handleDuoMessage(msg) {
  if (!msg || !msg.type) return;

  switch (msg.type) {
    case "room_ready": {
      state.iceServers = Array.isArray(msg.iceServers) ? msg.iceServers : [];
      state.hostConnected = Boolean(msg.peerConnected);
      if (msg.state) {
        state.duo = { ...state.duo, ...msg.state };
      }
      if (state.hostConnected) {
        if (msg.peerName) state.duo.hostName = msg.peerName;
        showHostAvatar(msg.peerAvatar);
        state.wasConnected = true;
        stopReconnect();
        saveLastRoom();
        ui.waitingTitle.textContent = `Conectado con ${msg.peerName || "Anfitrión"}`;
        ui.waitingSub.textContent = state.controllerOnly
          ? "Modo Solo Mando listo"
          : "Negociando video en baja latencia...";
      } else {
        ui.waitingTitle.textContent = `Sala ${state.roomCode}`;
        ui.waitingSub.textContent = "Esperando a que el anfitrión abra Valkyr Duo...";
      }
      updateDuoHud(false);
      break;
    }

    case "peer_joined": {
      if (msg.role === "host") {
        state.hostConnected = true;
        state.duo.hostName = msg.name || state.duo.hostName;
        showHostAvatar(msg.avatar);
        state.wasConnected = true;
        stopReconnect();
        saveLastRoom();
        ui.waitingTitle.textContent = `${state.duo.hostName} se conectó`;
        ui.waitingSub.textContent = "Recibiendo transmisión...";
        showToast(`${state.duo.hostName} está en línea`);
        updateDuoHud(false);
      }
      break;
    }

    case "peer_left": {
      if (msg.role === "host") {
        state.hostConnected = false;
        cleanupPeer();
        ui.waitingOverlay.hidden = state.controllerOnly;
        ui.waitingTitle.textContent = "El anfitrión se desconectó";
        ui.waitingSub.textContent = "Esperando reconexión...";
        showToast("El anfitrión salió de la sala");
        updateDuoHud(false);
      }
      break;
    }

    case "host_caps": {
      state.inputReady = msg.inputChannel === 42;
      break;
    }
    case "duo_state": {
      const prev = { ...state.duo };
      state.duo = { ...state.duo, ...msg };
      state.pendingRequest = false;
      ui.requestControlBtn.textContent = "✋ Pedir mando";
      ui.requestControlBtn.disabled = false;
      updateDuoHud(true, prev);
      break;
    }

    case "sdp_offer": {
      handleSdpOffer(msg.sdp);
      break;
    }

    case "ice_candidate": {
      handleIceCandidate(msg);
      break;
    }

    case "request_response": {
      state.pendingRequest = false;
      ui.requestControlBtn.textContent = "✋ Pedir mando";
      ui.requestControlBtn.disabled = false;
      if (msg.accepted) {
        showTurnBanner("🎮 ¡Te pasaron el mando!", "#10B981");
      } else {
        showToast(`${state.duo.hostName} pidió esperar un momento`);
      }
      break;
    }

    case "laser_ping": {
      const who = msg.sender === "host"
        ? (state.duo.hostChar || state.duo.hostName)
        : (state.duo.guestChar || state.nickname);
      renderLaserPing(msg.x, msg.y, msg.color || "#FF3B5C", msg.label || who);
      break;
    }

    case "ping": {
      sendControl({ type: "pong", ts: msg.ts });
      break;
    }

    case "pong": {
      if (typeof msg.ts === "number") {
        const rtt = Math.max(1, Math.round(Date.now() - msg.ts));
        state.rttMs = rtt;
        ui.rttText.textContent = `${rtt} ms`;
      }
      break;
    }

    case "error": {
      showToast(msg.message || "Error de sala");
      break;
    }
  }
}

/* ==================== 120HZ GAMEPAD + TOUCH FUSION ==================== */
function applyRadialDeadzone(x, y, dz = 0.08) {
  const mag = Math.hypot(x, y);
  if (mag <= dz) return [0, 0];
  const scaled = Math.min(1, (mag - dz) / (1 - dz));
  const factor = scaled / mag;
  return [
    Math.max(-32767, Math.min(32767, Math.round(x * factor * 32767))),
    Math.max(-32767, Math.min(32767, Math.round(y * factor * 32767))),
  ];
}

function sampleCombinedGamepad() {
  let buttons = state.touchPad.buttons;
  let lt = state.touchPad.lt;
  let rt = state.touchPad.rt;
  let lx = state.touchPad.lx;
  let ly = state.touchPad.ly;
  let rx = state.touchPad.rx;
  let ry = state.touchPad.ry;

  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  let connectedPad = null;
  for (const p of pads) {
    if (p && p.connected) {
      connectedPad = p;
      break;
    }
  }

  if (connectedPad) {
    for (const [idx, mask] of XINPUT_STANDARD_MAP) {
      if (connectedPad.buttons[idx]?.pressed) {
        buttons |= mask;
      }
    }
    const pLt = Math.round(Math.max(0, Math.min(1, connectedPad.buttons[6]?.value ?? 0)) * 255);
    const pRt = Math.round(Math.max(0, Math.min(1, connectedPad.buttons[7]?.value ?? 0)) * 255);
    if (pLt > lt) lt = pLt;
    if (pRt > rt) rt = pRt;

    // HTML5 Gamepad Y axis: -1 is UP, +1 is DOWN.
    // Valkyr Duo / XInput / GFN Y axis: +32767 is UP, -32767 is DOWN -> negate Y!
    const [plx, ply] = applyRadialDeadzone(
      connectedPad.axes[0] ?? 0,
      -(connectedPad.axes[1] ?? 0),
    );
    const [prx, pry] = applyRadialDeadzone(
      connectedPad.axes[2] ?? 0,
      -(connectedPad.axes[3] ?? 0),
    );
    if (Math.hypot(plx, ply) >= Math.hypot(lx, ly)) {
      lx = plx;
      ly = ply;
    }
    if (Math.hypot(prx, pry) >= Math.hypot(rx, ry)) {
      rx = prx;
      ry = pry;
    }
  }

  return { buttons, lt, rt, lx, ly, rx, ry };
}

function padEquals(a, b) {
  return (
    a.buttons === b.buttons &&
    a.lt === b.lt &&
    a.rt === b.rt &&
    a.lx === b.lx &&
    a.ly === b.ly &&
    a.rx === b.rx &&
    a.ry === b.ry
  );
}

function isPadNeutral(p) {
  return p.buttons === 0 && p.lt === 0 && p.rt === 0 && p.lx === 0 && p.ly === 0 && p.rx === 0 && p.ry === 0;
}

function pollGamepadTick() {
  if (!canGuestControl()) return;
  const snap = sampleCombinedGamepad();
  const now = performance.now();
  const changed = !padEquals(snap, state.lastSentPad);
  const keepaliveDue = !isPadNeutral(snap) && now - state.lastPadSentAt >= 220;

  if (changed || keepaliveDue) {
    state.lastSentPad = snap;
    state.lastPadSentAt = now;
    state.seq += 1;
    sendControl({
      type: "gamepad",
      ...snap,
      seq: state.seq,
    });
    if (!ui.controllerOnlyBackdrop.hidden) {
      ui.coLivePad.textContent = `BTN 0x${snap.buttons.toString(16).padStart(4, "0")} · LT ${snap.lt} · RT ${snap.rt} · L(${snap.lx},${snap.ly}) · R(${snap.rx},${snap.ry})`;
    }
  }
}

function sendNeutralGamepadNow() {
  state.touchPad = { buttons: 0, lt: 0, rt: 0, lx: 0, ly: 0, rx: 0, ry: 0 };
  const neutral = { buttons: 0, lt: 0, rt: 0, lx: 0, ly: 0, rx: 0, ry: 0 };
  state.lastSentPad = neutral;
  state.seq += 1;
  sendControl({ type: "gamepad", ...neutral, seq: state.seq });
}

/* ==================== TOUCH CONTROLS ==================== */
function setupTouchControls() {
  const btnEls = ui.touchOverlay.querySelectorAll(".t-btn");
  const activeBtnPointers = new Map();

  for (const el of btnEls) {
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      el.setPointerCapture(e.pointerId);
      el.classList.add("pressed");
      if (el.dataset.btn) {
        const mask = Number(el.dataset.btn);
        activeBtnPointers.set(e.pointerId, { type: "btn", mask, el });
        state.touchPad.buttons |= mask;
      } else if (el.dataset.trigger) {
        activeBtnPointers.set(e.pointerId, { type: "trigger", side: el.dataset.trigger, el });
        state.touchPad[el.dataset.trigger] = 255;
      }
      if (navigator.vibrate) navigator.vibrate(10);
      pollGamepadTick();
    });

    const release = (e) => {
      const info = activeBtnPointers.get(e.pointerId);
      if (!info) return;
      activeBtnPointers.delete(e.pointerId);
      info.el.classList.remove("pressed");
      if (info.type === "btn") {
        state.touchPad.buttons &= ~info.mask;
      } else {
        state.touchPad[info.side] = 0;
      }
      pollGamepadTick();
    };
    el.addEventListener("pointerup", release);
    el.addEventListener("pointercancel", release);
  }

  bindVirtualStick(ui.leftStickZone, ui.leftStickKnob, (nx, ny) => {
    state.touchPad.lx = Math.round(nx * 32767);
    state.touchPad.ly = Math.round(-ny * 32767); // Up = +32767
    pollGamepadTick();
  });

  bindVirtualStick(ui.rightStickZone, ui.rightStickKnob, (nx, ny) => {
    state.touchPad.rx = Math.round(nx * 32767);
    state.touchPad.ry = Math.round(-ny * 32767); // Up = +32767
    pollGamepadTick();
  });
}

function bindVirtualStick(zoneEl, knobEl, onChange) {
  let pointerId = null;
  let originX = 0;
  let originY = 0;
  const maxRadius = 42;

  zoneEl.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (pointerId !== null) return;
    pointerId = e.pointerId;
    zoneEl.setPointerCapture(pointerId);
    const rect = zoneEl.getBoundingClientRect();
    originX = rect.left + rect.width / 2;
    originY = rect.top + rect.height / 2;
    updateStick(e.clientX, e.clientY);
  });

  zoneEl.addEventListener("pointermove", (e) => {
    if (e.pointerId !== pointerId) return;
    e.preventDefault();
    updateStick(e.clientX, e.clientY);
  });

  const end = (e) => {
    if (e.pointerId !== pointerId) return;
    pointerId = null;
    knobEl.style.transform = "translate(0px, 0px)";
    onChange(0, 0);
  };
  zoneEl.addEventListener("pointerup", end);
  zoneEl.addEventListener("pointercancel", end);

  function updateStick(cx, cy) {
    const dx = cx - originX;
    const dy = cy - originY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxRadius);
    const angle = Math.atan2(dy, dx);
    const px = Math.cos(angle) * clamped;
    const py = Math.sin(angle) * clamped;
    knobEl.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;
    onChange(px / maxRadius, py / maxRadius);
  }
}

/* ==================== KEYBOARD & MOUSE (POINTER LOCK) ==================== */
function modifierBits(e) {
  let mods = 0;
  if (e.shiftKey) mods |= 0x01;
  if (e.ctrlKey) mods |= 0x02;
  if (e.altKey) mods |= 0x04;
  if (e.metaKey) mods |= 0x08;
  return mods;
}

function mapMouseButton(button) {
  switch (button) {
    case 0: return 1; // Left
    case 1: return 2; // Middle
    case 2: return 3; // Right
    case 3: return 4; // X1
    case 4: return 5; // X2
    default: return 0;
  }
}

function setupKbMouseForwarding() {
  window.addEventListener("keydown", (e) => {
    if (document.pointerLockElement !== ui.videoStage) return;
    if (!canGuestControl() || !state.duo.allowGuestKbMouse) return;
    const vk = DOM_CODE_TO_VK[e.code];
    if (!vk) return;
    if (e.repeat) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    sendControl({ type: "key", vk, mods: modifierBits(e), down: true });
  });

  window.addEventListener("keyup", (e) => {
    if (document.pointerLockElement !== ui.videoStage) return;
    if (!canGuestControl() || !state.duo.allowGuestKbMouse) return;
    const vk = DOM_CODE_TO_VK[e.code];
    if (!vk) return;
    e.preventDefault();
    sendControl({ type: "key", vk, mods: modifierBits(e), down: false });
  });

  ui.videoStage.addEventListener("mousemove", (e) => {
    if (document.pointerLockElement !== ui.videoStage) return;
    if (!canGuestControl() || !state.duo.allowGuestKbMouse) return;
    const dx = Math.max(-32767, Math.min(32767, Math.round(e.movementX || 0)));
    const dy = Math.max(-32767, Math.min(32767, Math.round(e.movementY || 0)));
    if (dx !== 0 || dy !== 0) {
      sendControl({ type: "mouse_rel", dx, dy });
    }
  });

  ui.videoStage.addEventListener("mousedown", (e) => {
    if (document.pointerLockElement !== ui.videoStage) return;
    if (!canGuestControl() || !state.duo.allowGuestKbMouse) return;
    const btn = mapMouseButton(e.button);
    if (btn) sendControl({ type: "mouse_btn", button: btn, down: true });
  });

  ui.videoStage.addEventListener("mouseup", (e) => {
    if (document.pointerLockElement !== ui.videoStage) return;
    if (!canGuestControl() || !state.duo.allowGuestKbMouse) return;
    const btn = mapMouseButton(e.button);
    if (btn) sendControl({ type: "mouse_btn", button: btn, down: false });
  });

  ui.videoStage.addEventListener("wheel", (e) => {
    if (document.pointerLockElement !== ui.videoStage) return;
    if (!canGuestControl() || !state.duo.allowGuestKbMouse) return;
    e.preventDefault();
    sendControl({
      type: "mouse_wheel",
      dx: Math.round(-e.deltaX),
      dy: Math.round(-e.deltaY),
    });
  }, { passive: false });

  ui.videoStage.addEventListener("contextmenu", (e) => {
    if (document.pointerLockElement === ui.videoStage) e.preventDefault();
  });

  document.addEventListener("pointerlockchange", () => {
    const locked = document.pointerLockElement === ui.videoStage;
    ui.kbMouseBtn.classList.toggle("active", locked);
    if (locked) showToast("Ratón/Teclado capturado · Pulsa ESC para soltar");
  });
}

/* ==================== PROFILE: NAME + AVATAR ==================== */
// The avatar atlas ships with every client (public/avatars.js); peers exchange only the id.
const AVATARS = globalThis.VALKYR_AVATARS || null;
const AVATAR_KEY = "valkyr_duo_avatar";

function paintAvatar(el, id) {
  if (!el) return;
  const idx = AVATARS ? AVATARS.ids.indexOf(id) : -1;
  if (idx < 0) {
    el.style.backgroundImage = "";
    return;
  }
  const cols = AVATARS.cols;
  const rows = Math.ceil(AVATARS.ids.length / cols);
  el.style.backgroundImage = `url("${AVATARS.atlas}")`;
  el.style.backgroundSize = `${cols * 100}% ${rows * 100}%`;
  el.style.backgroundPosition = `${(idx % cols) / Math.max(1, cols - 1) * 100}% ${Math.floor(idx / cols) / Math.max(1, rows - 1) * 100}%`;
}

function loadAvatar() {
  let id = "";
  try { id = localStorage.getItem(AVATAR_KEY) || ""; } catch {}
  if (AVATARS && !AVATARS.ids.includes(id)) {
    id = AVATARS.ids[Math.floor(Math.random() * AVATARS.ids.length)];
    try { localStorage.setItem(AVATAR_KEY, id); } catch {}
  }
  return id;
}

function chooseAvatar(id) {
  state.avatar = id;
  try { localStorage.setItem(AVATAR_KEY, id); } catch {}
  paintAvatar(ui.avatarPreview, id);
  for (const b of ui.avatarGrid.querySelectorAll(".avatar-option")) b.setAttribute("aria-selected", String(b.dataset.id === id));
}

function buildAvatarGrid() {
  if (!AVATARS) {
    ui.avatarBtn.hidden = true;
    return;
  }
  ui.avatarGrid.replaceChildren(...AVATARS.ids.map((id) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "avatar-option";
    b.dataset.id = id;
    b.setAttribute("role", "option");
    b.setAttribute("aria-label", id.replace(/-(\d+)$/, " $1"));
    const face = document.createElement("span");
    face.className = "avatar";
    paintAvatar(face, id);
    b.append(face);
    b.addEventListener("click", () => {
      chooseAvatar(id);
      closeAvatarDialog();
    });
    return b;
  }));
}

function showHostAvatar(id) {
  const known = Boolean(id && AVATARS && AVATARS.ids.includes(id));
  ui.hostAvatar.hidden = !known;
  if (known) paintAvatar(ui.hostAvatar, id);
}

function openAvatarDialog() {
  ui.avatarDialog.hidden = false;
  (ui.avatarGrid.querySelector('[aria-selected="true"]') || ui.avatarGrid.firstElementChild)?.focus();
}

function closeAvatarDialog() {
  ui.avatarDialog.hidden = true;
  ui.avatarBtn.focus();
}

/* ==================== LAST ROOM & RECONNECT ==================== */
// Leaving by accident must be easy to undo: remember the last room for 12 h, ask before leaving and
// retry on its own for ~30 s when the connection drops without the guest choosing to leave.
const LAST_ROOM_KEY = "valkyr_duo_last_room";
const LAST_ROOM_MAX_AGE_MS = 12 * 60 * 60 * 1000;
const RECONNECT_ATTEMPTS = 8;
const RECONNECT_INTERVAL_MS = 4000;

function loadLastRoom() {
  try {
    const raw = JSON.parse(localStorage.getItem(LAST_ROOM_KEY) || "null");
    if (!raw || !raw.code || typeof raw.at !== "number") return null;
    const age = Date.now() - raw.at;
    return age >= 0 && age <= LAST_ROOM_MAX_AGE_MS ? raw : null;
  } catch {
    return null;
  }
}

function saveLastRoom() {
  try {
    localStorage.setItem(LAST_ROOM_KEY, JSON.stringify({ code: state.roomCode, host: state.duo.hostName || "", at: Date.now() }));
  } catch {}
}

function renderResumeCard() {
  const last = loadLastRoom();
  ui.resumeCard.hidden = !last;
  if (last) ui.resumeTitle.textContent = `Sala de ${last.host || "tu anfitrión"} · ${last.code}`;
}

function stopReconnect() {
  clearTimeout(state.reconnectTimer);
  state.reconnectTimer = null;
  state.reconnectAttempts = 0;
  ui.reconnectBanner.hidden = true;
}

function scheduleReconnect() {
  if (state.userLeft || !state.wasConnected) return;
  if (state.reconnectAttempts >= RECONNECT_ATTEMPTS) {
    stopReconnect();
    showToast("No se pudo reconectar. Toca «Reconectar» cuando la sala vuelva.");
    leaveRoom(true);
    return;
  }
  state.reconnectAttempts += 1;
  ui.reconnectText.textContent = `Reconectando con ${state.duo.hostName || "el anfitrión"}…`;
  ui.reconnectBanner.hidden = false;
  clearTimeout(state.reconnectTimer);
  state.reconnectTimer = setTimeout(() => {
    cleanupPeer();
    connectRoom(state.roomCode, state.nickname, state.controllerOnly, true);
  }, RECONNECT_INTERVAL_MS);
}

function askLeave() {
  ui.leaveConfirm.hidden = false;
  ui.leaveStayBtn.focus();
}

/* ==================== SESSION LIFECYCLE ==================== */
function connectRoom(roomCode, nickname, controllerOnly, isRetry = false) {
  if (!isRetry) {
    state.userLeft = false;
    state.wasConnected = false;
    stopReconnect();
  }
  state.roomCode = roomCode;
  state.nickname = nickname || "Invitada";
  state.controllerOnly = controllerOnly;
  state.hostConnected = false;

  try {
    localStorage.setItem("valkyr_duo_name", state.nickname);
  } catch {}

  ui.joinScreen.hidden = true;
  ui.sessionScreen.hidden = false;
  ui.roomTag.textContent = roomCode;
  ui.waitingOverlay.hidden = controllerOnly;
  ui.waitingTitle.textContent = `Conectando a ${roomCode}...`;
  ui.waitingSub.textContent = "Estableciendo enlace Valkyr Duo";

  state.touchVisible = isTouchDevice();
  ui.touchOverlay.hidden = !state.touchVisible;
  ui.touchToggleBtn.classList.toggle("active", state.touchVisible);

  const wsProto = window.location.protocol === "https:" ? "wss:" : "ws:";
  const wsUrl = `${wsProto}//${window.location.host}/ws/${encodeURIComponent(roomCode)}`;
  const ws = new WebSocket(wsUrl);
  state.ws = ws;

  ws.onopen = () => {
    ws.send(JSON.stringify({
      type: "hello",
      role: "guest",
      name: state.nickname,
      avatar: state.avatar || "",
      platform: isTouchDevice() ? "web-mobile" : "web-desktop",
    }));
  };

  ws.onmessage = (ev) => {
    try {
      handleDuoMessage(JSON.parse(ev.data));
    } catch {}
  };

  ws.onclose = () => {
    if (state.ws === ws) {
      if (!state.userLeft && state.wasConnected) {
        scheduleReconnect();
      } else {
        showToast("Conexión cerrada");
      }
    }
  };

  ws.onerror = () => {
    showToast("Error de conexión con la sala");
  };

  clearInterval(state.pingTimer);
  state.pingTimer = setInterval(() => {
    sendControl({ type: "ping", ts: Date.now() });
  }, 2000);

  clearInterval(state.gamepadTimer);
  state.gamepadTimer = setInterval(pollGamepadTick, 8); // ~120Hz polling
}

function leaveRoom(keepReconnectState = false) {
  state.userLeft = true;
  if (!keepReconnectState) stopReconnect();
  ui.leaveConfirm.hidden = true;
  sendNeutralGamepadNow();
  clearInterval(state.pingTimer);
  clearInterval(state.gamepadTimer);
  cleanupPeer();
  if (state.ws) {
    const ws = state.ws;
    state.ws = null;
    try { ws.close(); } catch {}
  }
  if (document.pointerLockElement) {
    try { document.exitPointerLock(); } catch {}
  }
  ui.sessionScreen.hidden = true;
  ui.joinScreen.hidden = false;
  renderResumeCard();
}

/* ==================== UI EVENTS ==================== */
function updateLobbyGamepadStatus() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const active = Array.from(pads).find((p) => p && p.connected);
  if (active) {
    ui.lobbyGamepadStatus.textContent = `🎮 Mando detectado: ${active.id.slice(0, 38)}`;
    ui.lobbyGamepadStatus.className = "pill-muted pill-connected";
  } else {
    ui.lobbyGamepadStatus.textContent = "🎮 Conecta un mando Bluetooth/USB o usa controles táctiles";
    ui.lobbyGamepadStatus.className = "pill-muted";
  }
}

window.addEventListener("gamepadconnected", () => {
  updateLobbyGamepadStatus();
  showToast("🎮 Mando conectado");
});
window.addEventListener("gamepaddisconnected", () => {
  updateLobbyGamepadStatus();
  sendNeutralGamepadNow();
  showToast("Mando desconectado");
});

ui.joinForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const code = ui.roomCodeInput.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length < 4) {
    ui.joinError.textContent = "Ingresa un código de sala válido (ej: VK492X).";
    ui.joinError.hidden = false;
    return;
  }
  const name = ui.nicknameInput.value.trim();
  if (!name) {
    ui.joinError.textContent = "Escribe tu nombre para que tu pareja sepa quién eres.";
    ui.joinError.hidden = false;
    ui.nicknameInput.focus();
    return;
  }
  ui.joinError.hidden = true;
  connectRoom(code, name, ui.controllerOnlyInput.checked);
});

ui.unmuteBtn.addEventListener("click", async () => {
  ui.streamVideo.muted = false;
  try { await ui.streamVideo.play(); } catch {}
  ui.unmuteBtn.hidden = true;
});

ui.requestControlBtn.addEventListener("click", () => {
  if (state.pendingRequest) return;
  state.pendingRequest = true;
  ui.requestControlBtn.textContent = "⏳ Pidiendo...";
  ui.requestControlBtn.disabled = true;
  sendControl({
    type: "request_control",
    message: `${state.nickname} pide el mando`,
  });
  showToast("Solicitud enviada al anfitrión");
  setTimeout(() => {
    if (state.pendingRequest) {
      state.pendingRequest = false;
      ui.requestControlBtn.textContent = "Pedir mando";
      ui.requestControlBtn.disabled = false;
    }
  }, 8000);
});

ui.panicBtn.addEventListener("click", () => {
  sendNeutralGamepadNow();
  sendControl({ type: "panic_handoff", reason: "salvame" });
  if (navigator.vibrate) navigator.vibrate([50, 30, 80]);
  showTurnBanner(`¡Sálvame! Control devuelto a ${state.duo.hostName}`, "#FF3B5C");
});

ui.laserToggleBtn.addEventListener("click", () => {
  state.laserMode = !state.laserMode;
  ui.laserToggleBtn.classList.toggle("active", state.laserMode);
  ui.videoStage.classList.toggle("laser-active", state.laserMode);
  if (state.laserMode) {
    showToast("Modo Láser activo: toca el video para señalar");
  }
});

ui.videoStage.addEventListener("pointerdown", (e) => {
  if (!state.laserMode) return;
  if (e.target.closest(".duo-top-hud") || e.target.closest(".touch-overlay")) return;
  const rect = ui.videoStage.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
  const label = state.duo.guestChar || state.nickname;
  renderLaserPing(x, y, "#38BDF8", label);
  sendControl({ type: "laser_ping", x, y, color: "#38BDF8", label });
});

ui.kbMouseBtn.addEventListener("click", () => {
  if (document.pointerLockElement === ui.videoStage) {
    document.exitPointerLock();
  } else if (ui.videoStage.requestPointerLock) {
    ui.videoStage.requestPointerLock();
  }
});

ui.touchToggleBtn.addEventListener("click", () => {
  state.touchVisible = !state.touchVisible;
  ui.touchOverlay.hidden = !state.touchVisible;
  ui.touchToggleBtn.classList.toggle("active", state.touchVisible);
});

ui.fullscreenBtn.addEventListener("click", () => {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
});

ui.leaveBtn.addEventListener("click", askLeave);
ui.leaveStayBtn.addEventListener("click", () => { ui.leaveConfirm.hidden = true; });
ui.leaveGoBtn.addEventListener("click", () => leaveRoom());
ui.leaveConfirm.addEventListener("keydown", (e) => { if (e.key === "Escape") ui.leaveConfirm.hidden = true; });
ui.reconnectCancelBtn.addEventListener("click", () => leaveRoom());
ui.resumeBtn.addEventListener("click", () => {
  const last = loadLastRoom();
  if (!last) return renderResumeCard();
  connectRoom(last.code, ui.nicknameInput.value.trim() || state.nickname, state.controllerOnly);
});
// Closing or reloading the tab mid-game asks first (the browser shows its own prompt).
window.addEventListener("beforeunload", (e) => {
  if (!ui.sessionScreen.hidden && !state.userLeft) {
    e.preventDefault();
    e.returnValue = "";
  }
});

/* ==================== BOOTSTRAP ==================== */
function updateAndroidAppDeepLink() {
  const link = $("openAndroidAppLink");
  if (!link) return;
  const isAndroid = /Android/i.test(navigator.userAgent || "");
  const code = (ui.roomCodeInput.value || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (isAndroid && code.length >= 4 && window.location.origin.startsWith("http")) {
    link.href = `valkyrplay://duo/${encodeURIComponent(code)}?relay=${encodeURIComponent(window.location.origin)}`;
    link.hidden = false;
  } else {
    link.hidden = true;
  }
}

function init() {
  setupTouchControls();
  setupKbMouseForwarding();
  updateLobbyGamepadStatus();

  try {
    const saved = localStorage.getItem("valkyr_duo_name");
    if (saved) ui.nicknameInput.value = saved;
  } catch {}

  const pathMatch = window.location.pathname.match(/\/join\/([A-Za-z0-9]{4,12})/i);
  const queryCode = new URLSearchParams(window.location.search).get("code");
  const initialCode = (pathMatch?.[1] || queryCode || "").toUpperCase();
  if (initialCode) {
    ui.roomCodeInput.value = initialCode;
  }
  updateAndroidAppDeepLink();
  ui.roomCodeInput.addEventListener("input", updateAndroidAppDeepLink);
  renderResumeCard();
  buildAvatarGrid();
  chooseAvatar(loadAvatar());
  ui.avatarBtn.addEventListener("click", openAvatarDialog);
  ui.avatarDoneBtn.addEventListener("click", closeAvatarDialog);
  ui.avatarDialog.addEventListener("click", (e) => { if (e.target === ui.avatarDialog) closeAvatarDialog(); });
  ui.avatarDialog.addEventListener("keydown", (e) => { if (e.key === "Escape") closeAvatarDialog(); });
}

init();
