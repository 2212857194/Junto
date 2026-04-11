import express from "express";
import fetch from "node-fetch";
import jwt from "jsonwebtoken";
import AuthUsersRepository from "../../infra/drizzle/repositories/AuthUsersRepository.js";
import SocialAccountsRepository from "../../infra/drizzle/repositories/SocialAccountsRepository.js";
import SessionsRepository from "../../infra/drizzle/repositories/SessionsRepository.js";
import AuditLogsRepository from "../../infra/drizzle/repositories/AuditLogsRepository.js";

const router = express.Router();

function setSessionCookie(res, sessionId) {
  res.cookie("session_id", sessionId, {
    maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    path: "/",
  });
}

async function upsertUserFromOAuth({
  provider,
  providerUserId,
  profile,
  tokens,
  currentUser = null,
}) {
  // If there is an authenticated session (currentUser), do NOT perform linking
  // in the OAuth callback. Linking must be performed explicitly from account
  // settings via a dedicated endpoint.
  if (currentUser) {
    console.warn(
      "[oauth] Authenticated session detected during OAuth callback - automatic linking is disabled."
    );
    // Per policy, linking must be initiated explicitly from account settings
    throw new Error("Linking requires explicit action");
  }

  // Enforce: Google MUST provide providerUserId (sub) — do not fall back to email
  if (provider === "google" && !providerUserId) {
    console.error(
      `[AUTH-IDENTITY] provider=google sub=null email=${
        profile?.email || null
      } resolved_user_id=null`
    );
    throw new Error(
      "Google providerUserId (sub) missing from id_token/profile"
    );
  }

  // Identity resolution MUST use social_accounts only and MUST NOT update or search auth_users directly
  try {
    let social = null;
    if (provider && providerUserId) {
      // Defensive lookup with debug logs to ensure no stale/mismatched results
      console.debug(
        `[DEBUG-RESOLVE] Looking up social mapping for provider=${provider} providerUserId=${providerUserId}`
      );
      social = await SocialAccountsRepository.findByProviderAndProviderId(
        provider,
        providerUserId
      );
      console.debug("[DEBUG-RESOLVE] Social lookup result:", social);

      // Defensive sanity check: repository must return a mapping that exactly matches the lookup keys
      if (
        social &&
        (social.provider !== provider ||
          String(social.provider_user_id) !== String(providerUserId))
      ) {
        console.error(
          "[DEBUG-RESOLVE] Social lookup returned mismatched mapping",
          { expected: { provider, providerUserId }, result: social }
        );
        // Fail fast to avoid associating the wrong user — this indicates repository/data corruption
        throw new Error("Invalid social mapping returned from repository");
      }
    }

    let user = null;
    let createdNewUser = false;

    if (social && social.user_id) {
      // Only resolve identity via social->user_id lookup
      user = await AuthUsersRepository.findById(social.user_id);
      console.debug(
        "[AUTH-IDENTITY] provider=" +
          provider +
          " sub=" +
          providerUserId +
          " email=" +
          (profile?.email || null) +
          " resolved_user_id=" +
          (user ? user.id : null)
      );
      if (!user) {
        // This is an inconsistent state: social_account exists but user missing
        console.error(
          "[oauth] Social account exists but linked user missing:",
          social
        );
        throw new Error("Social account linked to missing user");
      }

      // Additional debug confirming resolved user mapping
      console.debug(
        `[DEBUG-RESOLVE] Found existing mapping: User ${user.id} for Provider ${provider} (social id: ${social.id})`
      );

      // Strict collision detection: ensure this user does not have a different sub for same provider
      const linked = await SocialAccountsRepository.findByUserId(user.id);
      const conflict = (linked || []).find(
        (s) => s.provider === provider && s.provider_user_id !== providerUserId
      );
      // Only treat this as an actionable collision if there is a currentUser (i.e., a linking attempt)
      if (conflict && currentUser) {
        console.error(
          `[AUTH-IDENTITY-COLLISION] provider=${provider} sub=${providerUserId} resolved_user_id=${user.id} conflicting_sub=${conflict.provider_user_id}`
        );
        // Record an audit log for the collision so operators can act
        try {
          await AuditLogsRepository.create({
            user_id: user.id,
            action_type: "identity_collision",
            resource_type: "auth_user",
            resource_id: user.id,
            action_details: {
              provider,
              sub: providerUserId,
              conflicting_sub: conflict.provider_user_id,
            },
            created_at: new Date(),
          });
        } catch (alogErr) {
          console.error(
            "Failed to write audit log for identity collision:",
            alogErr
          );
        }
        throw new Error("Identity collision detected for user_id=" + user.id);
      }
    } else {
      // 🚨 HARD STOP: No social mapping exists
      // The decision MUST NOT consult auth_users; no fallback matching (email or otherwise) is allowed.
      // If there is an authenticated session, linking must be explicit and is forbidden here.
      console.debug(
        "[AUTH-IDENTITY] provider=" +
          provider +
          " sub=" +
          (providerUserId || null) +
          " email=" +
          (profile?.email || null) +
          " resolved_user_id=null (no social mapping)"
      );

      if (currentUser) {
        // Linking must be done via the settings/link endpoint explicitly
        console.error(
          "[oauth] Attempted to link an external account during an authenticated session - rejected"
        );
        throw new Error("Linking requires explicit action");
      }

      // No social and no currentUser => create NEW auth_user and social mapping (no lookups)
      const data = {
        email: profile?.email || null,
        name:
          profile?.name ||
          profile?.username ||
          (profile?.email || "").split("@")[0],
        avatar_url: profile?.picture || profile?.avatar || null,
        raw_user_meta_data: { ...(profile || {}), provider, providerUserId },
      };

      user = await AuthUsersRepository.create(data);
      createdNewUser = true;

      // Create social_accounts mapping for this new user if providerUserId present
      if (provider && providerUserId) {
        await SocialAccountsRepository.create({
          user_id: user.id,
          provider,
          provider_user_id: providerUserId,
          access_token: tokens?.access_token || null,
          refresh_token: tokens?.refresh_token || null,
          created_at: new Date(),
          updated_at: new Date(),
        });
      }

      // Create a durable session row and return immediately
      try {
        const session = await SessionsRepository.create({
          user_id: user.id,
          data: {
            id: user.id,
            email: user.email,
            name: user.name,
          },
          expires_at: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
        });
        return { user, session, created: createdNewUser };
      } catch (e) {
        console.error(
          "[oauth] Failed to create session for new user:",
          e.message || e
        );
        return { user, session: null, created: createdNewUser };
      }
    }

    // Do NOT update auth_users fields during OAuth (no update calls).

    // Create a durable session row and return it
    try {
      const session = await SessionsRepository.create({
        user_id: user.id,
        data: {
          id: user.id,
          email: user.email,
          name: user.name,
        },
        expires_at: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7),
      });
      return { user, session, created: createdNewUser };
    } catch (e) {
      console.error("[oauth] Failed to create session:", e.message || e);
      return { user, session: null, created: createdNewUser };
    }
  } catch (e) {
    console.error("[oauth] upsertUserFromOAuth error:", e.message || e);
    throw e;
  }
}

router.get("/google/callback", async (req, res) => {
  try {
    const code = req.query.code;
    if (!code) return res.status(400).send("Missing code");

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: process.env.GOOGLE_REDIRECT_URI,
        grant_type: "authorization_code",
      }),
    });

    const tokenJson = await tokenRes.json();
    console.debug("[oauth/google] token response flags:", {
      id_token: !!tokenJson.id_token,
      access_token: !!tokenJson.access_token,
      refresh_token: !!tokenJson.refresh_token,
    });
    if (tokenJson.error) return res.status(400).send(tokenJson);

    // Extract id_token or fetch userinfo
    let profile = {};
    if (tokenJson.id_token) {
      // decode without verify to extract payload
      const parts = tokenJson.id_token.split(".");
      const payload = JSON.parse(Buffer.from(parts[1], "base64").toString());
      profile = {
        email: payload.email,
        name: payload.name,
        picture: payload.picture,
        sub: payload.sub || null,
      };
    } else {
      // fetch userinfo
      const infoRes = await fetch(
        "https://www.googleapis.com/oauth2/v2/userinfo",
        {
          headers: { Authorization: `Bearer ${tokenJson.access_token}` },
        }
      );
      profile = await infoRes.json();
    }

    // Prefer provider's stable user id (e.g. Google `sub`) as providerUserId; fall back to email only if unavailable
    // Per identity rules, use provider's stable id (sub) ONLY; do NOT fall back to email as identity
    const providerUserIdForUpsert = profile.sub || null;

    console.debug(
      `[AUTH-IDENTITY] provider=google sub=${providerUserIdForUpsert} email=${
        profile.email || null
      } resolved_user_id=null`
    );

    // If there is an authenticated session, this callback is a linking attempt and
    // automatic linking is disabled. Linking must be initiated explicitly from Settings.
    if (req.user) {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.status(403)
        .send(`<!doctype html><html><head><meta charset="utf-8"><title>Linking not allowed</title></head><body style="font-family:Arial,Helvetica,sans-serif;padding:24px;direction:rtl">
        <h2>غير مسموح: ربط حساب خارجي أثناء جلسة تسجيل الدخول</h2>
        <p>يُمنع ربط حسابات Google تلقائياً أثناء جلسة تسجيل دخول. لربط حساب خارجي، يرجى الذهاب إلى صفحة إعدادات الحساب واستخدام خيار <strong>Link account</strong>.</p>
        <hr />
        <p style="font-size:0.9em;color:#666">If you are an administrator: linking should be performed via the account settings page.</p>
      </body></html>`);
      return;
    }

    const { user, session, created } = await upsertUserFromOAuth({
      provider: "google",
      providerUserId: providerUserIdForUpsert,
      profile,
      tokens: tokenJson,
      currentUser: req.user || null,
    });

    // After upsert, log the resolved identity
    console.debug(
      `[AUTH-IDENTITY] provider=google sub=${providerUserIdForUpsert} email=${
        profile.email || null
      } resolved_user_id=${user ? user.id : null}`
    );

    if (created) {
      console.debug("[oauth/google] Created new auth_user:", {
        id: user.id,
        email: user.email,
      });
      console.debug(
        `[oauth/google] Linked social_account (google, sub=${providerUserIdForUpsert})`
      );
    } else {
      console.debug("[oauth/google] Resolved existing user:", {
        id: user.id,
        email: user.email,
      });
    }

    // set session cookie (durable session)
    if (session && session.id) {
      setSessionCookie(res, session.id);
      try {
        res.clearCookie("auth_token");
      } catch (e) {}
      console.debug(
        "[oauth/google] Session cookie set (httpOnly). session_id=",
        session.id
      );
    } else {
      // fallback: set JWT auth_token cookie for backward compatibility
      try {
        const role =
          user.role ||
          user.user_metadata?.role ||
          user.raw_user_meta_data?.role ||
          "user";
        const accountLevel =
          user.account_level ||
          user.user_metadata?.account_level ||
          "registered";
        const token = jwt.sign(
          { userId: user.id, role: role, account_level: accountLevel },
          process.env.JWT_SECRET || "secret",
          { expiresIn: "7d" }
        );
        res.cookie("sb-access-token", token, {
          maxAge: 1000 * 60 * 60 * 24 * 7,
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
          path: "/",
        });
        // Backward compatibility
        res.cookie("auth_token", token, {
          maxAge: 1000 * 60 * 60 * 24 * 7,
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
          path: "/",
        });
        console.debug("[oauth/google] JWT fallback cookie set (httpOnly)");
      } catch (e) {
        console.error(
          "[oauth/google] failed to set auth_token cookie:",
          e.message || e
        );
      }
    }

    // Post-auth page: posts message to window.opener (for popup flows) and closes; otherwise fallback redirect
    const frontendBase = process.env.FRONTEND_URL
      ? process.env.FRONTEND_URL.replace(/\/$/, "")
      : "";
    const isAdmin =
      user &&
      (String(user.role || "").toLowerCase() === "admin" ||
        user.is_super_admin === true);
    const fallback =
      frontendBase || (isAdmin ? "/admin-dashboard" : "/user-dashboard");
    res.setHeader("Content-Type", "text/html");
    return res.send(`<!doctype html><html><head><meta charset="utf-8"><title>Sign-in success</title></head><body><script>
    (function(){try{
      var payload = ${JSON.stringify({ provider: "google" })};
      if (window.opener && typeof window.opener.postMessage === 'function') {
        window.opener.postMessage({ type: 'oauth_success', provider: 'google', email: ${JSON.stringify(
          user?.email || null
        )} }, '*');
        window.close();
      } else {
        window.location.href = ${JSON.stringify(fallback)};
      }
    }catch(e){ window.location.href = ${JSON.stringify(fallback)}; }})();
    </script></body></html>`);
  } catch (err) {
    console.error("Google callback error:", err && (err.message || err));
    // Special handling for linking attempts performed during an authenticated session
    if (
      err &&
      err.message &&
      err.message.includes("OAuth linking is not allowed")
    ) {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.status(403)
        .send(`<!doctype html><html><head><meta charset="utf-8"><title>Linking not allowed</title></head><body style="font-family:Arial,Helvetica,sans-serif;padding:24px;direction:rtl">
        <h2>غير مسموح: ربط حساب خارجي أثناء جلسة تسجيل الدخول</h2>
        <p>يُمنع ربط حسابات Google تلقائياً أثناء جلسة تسجيل دخول. لربط حساب خارجي، يرجى الذهاب إلى صفحة إعدادات الحساب واستخدام خيار <strong>Link account</strong>.</p>
        <hr />
        <p style="font-size:0.9em;color:#666">If you are an administrator: linking should be performed via the account settings page.</p>
      </body></html>`);
      return;
    }
    // Special handling for identity collisions to provide a clear response and audit trail
    if (err && err.message && err.message.includes("Identity collision")) {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.status(409)
        .send(`<!doctype html><html><head><meta charset="utf-8"><title>Identity collision</title></head><body style="font-family:Arial,Helvetica,sans-serif;padding:24px;direction:rtl">
        <h2>مشكلة في المصادقة (Identity collision)</h2>
        <p>أكتشف النظام تعارض هوية عند محاولة تسجيل الدخول عبر Google. على ما يبدو تم ربط حساب Google هذا بحساب مستخدم موجود بالفعل بطريقة غير متوقعة.</p>
        <p>لأسباب أمنيّة لم يتم تسجيل الدخول. الرجاء التواصل مع فريق الدعم للمساعدة في حل المشكلة.</p>
        <hr />
        <p style="font-size:0.9em;color:#666">If you are an administrator: check the Audit Logs for action_type=identity_collision for details.</p>
      </body></html>`);
      return;
    }

    // Generic fallback (should be rare)
    return res.status(500).send("Internal server error");
  }
});

router.get("/github/callback", async (req, res) => {
  try {
    const code = req.query.code;
    if (!code) return res.status(400).send("Missing code");

    const tokenRes = await fetch(
      "https://github.com/login/oauth/access_token",
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          client_id: process.env.GITHUB_CLIENT_ID,
          client_secret: process.env.GITHUB_CLIENT_SECRET,
          code,
          redirect_uri: process.env.GITHUB_REDIRECT_URI,
        }),
      }
    );

    const tokenJson = await tokenRes.json();
    if (tokenJson.error) return res.status(400).send(tokenJson);

    const userRes = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `token ${tokenJson.access_token}`,
        Accept: "application/json",
      },
    });
    const emailsRes = await fetch("https://api.github.com/user/emails", {
      headers: {
        Authorization: `token ${tokenJson.access_token}`,
        Accept: "application/json",
      },
    });
    const profile = await userRes.json();
    const emails = await emailsRes.json();
    const primaryEmail = (emails || []).find((e) => e.primary) || emails[0];

    const normalized = {
      email: primaryEmail?.email || profile.email,
      name: profile.name || profile.login,
      picture: profile.avatar_url,
    };

    // If there is an authenticated session, reject linking attempts here
    if (req.user) {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.status(403)
        .send(`<!doctype html><html><head><meta charset="utf-8"><title>Linking not allowed</title></head><body style="font-family:Arial,Helvetica,sans-serif;padding:24px;direction:rtl">
        <h2>غير مسموح: ربط حساب خارجي أثناء جلسة تسجيل الدخول</h2>
        <p>يُمنع ربط حسابات GitHub تلقائياً أثناء جلسة تسجيل دخول. لربط حساب خارجي، يرجى الذهاب إلى صفحة إعدادات الحساب واستخدام خيار <strong>Link account</strong>.</p>
        <hr />
        <p style="font-size:0.9em;color:#666">If you are an administrator: linking should be performed via the account settings page.</p>
      </body></html>`);
      return;
    }

    const { user, session } = await upsertUserFromOAuth({
      provider: "github",
      providerUserId: profile.id ? String(profile.id) : null,
      profile: normalized,
      tokens: tokenJson,
      currentUser: req.user || null,
    });
    console.debug(
      "[oauth/github] Upserted user:",
      user && { id: user.id, email: user.email }
    );
    console.debug(
      "[oauth/github] Upserted user:",
      user && { id: user.id, email: user.email }
    );

    if (session && session.id) {
      setSessionCookie(res, session.id);
      try {
        res.clearCookie("auth_token");
      } catch (e) {}
      console.debug(
        "[oauth/github] Session cookie set (httpOnly). session_id=",
        session.id
      );
    } else {
      // fallback to JWT (set canonical sb-access-token + backward compatible auth_token)
      const role =
        user.role ||
        user.user_metadata?.role ||
        user.raw_user_meta_data?.role ||
        "user";
      const accountLevel =
        user.account_level || user.user_metadata?.account_level || "registered";
      const token = jwt.sign(
        { userId: user.id, role: role, account_level: accountLevel },
        process.env.JWT_SECRET || "secret",
        { expiresIn: "7d" }
      );
      res.cookie("sb-access-token", token, {
        maxAge: 1000 * 60 * 60 * 24 * 7,
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
        path: "/",
      });
      // Backward compatibility
      res.cookie("auth_token", token, {
        maxAge: 1000 * 60 * 60 * 24 * 7,
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
        path: "/",
      });
      console.debug("[oauth/github] JWT fallback cookie set (httpOnly)");
    }

    const frontendBase = process.env.FRONTEND_URL
      ? process.env.FRONTEND_URL.replace(/\/$/, "")
      : "";
    const isAdmin =
      user &&
      (String(user.role || "").toLowerCase() === "admin" ||
        user.is_super_admin === true);
    const fallback =
      frontendBase || (isAdmin ? "/admin-dashboard" : "/user-dashboard");
    res.setHeader("Content-Type", "text/html");
    return res.send(`<!doctype html><html><head><meta charset="utf-8"><title>Sign-in success</title></head><body><script>
    (function(){try{
      if (window.opener && typeof window.opener.postMessage === 'function') {
        window.opener.postMessage({ type: 'oauth_success', provider: 'github', email: ${JSON.stringify(
          user?.email || null
        )} }, '*');
        window.close();
      } else {
        window.location.href = ${JSON.stringify(fallback)};
      }
    }catch(e){ window.location.href = ${JSON.stringify(fallback)}; }})();
    </script></body></html>`);
  } catch (err) {
    console.error("GitHub callback error:", err);
    if (
      err &&
      err.message &&
      err.message.includes("OAuth linking is not allowed")
    ) {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.status(403)
        .send(`<!doctype html><html><head><meta charset="utf-8"><title>Linking not allowed</title></head><body style="font-family:Arial,Helvetica,sans-serif;padding:24px;direction:rtl">
        <h2>غير مسموح: ربط حساب خارجي أثناء جلسة تسجيل الدخول</h2>
        <p>يُمنع ربط حسابات GitHub تلقائياً أثناء جلسة تسجيل دخول. لربط حساب خارجي، يرجى الذهاب إلى صفحة إعدادات الحساب واستخدام خيار <strong>Link account</strong>.</p>
        <hr />
        <p style="font-size:0.9em;color:#666">If you are an administrator: linking should be performed via the account settings page.</p>
      </body></html>`);
      return;
    }
    return res.status(500).send("Internal server error");
  }
});

router.get("/discord/callback", async (req, res) => {
  try {
    const code = req.query.code;
    if (!code) return res.status(400).send("Missing code");

    const tokenRes = await fetch("https://discord.com/api/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.DISCORD_CLIENT_ID,
        client_secret: process.env.DISCORD_CLIENT_SECRET,
        code,
        grant_type: "authorization_code",
        redirect_uri: process.env.DISCORD_REDIRECT_URI,
      }),
    });

    const tokenJson = await tokenRes.json();
    if (tokenJson.error) return res.status(400).send(tokenJson);

    const userRes = await fetch("https://discord.com/api/users/@me", {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    const profile = await userRes.json();
    const normalized = {
      email: profile.email,
      name: profile.username,
      picture: profile.avatar
        ? `https://cdn.discordapp.com/avatars/${profile.id}/${profile.avatar}.png`
        : null,
    };

    // If there is an authenticated session, reject linking attempts here
    if (req.user) {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.status(403)
        .send(`<!doctype html><html><head><meta charset="utf-8"><title>Linking not allowed</title></head><body style="font-family:Arial,Helvetica,sans-serif;padding:24px;direction:rtl">
        <h2>غير مسموح: ربط حساب خارجي أثناء جلسة تسجيل الدخول</h2>
        <p>يُمنع ربط حسابات Discord تلقائياً أثناء جلسة تسجيل دخول. لربط حساب خارجي، يرجى الذهاب إلى صفحة إعدادات الحساب واستخدام خيار <strong>Link account</strong>.</p>
        <hr />
        <p style="font-size:0.9em;color:#666">If you are an administrator: linking should be performed via the account settings page.</p>
      </body></html>`);
      return;
    }

    const { user, session } = await upsertUserFromOAuth({
      provider: "discord",
      providerUserId: profile.id ? String(profile.id) : null,
      profile: normalized,
      tokens: tokenJson,
      currentUser: req.user || null,
    });
    console.debug(
      "[oauth/discord] Upserted user:",
      user && { id: user.id, email: user.email }
    );

    if (session && session.id) {
      setSessionCookie(res, session.id);
      try {
        res.clearCookie("auth_token");
      } catch (e) {}
      console.debug(
        "[oauth/discord] Session cookie set (httpOnly). session_id=",
        session.id
      );
    } else {
      // fallback to JWT (set canonical sb-access-token + backward compatible auth_token)
      const role =
        user.role ||
        user.user_metadata?.role ||
        user.raw_user_meta_data?.role ||
        "user";
      const accountLevel =
        user.account_level || user.user_metadata?.account_level || "registered";
      const token = jwt.sign(
        { userId: user.id, role: role, account_level: accountLevel },
        process.env.JWT_SECRET || "secret",
        { expiresIn: "7d" }
      );
      res.cookie("sb-access-token", token, {
        maxAge: 1000 * 60 * 60 * 24 * 7,
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
        path: "/",
      });
      // Backward compatibility
      res.cookie("auth_token", token, {
        maxAge: 1000 * 60 * 60 * 24 * 7,
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
        path: "/",
      });
      console.debug("[oauth/discord] JWT fallback cookie set (httpOnly)");
    }

    const frontendBase = process.env.FRONTEND_URL
      ? process.env.FRONTEND_URL.replace(/\/$/, "")
      : "";
    const isAdmin =
      user &&
      (String(user.role || "").toLowerCase() === "admin" ||
        user.is_super_admin === true);
    const fallback =
      frontendBase || (isAdmin ? "/admin-dashboard" : "/user-dashboard");
    res.setHeader("Content-Type", "text/html");
    return res.send(`<!doctype html><html><head><meta charset="utf-8"><title>Sign-in success</title></head><body><script>
    (function(){try{
      if (window.opener && typeof window.opener.postMessage === 'function') {
        window.opener.postMessage({ type: 'oauth_success', provider: 'discord', email: ${JSON.stringify(
          user?.email || null
        )} }, '*');
        window.close();
      } else {
        window.location.href = ${JSON.stringify(fallback)};
      }
    }catch(e){ window.location.href = ${JSON.stringify(fallback)}; }})();
    </script></body></html>`);
  } catch (err) {
    console.error("Discord callback error:", err);
    if (
      err &&
      err.message &&
      err.message.includes("OAuth linking is not allowed")
    ) {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.status(403)
        .send(`<!doctype html><html><head><meta charset="utf-8"><title>Linking not allowed</title></head><body style="font-family:Arial,Helvetica,sans-serif;padding:24px;direction:rtl">
        <h2>غير مسموح: ربط حساب خارجي أثناء جلسة تسجيل الدخول</h2>
        <p>يُمنع ربط حسابات Discord تلقائياً أثناء جلسة تسجيل دخول. لربط حساب خارجي، يرجى الذهاب إلى صفحة إعدادات الحساب واستخدام خيار <strong>Link account</strong>.</p>
        <hr />
        <p style="font-size:0.9em;color:#666">If you are an administrator: linking should be performed via the account settings page.</p>
      </body></html>`);
      return;
    }
    return res.status(500).send("Internal server error");
  }
});

export { upsertUserFromOAuth };
export default router;
