import assert from "assert";
import { upsertUserFromOAuth } from "../../src/routes/api/oauth.js";
import SocialAccountsRepository from "../../src/infra/drizzle/repositories/SocialAccountsRepository.js";
import AuthUsersRepository from "../../src/infra/drizzle/repositories/AuthUsersRepository.js";

describe("integration: oauth google identity (sub) enforcement", function () {
  let created = [];

  afterEach(async function () {
    // cleanup created social_accounts and users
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

  it("creates distinct users for different google subs and links social_accounts", async function () {
    const pA = {
      email: "test-google-a@example.com",
      name: "A",
      picture: null,
      sub: "test-sub-A-" + Date.now(),
    };
    const pB = {
      email: "test-google-b@example.com",
      name: "B",
      picture: null,
      sub: "test-sub-B-" + Date.now(),
    };

    const resA = await upsertUserFromOAuth({
      provider: "google",
      providerUserId: pA.sub,
      profile: pA,
      tokens: { access_token: "x" },
    });

    const resB = await upsertUserFromOAuth({
      provider: "google",
      providerUserId: pB.sub,
      profile: pB,
      tokens: { access_token: "y" },
    });

    assert.ok(resA.user && resB.user);
    assert.notStrictEqual(
      resA.user.id,
      resB.user.id,
      "Expected distinct user ids for different subs"
    );

    // Verify social_accounts rows exist
    const sA = await SocialAccountsRepository.findByProviderAndProviderId(
      "google",
      pA.sub
    );
    const sB = await SocialAccountsRepository.findByProviderAndProviderId(
      "google",
      pB.sub
    );
    assert.ok(sA && sA.user_id === resA.user.id);
    assert.ok(sB && sB.user_id === resB.user.id);

    // register for cleanup
    created.push({ socialId: sA.id, userId: resA.user.id });
    created.push({ socialId: sB.id, userId: resB.user.id });
  });

  it("throws when providerUserId (sub) is missing for google", async function () {
    let threw = false;
    try {
      await upsertUserFromOAuth({
        provider: "google",
        providerUserId: null,
        profile: { email: "x@x.com" },
        tokens: {},
      });
    } catch (e) {
      threw = true;
    }
    assert.ok(threw, "Expected upsert to throw when google sub is missing");
  });
});
