import express from "express";
import path from "path";
import cookieParser from "cookie-parser";
import session from "express-session";
import flash from "connect-flash";
import passport from "passport";
import { createClient } from "@supabase/supabase-js";
import { fileURLToPath } from "url";
import { dirname } from "path";
import languageMiddleware from "./middleware/language.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

import "dotenv/config";

const app = express();

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Middleware
app.use(cookieParser(process.env.SESSION_SECRET));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(
  session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      maxAge: 1000 * 60 * 60 * 24 * 7,
    },
  })
);
app.use(languageMiddleware);
app.use(flash());
app.use(passport.initialize());
app.use(passport.session());

// View engine setup
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "../../client/views"));
app.use(express.static(path.join(__dirname, "../../client/public")));

// Pass Supabase client to routes
app.use((req, res, next) => {
  req.supabase = supabase;
  res.locals.isAuthenticated = req.isAuthenticated();
  next();
});

// Import and use routes
import authRoutes from "./routes/auth.js";
import frontendRoutes from "../../client/routes/frontend-routes.js";
import adminRoutes from "./routes/admin.js";

app.use("/admin", adminRoutes);
app.use("/auth", authRoutes);
app.use("/", frontendRoutes);

export default app;
