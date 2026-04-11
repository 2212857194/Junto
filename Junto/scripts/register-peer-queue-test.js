const io = require("socket.io-client");

const SERVER = "http://localhost:3000";
const jwt = require("jsonwebtoken");
// Use known existing users from DB (adjust if needed)
const userAId = "3b338125-31dd-4373-befb-122888c555df";
const userBId = "b0286f51-2237-401b-a040-a6bbdceb81a8";
const jwtSecret =
  process.env.JWT_SECRET ||
  "YGj8s9JI4ZJxLfbpPlZse4Q5IBRM+4BDPgnzJ796rADnkekpGdi9d7/GG0w+pmShDqzjSqzIqf8cX3SLE8SvaQ==";
const tokenA = jwt.sign({ id: userAId }, jwtSecret, { expiresIn: "1h" });
const tokenB = jwt.sign({ id: userBId }, jwtSecret, { expiresIn: "1h" });
let ROOM_ID = "e2f5c7c6-8a1b-4b2b-9d1a-1234567890ab";

const axios = require("axios");

async function ensureRoomExists(token) {
  try {
    const resp = await axios.post(
      `${SERVER}/api/rooms/create`,
      { title: `test-room-${Date.now()}` },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (resp && resp.data && resp.data.room) {
      ROOM_ID = resp.data.room.room_id || ROOM_ID;
      console.log("Created test room with id:", ROOM_ID);
      return ROOM_ID;
    }
  } catch (e) {
    // If create fails, continue with existing ROOM_ID; server may already have it
    console.warn("Could not create room via API (continuing):", e.message || e);
    return ROOM_ID;
  }
}

function createSocket(name, token) {
  const opts = {
    forceNew: true,
    // Allow reconnection attempts to surface connect_error stacks for debugging
    reconnection: true,
    reconnectionAttempts: 3,
    reconnectionDelay: 1000,
    extraHeaders: { Origin: "http://localhost:3000" },
    path: "/socket-server",
    // Prefer polling first (safer) and allow upgrade to websocket in a controlled manner
    transports: ["polling", "websocket"],
    // Explicitly disable permessage-deflate to avoid RSV1/frame issues seen in some environments
    perMessageDeflate: false,
    timeout: 45000,
  };
  if (token) opts.auth = { token };
  const util = require("util");
  const s = io(SERVER, opts);
  s.on("connect", () => console.log(`${name} connected (${s.id})`));
  s.on("disconnect", (reason) => console.log(`${name} disconnected:`, reason));
  s.on("error", (e) =>
    console.log(`${name} error:`, util.inspect(e, { depth: null }))
  );
  s.on("connect_error", (e) => {
    try {
      console.log(`${name} connect_error:`, util.inspect(e, { depth: null }));
      if (e && e.stack) console.log(`${name} connect_error_stack:`, e.stack);
    } catch (err) {
      console.log(`${name} connect_error_raw:`, e);
    }
  });
  s.on("connect_timeout", () => console.log(`${name} connect_timeout`));

  s.on("reconnect_attempt", (n) =>
    console.log(`${name} reconnect_attempt: ${n}`)
  );
  s.on("reconnect_failed", () => console.log(`${name} reconnect_failed`));
  s.on("reconnect_error", (err) =>
    console.log(
      `${name} reconnect_error:`,
      err && err.message ? err.message : err
    )
  );

  return s;
}

async function delay(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

(async () => {
  console.log("Starting register-peer queued signals test...");
  const A = createSocket("A", tokenA);
  const B = createSocket("B", tokenB);

  // Wait for connect
  await new Promise((r) => A.on("connect", r));
  await new Promise((r) => B.on("connect", r));

  // Ensure the room exists (create via API if necessary)
  await ensureRoomExists(tokenA);

  // A joins room by emitting join-room (minimal payload) — do NOT pass string user names
  A.emit("join-room", { roomId: ROOM_ID }, (resp) => {
    console.log("A join-room response:", resp);
  });
  // Wait for explicit server join-room-response to ensure socket.roomId is populated
  await new Promise((r) => A.once("join-room-response", r));

  B.emit("join-room", { roomId: ROOM_ID }, (resp) => {
    console.log("B join-room response:", resp);
  });
  await new Promise((r) => B.once("join-room-response", r));

  // A registers peerA
  const peerA = "peerA-123";
  A.emit("register-peer", {
    peerId: peerA,
    roomId: ROOM_ID,
    socketId: A.id,
    peerType: "media",
  });
  console.log("A register-peer sent");

  // B's peer id (declare early so handlers can reference it)
  const peerB = "peerB-456";

  // Listen on B for queued offer replay and peers-discovered
  B.on("webrtc:offer", (payload) => {
    console.log(
      "B received webrtc:offer (replayed):",
      payload && payload.from,
      payload && payload.sdp && payload.sdp.type
    );

    // Simulate B creating an answer and sending it back to the origin
    const answer = { type: "answer", sdp: { type: "answer", sdp: "v=0\n" } };
    if (payload && payload.from) {
      B.emit("webrtc:answer", {
        to: payload.from,
        from: peerB,
        sdp: answer,
        peerType: payload.peerType || "media",
      });
      console.log("B sent simulated webrtc:answer back to", payload.from);

      // Also send a simulated ICE candidate
      B.emit("webrtc:ice-candidate", {
        to: payload.from,
        from: peerB,
        candidate: {
          candidate: "candidate:1 1 UDP 2122252543 192.0.2.1 54321 typ host",
        },
        peerType: payload.peerType || "media",
      });
      console.log("B sent simulated ICE candidate back to", payload.from);
    }
  });
  B.on("peers-discovered", (payload) => {
    console.log("B received peers-discovered:", payload);
  });

  // Observe answers and ICE on A
  A.on("webrtc:answer", (payload) => {
    console.log(
      "A received webrtc:answer:",
      payload && payload.from,
      payload && payload.sdp && payload.sdp.type
    );
  });
  A.on("webrtc:ice-candidate", (payload) => {
    console.log(
      "A received webrtc:ice-candidate:",
      payload && payload.from,
      payload && payload.candidate && payload.candidate.candidate
    );
  });

  // A sends offer to peerB (which is not registered yet)
  const fakeOffer = { type: "offer", sdp: { type: "offer", sdp: "v=0\n" } };
  A.emit("webrtc:offer", {
    to: "peerB-456",
    from: peerA,
    sdp: fakeOffer,
    peerType: "media",
  });
  console.log("A sent webrtc:offer to peerB (not registered yet)");

  // Wait a short time then register B's peer
  await delay(500);
  console.log("B registering peer now");
  B.emit("register-peer", {
    peerId: peerB,
    roomId: ROOM_ID,
    socketId: B.id,
    peerType: "media",
  });

  // Also listen for peer-registered on both
  A.on("peer-registered", (data) =>
    console.log("A peer-registered event:", data)
  );
  B.on("peer-registered", (data) =>
    console.log("B peer-registered event:", data)
  );

  // Wait to observe events (allow time for replay + answer + ICE forwarding)
  await delay(5000);

  console.log("Test complete, disconnecting sockets");
  A.disconnect();
  B.disconnect();
  process.exit(0);
})();
