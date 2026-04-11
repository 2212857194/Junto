import express from "express";
const router = express.Router();

// Helper to build provider authorize URLs for server-side OAuth flows
function buildProviderUrl(provider, redirectTo) {
  if (provider === "google") {
    const params = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      redirect_uri: process.env.GOOGLE_REDIRECT_URI,
      response_type: "code",
      scope: "openid email profile",
      access_type: "offline",
      prompt: "consent",
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  if (provider === "github") {
    const params = new URLSearchParams({
      client_id: process.env.GITHUB_CLIENT_ID,
      redirect_uri: process.env.GITHUB_REDIRECT_URI,
      scope: "read:user user:email",
      allow_signup: "true",
    });
    return `https://github.com/login/oauth/authorize?${params.toString()}`;
  }

  if (provider === "discord") {
    const params = new URLSearchParams({
      client_id: process.env.DISCORD_CLIENT_ID,
      redirect_uri: process.env.DISCORD_REDIRECT_URI,
      response_type: "code",
      scope: "identify email",
    });
    return `https://discord.com/api/oauth2/authorize?${params.toString()}`;
  }

  return null;
}

// Route to initiate social login
router.post("/social-login", async (req, res) => {
  try {
    const { provider } = req.body;

    // Build provider-specific authorize URL and return it to the client.
    // The client will redirect the browser to this URL to start the OAuth flow.
    const frontendBase =
      process.env.FRONTEND_URL || `${req.protocol}://${req.get("host")}`;
    const redirectTo = `${frontendBase.replace(/\/$/, "")}/auth/accounts`;

    const url = buildProviderUrl(provider, redirectTo);

    if (!url) {
      const msg =
        res && typeof res.__ === "function"
          ? res.__("missing_tokens")
          : "Bad request";
      if (req.accepts("html")) {
        return res
          .status(400)
          .render("pages/errors/400", { user: req.user, message: msg });
      }
      return res.status(400).json({ error: msg });
    }

    console.debug(`[auth-accounts] Generated OAuth URL for ${provider}:`, url);
    res.json({ url });
  } catch (error) {
    const msg =
      res && typeof res.__ === "function"
        ? res.__("internal_server_error")
        : "Internal server error";
    if (req.accepts("html")) {
      return res
        .status(500)
        .render("pages/errors/500", { user: req.user, message: msg });
    }
    return res.status(500).json({ error: msg });
  }
});

// Endpoint to accept tokens from the browser and set httpOnly cookies
router.post("/session", (req, res) => {
  try {
    const { access_token, refresh_token, expires_in } = req.body;

    if (!access_token || !refresh_token) {
      const msg =
        res && typeof res.__ === "function"
          ? res.__("missing_tokens")
          : "Missing tokens";
      if (req.accepts("html")) {
        return res
          .status(400)
          .render("pages/errors/400", { user: req.user, message: msg });
      }
      return res.status(400).json({ error: msg });
    }

    const accessMaxAge = (Number(expires_in || 3600) - 60) * 1000;
    const refreshMaxAge = 1000 * 60 * 60 * 24 * 365;

    res.cookie("sb-access-token", access_token, {
      maxAge: accessMaxAge,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    });

    res.cookie("sb-refresh-token", refresh_token, {
      maxAge: refreshMaxAge,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    });

    return res.json({ success: true });
  } catch (err) {
    const msg =
      res && typeof res.__ === "function"
        ? res.__("failed_set_session")
        : "Failed to set session";
    if (req.accepts("html")) {
      return res
        .status(500)
        .render("pages/errors/500", { user: req.user, message: msg });
    }
    return res.status(500).json({ error: msg });
  }
});

export default router;
