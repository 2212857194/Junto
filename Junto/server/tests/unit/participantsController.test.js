import assert from "assert";
import * as ParticipantsController from "../../src/controllers/meeting/participantsController.js";
import RoomParticipantsRepository from "../../src/infra/drizzle/repositories/RoomParticipantsRepository.js";
import UserProfileRepository from "../../src/infra/drizzle/repositories/UserProfileRepository.js";

describe("participantsController - unit", function () {
  let backups = {};

  afterEach(function () {
    // restore backups
    for (const [obj, methods] of Object.entries(backups)) {
      const module = { RoomParticipantsRepository, UserProfileRepository }[obj];
      if (!module) continue;
      for (const [name, orig] of Object.entries(methods)) {
        module[name] = orig;
      }
    }
    backups = {};
  });

  it("updateParticipantStatus should deny when not authorized", async function () {
    const req = {
      params: { roomId: "r1", userId: "u-other" },
      body: { audioEnabled: true, videoEnabled: false, isHandRaised: false },
      user: { id: "u1", isHost: false },
      app: { get: () => null },
    };

    const res = {
      status(code) {
        this._status = code;
        return this;
      },
      json(payload) {
        this.payload = payload;
      },
    };

    await ParticipantsController.updateParticipantStatus(req, res);

    assert.strictEqual(res._status, 403);
    assert.strictEqual(res.payload.success, false);
  });

  it("updateParticipantStatus should upsert and emit socket event when authorized", async function () {
    const fakeIo = {
      to(roomId) {
        return {
          emit: (event, msg) => {
            fakeIo.last = { event, msg, roomId };
          },
        };
      },
    };

    const req = {
      params: { roomId: "r1", userId: "u1" },
      body: { audioEnabled: true, videoEnabled: false, isHandRaised: true },
      user: { id: "u1", isHost: false },
      app: { get: () => fakeIo },
    };

    const res = {
      json(payload) {
        this.payload = payload;
      },
    };

    // manual stub replacement for repository method
    backups.RoomParticipantsRepository =
      backups.RoomParticipantsRepository || {};
    backups.RoomParticipantsRepository.upsertByRoomAndUser =
      RoomParticipantsRepository.upsertByRoomAndUser;
    let upsertCalled = 0;
    RoomParticipantsRepository.upsertByRoomAndUser = async () => {
      upsertCalled++;
      return { participant_id: "p1", room_id: "r1", user_id: "u1" };
    };

    await ParticipantsController.updateParticipantStatus(req, res);

    assert.strictEqual(upsertCalled, 1);
    assert.strictEqual(res.payload.success, true);
    assert.ok(fakeIo.last);
    assert.strictEqual(fakeIo.last.event, "participant:updated");
  });

  it("getActiveParticipants should use repository fallback and return participants", async function () {
    const req = { params: { roomId: "r1" }, user: { id: "u1" } };
    const res = {
      json(payload) {
        this.payload = payload;
      },
      status(code) {
        this._status = code;
        return this;
      },
    };

    // cause primary attendance-based path to throw (e.g., supabaseAdmin missing)
    // the controller catches and falls back to repository
    // manual stubs for repository methods
    backups.RoomParticipantsRepository =
      backups.RoomParticipantsRepository || {};
    backups.RoomParticipantsRepository.findByRoomId =
      RoomParticipantsRepository.findByRoomId;
    RoomParticipantsRepository.findByRoomId = async () => [
      {
        user_id: "u1",
        join_time: new Date().toISOString(),
        is_audio_enabled: true,
        is_video_enabled: true,
        is_hand_raised: false,
        is_active: true,
      },
    ];

    backups.UserProfileRepository = backups.UserProfileRepository || {};
    backups.UserProfileRepository.findByUserId =
      UserProfileRepository.findByUserId;
    UserProfileRepository.findByUserId = async () => ({
      user_id: "u1",
      preferred_display_name: "Tester",
      full_name: "Test User",
      avatar_url: null,
    });

    await ParticipantsController.getActiveParticipants(req, res);

    assert.strictEqual(res.payload.success, true);
    assert.strictEqual(Array.isArray(res.payload.participants), true);
    assert.strictEqual(res.payload.count, 1);
  });
});
