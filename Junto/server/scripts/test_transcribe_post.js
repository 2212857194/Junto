import "dotenv/config";
import transcriptionService from "../src/services/ai/TranscriptionService.js";
import MeetingTranscriptsRepository from "../src/infra/drizzle/repositories/MeetingTranscriptsRepository.js";
import MeetingTranslationsRepository from "../src/infra/drizzle/repositories/MeetingTranslationsRepository.js";

// Monkeypatch DB repo methods to avoid DB dependency in this test
MeetingTranscriptsRepository.create = async (data) => {
  console.log(
    "[stub] MeetingTranscriptsRepository.create called with:",
    JSON.stringify(data, null, 2)
  );
  return { transcript_id: "stub-id-" + Date.now(), ...data };
};
MeetingTranslationsRepository.create = async (data) => {
  console.log(
    "[stub] MeetingTranslationsRepository.create called with:",
    JSON.stringify(data, null, 2)
  );
  return { translation_id: "stub-tr-" + Date.now(), ...data };
};

(async function run() {
  const svc = transcriptionService;
  await svc.initialize("test-room-1");

  console.log(
    "\n=== Interim (non-final) transcript with requested outputLanguage=en ==="
  );
  const interim = await svc.processTranscript({
    text: "مرحبا، سأقوم بإعداد التقرير لاحقًا",
    speaker: "Danya",
    userId: "00000000-0000-4000-8000-000000000001",
    isFinal: false,
    language: "ar",
    outputLanguage: "en",
  });
  console.log("Interim result:", interim);

  console.log("\n=== Final transcript (same text) ===");
  const final = await svc.processTranscript({
    text: "مرحبا، سأقوم بإعداد التقرير لاحقًا",
    speaker: "Danya",
    userId: "00000000-0000-4000-8000-000000000001",
    isFinal: true,
    language: "ar",
    outputLanguage: "en",
  });
  console.log("Final result:", final);

  console.log("\n=== Short / incomplete sentence test (interim) ===");
  const shortInterim = await svc.processTranscript({
    text: "ملاحظة",
    speaker: "Ali",
    userId: null,
    isFinal: false,
    language: "ar",
    outputLanguage: "en",
  });
  console.log("Short interim result:", shortInterim);

  console.log(
    "\n=== Temporary interruption - empty text should be rejected ==="
  );
  const empty = await svc.processTranscript({
    text: "",
    speaker: "",
    userId: null,
    isFinal: false,
    language: "ar",
    outputLanguage: "en",
  });
  console.log("Empty result (should be null):", empty);

  process.exit(0);
})();
