import assert from "assert";
import SocialAccountsRepository from "../../src/infra/drizzle/repositories/SocialAccountsRepository.js";

describe("SocialAccountsRepository - smoke", function () {
  it("should expose createOrUpdateByProvider", function () {
    assert.ok(SocialAccountsRepository);
    assert.strictEqual(
      typeof SocialAccountsRepository.createOrUpdateByProvider,
      "function"
    );
  });
});
