import assert from "node:assert/strict";
import test from "node:test";
import {
  XINPUT_BUTTONS,
  fuseCoPilotGamepads,
  generateRoomCode,
  isDangerousGuestKey,
  normalizeRoomCode,
} from "../src/protocol.js";
import { DuoRoomCore } from "../src/room-logic.js";
import { createValkyrDuoServer } from "../server.mjs";

test("room code normalization & generation exclude ambiguous characters", () => {
  assert.equal(normalizeRoomCode(" vk49-2x "), "VK492X");
  assert.equal(normalizeRoomCode("ab"), "");
  for (let i = 0; i < 40; i += 1) {
    const code = generateRoomCode();
    assert.equal(code.length, 6);
    assert.match(code, /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/);
  }
});

test("Co-Pilot gamepad fusion ORs buttons, maxes triggers, and chooses dominant stick vector", () => {
  const fused = fuseCoPilotGamepads(
    {
      buttons: XINPUT_BUTTONS.A | XINPUT_BUTTONS.LEFT_SHOULDER,
      lt: 120,
      rt: 30,
      lx: 10000,
      ly: 5000,
      rx: 1000,
      ry: 0,
    },
    {
      buttons: XINPUT_BUTTONS.X | XINPUT_BUTTONS.RIGHT_SHOULDER,
      lt: 40,
      rt: 255,
      lx: -5000,
      ly: 0,
      rx: 0,
      ry: 28000,
    }
  );
  assert.equal(
    fused.buttons,
    XINPUT_BUTTONS.A | XINPUT_BUTTONS.X | XINPUT_BUTTONS.LEFT_SHOULDER | XINPUT_BUTTONS.RIGHT_SHOULDER
  );
  assert.equal(fused.lt, 120);
  assert.equal(fused.rt, 255);
  assert.equal(fused.lx, 10000);
  assert.equal(fused.ly, 5000);
  assert.equal(fused.rx, 0);
  assert.equal(fused.ry, 28000);
});

test("dangerous guest keyboard shortcuts are blocked while normal gameplay keys pass", () => {
  assert.equal(isDangerousGuestKey(0x73, 0x04), true); // Alt+F4
  assert.equal(isDangerousGuestKey(0x5b, 0x00), true); // Win/Meta
  assert.equal(isDangerousGuestKey(0x51, 0x03), true); // Ctrl+Shift+Q
  assert.equal(isDangerousGuestKey(0x09, 0x04), true); // Alt+Tab
  assert.equal(isDangerousGuestKey(0x57, 0x00), false); // W
  assert.equal(isDangerousGuestKey(0x20, 0x01), false); // Shift+Space
});

test("DuoRoomCore handles handshake, state sync, laser ping, panic handoff, and disconnect reset", async () => {
  const room = new DuoRoomCore("VK492X");
  const hostMsgs = [];
  const guestMsgs = [];
  const host = { send: (s) => hostMsgs.push(JSON.parse(s)) };
  const guest = { send: (s) => guestMsgs.push(JSON.parse(s)) };

  await room.handleMessage(host, JSON.stringify({
    type: "hello",
    role: "host",
    name: "Isai",
    platform: "macos",
    game: "Detroit: Become Human",
  }));
  assert.equal(hostMsgs[0].type, "room_ready");
  assert.equal(hostMsgs[0].peerConnected, false);

  await room.handleMessage(guest, JSON.stringify({
    type: "hello",
    role: "guest",
    name: "Novia",
    platform: "web-mobile",
  }));
  assert.equal(guestMsgs[0].type, "room_ready");
  assert.equal(guestMsgs[0].peerConnected, true);
  assert.equal(hostMsgs[1].type, "peer_joined");
  assert.equal(hostMsgs[1].name, "Novia");

  // Host passes turn to Guest (Kara)
  await room.handleMessage(host, JSON.stringify({
    type: "duo_state",
    mode: "relay",
    turn: "guest",
    hostChar: "Connor",
    guestChar: "Kara",
  }));
  assert.equal(room.latestState.turn, "guest");
  assert.equal(guestMsgs.at(-1).guestChar, "Kara");

  // Guest fires Laser Ping (out-of-bounds clamped safely)
  await room.handleMessage(guest, JSON.stringify({
    type: "laser_ping",
    x: 1.4,
    y: -0.2,
    label: "Mira allá",
  }));
  const ping = hostMsgs.at(-1);
  assert.equal(ping.type, "laser_ping");
  assert.equal(ping.x, 1);
  assert.equal(ping.y, 0);
  assert.equal(ping.sender, "guest");

  // Guest hits ¡Sálvame! panic handoff
  await room.handleMessage(guest, JSON.stringify({
    type: "panic_handoff",
    reason: "salvame",
  }));
  assert.equal(room.latestState.turn, "host");
  assert.equal(hostMsgs.at(-1).type, "panic_handoff");

  // Guest disconnects -> Host receives peer_left
  room.handleClose(guest);
  assert.equal(hostMsgs.at(-1).type, "peer_left");
  assert.equal(hostMsgs.at(-1).role, "guest");
});

test("Standalone Node server relays real WebSocket Host <-> Guest traffic and serves Web Guest HTML", async () => {
  const { server } = createValkyrDuoServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();

  try {
    const htmlRes = await fetch(`http://127.0.0.1:${port}/join/VK998A`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.match(html, /Valkyr Duo/);

    const healthRes = await fetch(`http://127.0.0.1:${port}/api/health`);
    const health = await healthRes.json();
    assert.equal(health.ok, true);

    const wsHost = new WebSocket(`ws://127.0.0.1:${port}/ws/VK998A`);
    const wsGuest = new WebSocket(`ws://127.0.0.1:${port}/ws/VK998A`);

    const nextJson = (ws, predicate) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("WebSocket message timeout")), 4000);
        const handler = (ev) => {
          const parsed = JSON.parse(ev.data);
          if (!predicate || predicate(parsed)) {
            clearTimeout(timer);
            ws.removeEventListener("message", handler);
            resolve(parsed);
          }
        };
        ws.addEventListener("message", handler);
      });

    await Promise.all([
      new Promise((r) => wsHost.addEventListener("open", r, { once: true })),
      new Promise((r) => wsGuest.addEventListener("open", r, { once: true })),
    ]);

    const hostReadyP = nextJson(wsHost, (m) => m.type === "room_ready");
    wsHost.send(JSON.stringify({ type: "hello", role: "host", name: "Isai", platform: "macos" }));
    const hostReady = await hostReadyP;
    assert.equal(hostReady.roomCode, "VK998A");

    const peerJoinedP = nextJson(wsHost, (m) => m.type === "peer_joined");
    const guestReadyP = nextJson(wsGuest, (m) => m.type === "room_ready");
    wsGuest.send(JSON.stringify({ type: "hello", role: "guest", name: "Novia", platform: "web" }));
    await Promise.all([peerJoinedP, guestReadyP]);

    const gamepadP = nextJson(wsHost, (m) => m.type === "gamepad");
    wsGuest.send(JSON.stringify({
      type: "gamepad",
      buttons: XINPUT_BUTTONS.A,
      lt: 0,
      rt: 255,
      lx: 12000,
      ly: 32767,
      rx: 0,
      ry: 0,
      seq: 1,
    }));
    const pad = await gamepadP;
    assert.equal(pad.buttons, XINPUT_BUTTONS.A);
    assert.equal(pad.ly, 32767);

    wsHost.close();
    wsGuest.close();
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("hello avatar ids are forwarded to the peer and anything else is dropped", async () => {
  const room = new DuoRoomCore("AVATAR");
  const hostMsgs = [];
  const guestMsgs = [];
  const host = { send: (s) => hostMsgs.push(JSON.parse(s)) };
  const guest = { send: (s) => guestMsgs.push(JSON.parse(s)) };
  await room.handleMessage(host, JSON.stringify({ type: "hello", role: "host", name: "Isai", avatar: "viking-2" }));
  await room.handleMessage(guest, JSON.stringify({ type: "hello", role: "guest", name: "Ana", avatar: "cat-1" }));
  assert.equal(hostMsgs[1].type, "peer_joined");
  assert.equal(hostMsgs[1].avatar, "cat-1");
  assert.equal(guestMsgs[0].peerAvatar, "viking-2");

  const room2 = new DuoRoomCore("AVATR2");
  const h2 = [];
  await room2.handleMessage({ send: (s) => h2.push(JSON.parse(s)) }, JSON.stringify({ type: "hello", role: "host", name: "H" }));
  await room2.handleMessage({ send: () => {} }, JSON.stringify({ type: "hello", role: "guest", name: "G", avatar: "<img src=x>" }));
  assert.equal(h2[1].avatar, "", "only short lowercase ids are accepted");
});
