import assert from "assert";
import AttendanceRepository from "../../src/infra/drizzle/repositories/AttendanceRepository.js";

describe("AttendanceRepository - guards", function () {
  it("create should require user_id or user_name", async function () {
    await assert.rejects(async () => await AttendanceRepository.create({}), {
      message: /missing user_id and user_name/,
    });
  });
});
