import RoomsRepository from "../src/infra/drizzle/repositories/RoomsRepository.js";
import MeetingTranscriptsRepository from "../src/infra/drizzle/repositories/MeetingTranscriptsRepository.js";
import AiSummariesRepository from "../src/infra/drizzle/repositories/AiSummariesRepository.js";
import RoomParticipantsRepository from "../src/infra/drizzle/repositories/RoomParticipantsRepository.js";
import summarizerService from "../src/services/ai/summarizerService.js";

(async function run() {
  try {
    console.log("Scanning rooms for missing summaries...");
    const rooms = await RoomsRepository.findMany({ page: 1, limit: 10000 });
    let processed = 0;
    for (const r of rooms) {
      try {
        // Only consider rooms with AI features enabled
        if (!r.enable_ai_features) continue;

        const summaryCount = await AiSummariesRepository.countByRoom(r.room_id);
        if (summaryCount > 0) continue; // already has summary

        const transcriptCount = await MeetingTranscriptsRepository.countByRoom(
          r.room_id,
        );
        if (!transcriptCount || transcriptCount === 0) continue; // nothing to summarize

        // Ensure room has no active participants (we only summarize after everyone left)
        const activeCount = await RoomParticipantsRepository.countActiveByRoom(
          r.room_id,
        );
        if (activeCount && activeCount > 0) continue;

        // run finalization (sends emails)
        console.log("Generating summary for room:", r.room_id);
        const res = await summarizerService.finalizeMeeting(r.room_id, {
          sendEmail: true,
        });
        console.log(
          "Result for room",
          r.room_id,
          res?.success ? "OK" : "FAILED",
          res?.error || "",
        );
        processed++;
      } catch (e) {
        console.warn("Error processing room", r.room_id, e?.message || e);
      }
    }
    console.log(`Done. Processed ${processed} rooms.`);
  } catch (err) {
    console.error("generate_missing_summaries failed:", err);
    process.exit(1);
  }
  process.exit(0);
})();
