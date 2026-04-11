#!/usr/bin/env node
// Usage: node scripts/translate_missing_transcripts.js <roomId> [targetLang]

import MeetingTranscriptsRepository from "../src/infra/drizzle/repositories/MeetingTranscriptsRepository.js";
import MeetingTranslationsRepository from "../src/infra/drizzle/repositories/MeetingTranslationsRepository.js";
import TranscriptionService from "../src/services/ai/TranscriptionService.js";

async function main() {
  const roomId = process.argv[2];
  const target = process.argv[3] || "en";
  if (!roomId) {
    console.error(
      "Usage: node scripts/translate_missing_transcripts.js <roomId> [targetLang]"
    );
    process.exit(1);
  }

  console.log(`Translating transcripts for room ${roomId} -> ${target}`);
  const transcripts = await MeetingTranscriptsRepository.findByRoom(roomId, {
    page: 1,
    limit: 2000,
  });
  console.log(`Found ${transcripts.length} transcripts in room ${roomId}`);

  const existingTranslations = await MeetingTranslationsRepository.findByRoom(
    roomId,
    { page: 1, limit: 5000 }
  );
  const translatedSet = new Set(
    (existingTranslations || []).map(
      (t) => `${t.transcript_id}::${t.target_language}`
    )
  );

  let created = 0;
  for (const t of transcripts) {
    const key = `${t.transcript_id}::${target}`;
    if (translatedSet.has(key)) continue;
    try {
      const srcLang = t.language || "auto";
      const translated = await TranscriptionService.translateText(
        t.text,
        srcLang,
        target
      );
      if (!translated || translated.trim().length === 0) continue;
      if (translated.trim() === t.text.trim()) {
        // same as original, still insert as auto-translation to be explicit
      }

      const payload = {
        room_id: roomId,
        transcript_id: t.transcript_id,
        user_id: null,
        original_text: t.text,
        translated_text: translated,
        source_language: srcLang,
        target_language: target,
      };

      const inserted = await MeetingTranslationsRepository.create(payload);
      if (inserted && inserted.translation_id) {
        created++;
        console.log(`Created translation for transcript ${t.transcript_id}`);
      }
    } catch (err) {
      console.warn(
        `Failed to translate transcript ${t.transcript_id}:`,
        err && err.message ? err.message : err
      );
    }
  }

  console.log(`Done. Created ${created} translations.`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
