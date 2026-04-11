import { google } from "googleapis";

class GoogleCalendarConfig {
  constructor() {
    // استخدام متغيرات بيئة مختلفة للتقويم
    const clientId =
      process.env.GOOGLE_CALENDAR_CLIENT_ID || process.env.GOOGLE_CLIENT_ID;
    const clientSecret =
      process.env.GOOGLE_CALENDAR_CLIENT_SECRET ||
      process.env.GOOGLE_CLIENT_SECRET;
    const redirectUri =
      process.env.GOOGLE_CALENDAR_REDIRECT_URI ||
      process.env.GOOGLE_REDIRECT_URI ||
      "http://localhost:3000/api/v1/calendar/google/callback";

    this.oauth2Client = new google.auth.OAuth2(
      clientId,
      clientSecret,
      redirectUri
    );

    this.scopes = [
      "https://www.googleapis.com/auth/calendar",
      "https://www.googleapis.com/auth/calendar.events",
    ];
    // keep redirectUri handy for logging and consistent usage
    this.redirectUri = redirectUri;
  }

  getAuthUrl() {
    const authUrl = this.oauth2Client.generateAuthUrl({
      access_type: "offline",
      scope: this.scopes,
      prompt: "consent",
      include_granted_scopes: true,
      redirect_uri: this.redirectUri,
    });

    console.log("🔗 Generated Google Calendar OAuth URL");
    console.log("Using redirect_uri:", this.redirectUri);

    return authUrl;
  }

  async getTokens(code) {
    try {
      console.log("🔄 Exchanging code for tokens...");
      const { tokens } = await this.oauth2Client.getToken(code);
      console.log("✅ Tokens received successfully");
      return tokens;
    } catch (error) {
      console.error("❌ Error getting tokens:", error);
      throw error;
    }
  }

  setCredentials(tokens) {
    this.oauth2Client.setCredentials(tokens);
  }

  getCalendarService() {
    return google.calendar({ version: "v3", auth: this.oauth2Client });
  }
}

// تصدير نسخة من الكلاس
export default new GoogleCalendarConfig();
