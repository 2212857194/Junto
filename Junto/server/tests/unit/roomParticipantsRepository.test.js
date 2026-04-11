import assert from "assert";
import RoomParticipantsRepository from "../../src/infra/drizzle/repositories/RoomParticipantsRepository.js";

describe("RoomParticipantsRepository - guards", function () {
  it("add should require user_id or guest_session_id", async function () {
    await assert.rejects(async () => await RoomParticipantsRepository.add({}), {
      message: /participant must have either user_id or guest_session_id/,
    });
  });
});
