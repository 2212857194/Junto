import assert from "assert";
import AuthUsersRepository from "../../src/infra/drizzle/repositories/AuthUsersRepository.js";

describe("AuthUsersRepository - smoke", function () {
  it("should expose CRUD methods", function () {
    assert.ok(AuthUsersRepository);
    assert.strictEqual(typeof AuthUsersRepository.findById, "function");
    assert.strictEqual(typeof AuthUsersRepository.findByEmail, "function");
    assert.strictEqual(typeof AuthUsersRepository.create, "function");
    assert.strictEqual(typeof AuthUsersRepository.update, "function");
    assert.strictEqual(typeof AuthUsersRepository.delete, "function");
  });
});
