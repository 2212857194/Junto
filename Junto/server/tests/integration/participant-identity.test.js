import assert from "assert";
import io from "socket.io-client";
import RoomsRepository from "../../src/infra/drizzle/repositories/RoomsRepository.js";
import RoomParticipantsRepository from "../../src/infra/drizzle/repositories/RoomParticipantsRepository.js";
import crypto from "crypto";

describe("integration: participant identity reconciliation", function () {
  this.timeout(20000);

  if (process.env.INTEGRATION_TESTS !== "1") {
    it("skipped (set INTEGRATION_TESTS=1 to enable)", function () {
      this.skip();
    });
    return;
  }

  let room = null;
  before(async () => {
    // create a room for testing
    room = await RoomsRepository.create({
      title: `test-room-${Date.now()}`,
      created_by: crypto.randomUUID(),
      is_active: true,
      created_at: new Date(),
      updated_at: new Date(),
    });
  });

  it("should create room_participant when authenticated user emits media event", (done) => {
    (async () => {
      // create an auth user and session, then connect with session cookie
      const user = await (
        await import(
          "../../src/infra/drizzle/repositories/AuthUsersRepository.js"
        )
      ).default.create({
        name: "test-user",
        email: `test-${Date.now()}@example.com`,
      });

      const SessionsRepository = (
        await import(
          "../../src/infra/drizzle/repositories/SessionsRepository.js"
        )
      ).default;
      const session = await SessionsRepository.create({
        user_id: user.id,
        data: { id: user.id, name: user.name, email: user.email },
        expires_at: new Date(Date.now() + 60 * 60 * 1000),
      });

      const socket = io("http://localhost:3000", {
        transports: ["websocket"],
        reconnection: false,
        extraHeaders: {
          Cookie: `session_id=${session.id}`,
        },
      });

      socket.on("connect", () => {
        socket.emit("join-room", { roomId: room.room_id });

        setTimeout(() => {
          socket.emit("media:state-changed", {
            roomId: room.room_id,
            type: "audio",
            enabled: true,
          });
        }, 200);
      });

      // wait for server to reconcile
      setTimeout(async () => {
        try {
          const p = await RoomParticipantsRepository.findByRoomAndUser(
            room.room_id,
            user.id
          );
          assert(p && p.participant_id, "expected participant to be created");
          socket.disconnect();
          done();
        } catch (e) {
          socket.disconnect();
          done(e);
        }
      }, 2000);
    })();
  });
});
