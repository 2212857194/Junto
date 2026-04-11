import assert from "assert";
import io from "socket.io-client";
import RoomsRepository from "../../src/infra/drizzle/repositories/RoomsRepository.js";
import RoomParticipantsRepository from "../../src/infra/drizzle/repositories/RoomParticipantsRepository.js";
import crypto from "crypto";

describe("integration: participants snapshot decreases when a guest leaves", function () {
  this.timeout(30000);

  if (process.env.INTEGRATION_TESTS !== "1") {
    it("skipped (set INTEGRATION_TESTS=1 to enable)", function () {
      this.skip();
    });
    return;
  }

  let room = null;
  let host = null;
  let guest = null;
  before(async () => {
    host = await (
      await import(
        "../../src/infra/drizzle/repositories/AuthUsersRepository.js"
      )
    ).default.create({
      name: "host-user",
      email: `host-${Date.now()}@example.com`,
    });

    guest = await (
      await import(
        "../../src/infra/drizzle/repositories/AuthUsersRepository.js"
      )
    ).default.create({
      name: "guest-user",
      email: `guest-${Date.now()}@example.com`,
    });

    room = await RoomsRepository.create({
      title: `test-room-leave-${Date.now()}`,
      created_by: host.id,
      is_active: true,
      created_at: new Date(),
      updated_at: new Date(),
    });
  });

  it("should reflect snapshot decrement after guest leaves", (done) => {
    (async () => {
      const SessionsRepository = (
        await import(
          "../../src/infra/drizzle/repositories/SessionsRepository.js"
        )
      ).default;
      const hostSession = await SessionsRepository.create({
        user_id: host.id,
        data: { id: host.id, name: host.name, email: host.email },
        expires_at: new Date(Date.now() + 60 * 60 * 1000),
      });

      const guestSession = await SessionsRepository.create({
        user_id: guest.id,
        data: { id: guest.id, name: guest.name, email: guest.email },
        expires_at: new Date(Date.now() + 60 * 60 * 1000),
      });

      const hostSocket = io("http://localhost:3000", {
        transports: ["websocket"],
        reconnection: false,
        extraHeaders: { Cookie: `session_id=${hostSession.id}` },
      });

      const guestSocket = io("http://localhost:3000", {
        transports: ["websocket"],
        reconnection: false,
        extraHeaders: { Cookie: `session_id=${guestSession.id}` },
      });

      const hostId = host.id;

      let stage = 0;
      let observedCountAfterJoin = null;

      hostSocket.on("connect", () => {
        hostSocket.emit("join-host-room", { roomId: room.room_id, hostId });
      });

      hostSocket.on("participants-updated", async (participants) => {
        try {
          if (stage === 0) {
            // after host join we should see host present
            assert(Array.isArray(participants));
            const found = participants.find((p) => p.id === hostId);
            assert(found, "host should appear in initial participants");
            stage = 1;

            // now let guest join
            guestSocket.emit("join-room", { roomId: room.room_id });
          } else if (stage === 1) {
            // after guest join, ensure snapshot grows to at least 2
            assert(Array.isArray(participants));
            try {
              assert(
                participants.length >= 2,
                `expected >=2 participants after guest join, got ${participants.length}`
              );
              observedCountAfterJoin = participants.length;
              stage = 2;

              // now cause guest to leave (disconnect)
              guestSocket.disconnect();
            } catch (e) {
              hostSocket.disconnect();
              guestSocket.disconnect();
              done(e);
            }
          } else if (stage === 2) {
            // after guest left, ensure snapshot decreased
            try {
              assert(Array.isArray(participants));
              assert(
                participants.length < observedCountAfterJoin,
                `expected participants to decrease after leave (${observedCountAfterJoin} -> ${participants.length})`
              );
              hostSocket.disconnect();
              done();
            } catch (e) {
              hostSocket.disconnect();
              done(e);
            }
          }
        } catch (e) {
          hostSocket.disconnect();
          guestSocket.disconnect();
          done(e);
        }
      });

      // Fallback
      setTimeout(() => {
        try {
          hostSocket.disconnect();
          guestSocket.disconnect();
          done(
            new Error(
              "participants-updated did not reflect leave within timeout"
            )
          );
        } catch (e) {
          done(e);
        }
      }, 10000);
    })();
  });
});
