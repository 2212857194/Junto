import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import { Strategy as GitHubStrategy } from "passport-github2";
import User from "../models/User.js";

const getLanguageFromReq = (req) => {
  return req?.query?.lang || req?.cookies?.lang || "en";
};

// إستراتيجية المحلي - مصححة
passport.use(
  new LocalStrategy(
    {
      usernameField: "email",
      passwordField: "password",
      passReqToCallback: true, // هذا يتطلب req كمعامل أول
    },
    async (req, email, password, done) => {
      // التصحيح: إضافة req كمعامل أول
      try {
        const currentLang = getLanguageFromReq(req);
        const user = await User.findByEmail(email);

        if (!user) {
          return done(null, false, {
            message: "invalid_email_password",
            lang: currentLang,
          });
        }

        if (!user.password) {
          return done(null, false, {
            message: "social_account_error",
            lang: currentLang,
          });
        }

        const isValidPassword = await User.verifyPassword(
          password,
          user.password
        );

        if (!isValidPassword) {
          return done(null, false, {
            message: "invalid_email_password",
            lang: currentLang,
          });
        }

        await User.updateLastLogin(user.id);
        return done(null, user);
      } catch (error) {
        return done(error);
      }
    }
  )
);

// إستراتيجية Google - مصححة
passport.use(
  new GoogleStrategy(
    {
      clientID: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackURL: process.env.GOOGLE_CALLBACK_URL,
      proxy: true,
    },
    async (accessToken, refreshToken, profile, done) => {
      try {
        if (!profile.emails || !profile.emails[0]) {
          return done(null, false, {
            message: "لا يمكن الوصول إلى البريد الإلكتروني من Google",
          });
        }

        let user = await User.findByEmail(profile.emails[0].value);

        if (user) {
          await User.updateSocialLogin(user.id, {
            provider: "google",
            provider_id: profile.id,
            avatar: profile.photos?.[0]?.value,
          });
          await User.updateLastLogin(user.id);
        } else {
          user = await User.create({
            email: profile.emails[0].value,
            name: profile.displayName || profile.name?.givenName || "مستخدم",
            avatar: profile.photos?.[0]?.value,
            provider: "google",
            provider_id: profile.id,
            is_verified: true,
          });
        }

        return done(null, user);
      } catch (error) {
        console.error("Google Strategy Error:", error);
        return done(error);
      }
    }
  )
);

// إستراتيجية GitHub - مصححة
passport.use(
  new GitHubStrategy(
    {
      clientID: process.env.GITHUB_CLIENT_ID,
      clientSecret: process.env.GITHUB_CLIENT_SECRET,
      callbackURL: process.env.GITHUB_CALLBACK_URL,
      scope: ["user:email"],
      proxy: true,
    },
    async (accessToken, refreshToken, profile, done) => {
      try {
        let email;
        if (profile.emails && profile.emails.length > 0) {
          email = profile.emails[0].value;
        } else {
          try {
            const response = await fetch("https://api.github.com/user/emails", {
              headers: { Authorization: `token ${accessToken}` },
            });
            const emails = await response.json();
            const primaryEmail = emails.find((e) => e.primary);
            email = primaryEmail
              ? primaryEmail.email
              : `${profile.username}@github.com`;
          } catch {
            email = `${profile.username}@github.com`;
          }
        }

        let user = await User.findByEmail(email);

        if (user) {
          await User.updateSocialLogin(user.id, {
            provider: "github",
            provider_id: profile.id,
            avatar: profile.photos?.[0]?.value,
          });
          await User.updateLastLogin(user.id);
        } else {
          user = await User.create({
            email: email,
            name: profile.displayName || profile.username || "مستخدم GitHub",
            avatar: profile.photos?.[0]?.value,
            provider: "github",
            provider_id: profile.id,
            is_verified: true,
          });
        }

        return done(null, user);
      } catch (error) {
        console.error("GitHub Strategy Error:", error);
        return done(error);
      }
    }
  )
);

// Serialize user
passport.serializeUser((user, done) => {
  done(null, user.id);
});

// Deserialize user
passport.deserializeUser(async (id, done) => {
  try {
    const user = await User.findById(id);
    done(null, user);
  } catch (error) {
    done(error);
  }
});

export default passport;
