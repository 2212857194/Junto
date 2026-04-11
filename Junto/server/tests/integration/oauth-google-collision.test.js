import assert from "assert";
import { upsertUserFromOAuth } from "../../src/routes/api/oauth.js";
import SocialAccountsRepository from "../../src/infra/drizzle/repositories/SocialAccountsRepository.js";
import AuthUsersRepository from "../../src/infra/drizzle/repositories/AuthUsersRepository.js";

describe("integration: oauth google collision detection", function () {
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

  it("detects collision when a single user is linked to multiple google subs", async function () {
    const u = await AuthUsersRepository.create({
      email: `col-${Date.now()}@example.com`,
      name: "Collide",
    });

    // Simulate corrupt DB: link two different subs to same user
    const subA = `coll-sub-A-${Date.now()}`;
    const subB = `coll-sub-B-${Date.now()}`;

    const m1 = await SocialAccountsRepository.create({
      user_id: u.id,
      provider: "google",
      provider_user_id: subA,
    });
    const m2 = await SocialAccountsRepository.create({
      user_id: u.id,
      provider: "google",
      provider_user_id: subB,
    });

    created.push({ socialId: m1.id });
    created.push({ socialId: m2.id });
    created.push({ userId: u.id });

    let threw = false;
    try {
      await upsertUserFromOAuth({
        provider: "google",
        providerUserId: subB,
        profile: { email: "x@x.com", sub: subB },
        tokens: {},
      });
    } catch (e) {
      threw = true;
    }

    assert.ok(threw, "Expected upsert to throw on identity collision");
  });
});
