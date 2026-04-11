import summarizerService from "../src/services/ai/summarizerService.js";
import MeetingTranscriptsRepository from "../src/infra/drizzle/repositories/MeetingTranscriptsRepository.js";
import AiSummariesRepository from "../src/infra/drizzle/repositories/AiSummariesRepository.js";

(async function run() {
  const roomId = "6aba9329-a954-4541-9e90-1f4949ae82ba";

  // sample transcript row based on user's data
  const sampleTranscript = {
    transcript_id: "fc4576d8-e4fe-43cc-b078-9a7dccbe1de3",
    room_id: roomId,
    user_id: null,
    speaker_name: "Danya Musbah",
    text: "صوت صوت",
    language: "ar",
    start_time: null,
    end_time: null,
    confidence: 0.8,
    is_final: true,
    created_at: "2026-01-16 07:50:54.346+07",
    is_private: false,
  };

  // backup originals
  const origFindByRoom = MeetingTranscriptsRepository.findByRoom;
  const origCreateSummary = AiSummariesRepository.create;

  try {
    // monkeypatch findByRoom to return our sample
    MeetingTranscriptsRepository.findByRoom = async (rid, opts = {}) => {
      if (rid === roomId) return [sampleTranscript];
      return [];
    };

    // monkeypatch AiSummariesRepository.create to log and return mock
    AiSummariesRepository.create = async (data) => {
      console.log("\n--- AiSummariesRepository.create called with: ---");
      console.log(JSON.stringify(data, null, 2));
      return { summary_id: "test-summary-id", ...data };
    };

    console.log("Running summarizerService.finalizeMeeting for room:", roomId);
    const res = await summarizerService.finalizeMeeting(roomId, {
      sendEmail: false,
    });
    console.log("\nResult:");
    console.log(res);
  } catch (err) {
    console.error("Test failed:", err);
  } finally {
    // restore originals
    MeetingTranscriptsRepository.findByRoom = origFindByRoom;
    AiSummariesRepository.create = origCreateSummary;
    process.exit(0);
  }
})();
