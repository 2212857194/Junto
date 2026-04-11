import assert from "assert";
import UserProfileRepository from "../../src/infra/drizzle/repositories/UserProfileRepository.js";

describe("UserProfileRepository - smoke", function () {
  it("should expose basic repository methods", function () {
    assert.ok(UserProfileRepository);
    assert.strictEqual(typeof UserProfileRepository.findById, "function");
    assert.strictEqual(typeof UserProfileRepository.findByUserId, "function");
    assert.strictEqual(typeof UserProfileRepository.create, "function");
    assert.strictEqual(typeof UserProfileRepository.update, "function");
    assert.strictEqual(typeof UserProfileRepository.delete, "function");
  });
});
