import assert from "assert";
import SessionsRepository from "../../src/infra/drizzle/repositories/SessionsRepository.js";

describe("SessionsRepository - smoke", function () {
  it("should expose basic methods", function () {
    assert.ok(SessionsRepository);
    assert.strictEqual(typeof SessionsRepository.create, "function");
    assert.strictEqual(typeof SessionsRepository.findById, "function");
    assert.strictEqual(typeof SessionsRepository.update, "function");
  });
});
