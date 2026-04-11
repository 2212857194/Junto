import assert from "assert";
import io from "socket.io-client";
import RoomsRepository from "../../src/infra/drizzle/repositories/RoomsRepository.js";
import RoomParticipantsRepository from "../../src/infra/drizzle/repositories/RoomParticipantsRepository.js";
import RoomStateService from "../../src/services/meeting/roomStateService.js";
import crypto from "crypto";

describe("integration: host join registers participant and emits participants-updated", function () {
  this.timeout(20000);

  if (process.env.INTEGRATION_TESTS !== "1") {
    it("skipped (set INTEGRATION_TESTS=1 to enable)", function () {
      this.skip();
    });
    return;
  }

  let room = null;
  let host = null;
  before(async () => {
    host = await (await import("../../src/infra/drizzle/repositories/AuthUsersRepository.js")).default.create({
      name: "host-user",
      email: `host-${Date.now()}@example.com`,
    });

    room = await RoomsRepository.create({
      title: `test-host-room-${Date.now()}`,
      created_by: host.id,
      is_active: true,
      created_at: new Date(),
      updated_at: new Date(),
    });
  });

  it("should ensure host participant and broadcast participants-updated", (done) => {
    (async () => {
      const SessionsRepository = (await import("../../src/infra/drizzle/repositories/SessionsRepository.js")).default;
      const hostSession = await SessionsRepository.create({
        user_id: host.id,
        data: { id: host.id, name: host.name, email: host.email },
        expires_at: new Date(Date.now() + 60 * 60 * 1000),
      });

      const socket = io("http://localhost:3000", {
        transports: ["websocket"],
        reconnection: false,
        extraHeaders: { Cookie: `session_id=${hostSession.id}` },
      });

      const hostId = host.id;

      socket.on("connect", () => {
        // Emit join-host-room as orchestrator does
        socket.emit("join-host-room", { roomId: room.room_id, hostId });
      });

    socket.on("participants-updated", async (participants) => {
      try {
        assert(Array.isArray(participants));
        // Find host in participants by id (userId)
        const found = participants.find((p) => p.id === hostId);
        assert(found, `expected host ${hostId} to appear in participants`);

        // Also assert DB row exists
        const row = await RoomParticipantsRepository.findByRoomAndUser(
          room.room_id,
          hostId
        );
        assert(
          row && row.participant_id,
          "expected host participant row in DB"
        );

        // Also verify RoomStateService includes host in getRoomMediaState
        const canonical = await RoomStateService.getRoomMediaState(
          room.room_id
        );
        const inCanonical = canonical.participants.find(
          (p) => p.userId === hostId
        );
        assert(
          inCanonical,
          "expected host in canonical media state participants"
        );

        socket.disconnect();
        done();
      } catch (e) {
        socket.disconnect();
        done(e);
      }
    });

    // fallback timeout
    setTimeout(() => {
      try {
        socket.disconnect();
        done(new Error("participants-updated not received within timeout"));
      } catch (e) {
        done(e);
      }
    }, 5000);
  });
});
