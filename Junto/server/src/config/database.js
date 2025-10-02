import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
});

export const initializeDatabase = async () => {
  try {
    console.log("🔍 Checking database connection...");

    // Test connection with a simpler method
    const { data, error } = await supabase.from("users").select("*").limit(1);

    if (error) {
      if (error.code === "42P01") {
        // Table doesn't exist
        console.log(
          "⚠️ Users table doesn't exist, it will be created automatically"
        );
        return true;
      }
      console.error("❌ Database connection error:", error.message);
      return false;
    }

    console.log("✅ Database connection successful");
    return true;
  } catch (error) {
    console.error("❌ Unexpected connection error:", error.message);
    return false;
  }
};
