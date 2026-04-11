// server.js
import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import app from "./src/app.js";
import { createServer } from "http";
import cors from "cors";
import { ExpressPeerServer } from "peer";
import initializeSocketIO from "./src/sockets/index.js";
import reminderProcessor from "./src/services/calendar/reminderProcessor.js";

// --- إعدادات المسارات الجديدة ---
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// تحديد مكان مجلد الـ Views (الصفحات)
app.set("views", path.join(__dirname, "../client/views"));
app.set("view engine", "ejs");

// خدمة الملفات الثابتة من مجلد public
app.use(express.static(path.join(__dirname, "../client/public")));

// خدمة المكتبات من node_modules مباشرة
app.use(
  "/js/lib/lucide.min.js",
  express.static(
    path.join(__dirname, "../node_modules/lucide/dist/umd/lucide.js"),
  ),
);

app.use(
  "/js/lib/peerjs.min.js",
  express.static(
    path.join(__dirname, "../node_modules/peerjs/dist/peerjs.min.js"),
  ),
);

// Serve chart.js UMD directly from node_modules if available
app.use(
  "/js/lib/chart.min.js",
  express.static(
    path.join(__dirname, "../node_modules/chart.js/dist/chart.umd.min.js"),
  ),
);

// خدمة socket.io من node_modules
app.use(
  "/socket.io/socket.io.js",
  express.static(
    path.join(__dirname, "../node_modules/socket.io/client-dist/socket.io.js"),
  ),
);

// بديل: نسخ الملفات إلى مجلد public عند بدء التشغيل
import fs from "fs";
import { promisify } from "util";
const copyFile = promisify(fs.copyFile);

async function copyLibFiles() {
  try {
    const publicLibDir = path.join(__dirname, "../client/public/js/lib");
    if (!fs.existsSync(publicLibDir)) {
      fs.mkdirSync(publicLibDir, { recursive: true });
    }

    // نسخ lucide
    const lucideSource = path.join(
      __dirname,
      "../node_modules/lucide/dist/umd/lucide.js",
    );
    const lucideDest = path.join(publicLibDir, "lucide.min.js");
    if (fs.existsSync(lucideSource) && !fs.existsSync(lucideDest)) {
      await copyFile(lucideSource, lucideDest);
      console.log("✅ Copied lucide.min.js to public/js/lib/");
    }

    // نسخ peerjs
    const peerjsSource = path.join(
      __dirname,
      "../node_modules/peerjs/dist/peerjs.min.js",
    );
    const peerjsDest = path.join(publicLibDir, "peerjs.min.js");
    if (fs.existsSync(peerjsSource) && !fs.existsSync(peerjsDest)) {
      await copyFile(peerjsSource, peerjsDest);
      console.log("✅ Copied peerjs.min.js to public/js/lib/");
    }

    // نسخ socket.io
    const socketioSource = path.join(
      __dirname,
      "../node_modules/socket.io/client-dist/socket.io.js",
    );
    const socketioDest = path.join(publicLibDir, "socket.io.js");
    if (fs.existsSync(socketioSource) && !fs.existsSync(socketioDest)) {
      await copyFile(socketioSource, socketioDest);
      console.log("✅ Copied socket.io.js to public/js/lib/");
    }
    // نسخ chart.js (يوفر ملف UMD للعميل)
    const chartSource = path.join(
      __dirname,
      "../node_modules/chart.js/dist/chart.umd.min.js",
    );
    const chartDest = path.join(publicLibDir, "chart.min.js");
    if (fs.existsSync(chartSource) && !fs.existsSync(chartDest)) {
      await copyFile(chartSource, chartDest);
      console.log("✅ Copied chart.min.js to public/js/lib/");
    }
  } catch (error) {
    console.warn("⚠️ Could not copy library files:", error.message);
  }
}

// ------------------------------

// Global diagnostics: log unhandled rejections and uncaught exceptions to aid debugging
process.on("unhandledRejection", (reason, p) => {
  console.error(
    "Unhandled Promise Rejection at:",
    p,
    "reason:",
    reason && (reason.stack || reason),
  );
});
process.on("uncaughtException", (err) => {
  console.error("Uncaught Exception:", err && (err.stack || err));
});

const PORT = process.env.PORT || 3000;

const startServer = async () => {
  try {
    console.log("🚀 Starting server...");

    // نسخ ملفات المكتبات أولاً
    await copyLibFiles();

    if (process.env.NODE_ENV === "production") {
      RetentionService.scheduleCleanup();
      console.log("✅ تم تفعيل خدمة تنظيف الغرف المنتهية");
    }

    // 1. تفعيل الـ CORS للموقع بشكل عام
    app.use(
      cors({
        origin: "*",
        methods: ["GET", "POST"],
      }),
    );

    // Robust listen: try starting at PORT and if in use, try subsequent ports up to a limit
    const basePort = Number(process.env.PORT) || Number(PORT) || 3000;
    let listenPort = basePort;
    const maxRetries = 10;

    // Try to bind a fresh server instance for each port attempt to avoid reusing
    // a server that may be left in an errored state. Only after successful bind
    // do we attach PeerServer and Socket.IO to the bound server.
    const attemptListen = (portToTry, retriesLeft) =>
      new Promise((resolve, reject) => {
        const server = createServer(app);

        const onError = (err) => {
          server.removeListener("listening", onListening);
          server.close?.();
          if (err && err.code === "EADDRINUSE" && retriesLeft > 0) {
            console.warn(
              `Port ${portToTry} in use, attempting next port ${portToTry + 1}...`,
            );
            setTimeout(() => {
              attemptListen(portToTry + 1, retriesLeft - 1)
                .then(resolve)
                .catch(reject);
            }, 250);
          } else {
            reject(err);
          }
        };

        const onListening = () => {
          server.removeListener("error", onError);
          resolve(server);
        };

        server.once("error", onError);
        server.once("listening", onListening);
        try {
          server.listen(portToTry);
        } catch (err) {
          // handle synchronous listen errors (EADDRINUSE can be thrown synchronously on some platforms)
          onError(err);
        }
      });

    try {
      const boundServer = await attemptListen(listenPort, maxRetries);

      // Attach PeerServer and Socket.IO to the successfully bound server
      const peerServer = ExpressPeerServer(boundServer, {
        path: "/",
        debug: true,
        allow_discovery: false,
        proxied: true, 
        corsOptions: {
          origin: "*",
          methods: ["GET", "POST"],
        },
      });

      app.use("/peerjs", peerServer);
      console.log("✅ PeerServer mounted at /peerjs");

      const io = initializeSocketIO(boundServer);

      const address = boundServer.address();
      const boundPort = typeof address === "object" ? address.port : listenPort;
      console.log(`✅ Server running on http://localhost:${boundPort}`);
      console.log(`📚 Libraries served from: /js/lib/`);
      console.log(
        `📁 Public folder: ${path.join(__dirname, "../client/public")}`,
      );
      try {
        // Start reminders scheduler (runs every minute by default)
        reminderProcessor.startScheduler();
        console.log("✅ Calendar reminder scheduler started");
      } catch (e) {
        console.warn("Failed to start reminder scheduler:", e?.message || e);
      }
    } catch (e) {
      console.error("❌ Server failed to bind to a port:", e && (e.stack || e));
      process.exit(1);
    }
  } catch (error) {
    console.error("❌ Server initialization failed:", error);
    process.exit(1);
  }
};

startServer();
