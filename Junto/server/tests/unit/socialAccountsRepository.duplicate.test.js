import assert from "assert";
import SocialAccountsRepository from "../../src/infra/drizzle/repositories/SocialAccountsRepository.js";
import AuthUsersRepository from "../../src/infra/drizzle/repositories/AuthUsersRepository.js";

describe("SocialAccountsRepository - uniqueness enforcement", function () {
  let created = [];

  afterEach(async function () {
    for (const c of created) {
      try {
        if (c.socialId) await SocialAccountsRepository.delete(c.socialId);
      } catch (e) {}
      try {
        if (c.userId) await AuthUsersRepository.delete(c.userId);
      } catch (e) {}
    }
    created = [];
  });

  it("forbids creating duplicate provider+provider_user_id mappings", async function () {
    const u1 = await AuthUsersRepository.create({
      email: `dup-a-${Date.now()}@example.com`,
      name: "A",
    });
    const u2 = await AuthUsersRepository.create({
      email: `dup-b-${Date.now()}@example.com`,
      name: "B",
    });

    const provider = "google";
    const providerUserId = `dup-sub-${Date.now()}`;

    const mapping = await SocialAccountsRepository.create({
      user_id: u1.id,
      provider,
      provider_user_id: providerUserId,
    });

    let threw = false;
    try {
      await SocialAccountsRepository.create({
        user_id: u2.id,
        provider,
        provider_user_id: providerUserId,
      });
    } catch (e) {
      threw = true;
    }

    assert.ok(threw, "Expected duplicate mapping create to throw");

    created.push({ socialId: mapping.id, userId: u1.id });
    created.push({ userId: u2.id });
  });
});
