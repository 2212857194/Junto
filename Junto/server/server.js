import "dotenv/config";
import app from "./src/app.js";
import { initializeDatabase } from "./src/config/database.js";

const PORT = process.env.PORT || 3000;

const startServer = async () => {
  try {
    console.log("🚀 Starting server...");

    const dbInitialized = await initializeDatabase();

    if (!dbInitialized) {
      console.log("⚠️ Continuing with database issues...");
    }

    app.listen(PORT, () => {
      console.log(`✅ Server running on http://localhost:${PORT}`);
      console.log(`🔐 Authentication system ready`);
      console.log(`🌐 Environment: ${process.env.NODE_ENV}`);
    });
  } catch (error) {
    console.error("❌ Server initialization failed:", error);
    process.exit(1);
  }
};

startServer();
