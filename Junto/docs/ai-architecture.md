AI Features — Distributed Processing Architecture

Overview

This document outlines the high-level architecture for integrating distributed AI features into the Junto meeting system. It follows the project constraints: keep WebRTC stable, respect room-level policies (host overrides), maintain a Single Source of Truth (SSOT), and synchronize state in real-time via Socket.io.

Key Principles

- Distributed processing: lightweight/latency-sensitive work runs client-side; heavy or stateful work runs server-side.
- Room-level priority: host settings in `room_ai_settings` (level 4) always override user preferences.
- Real-time sync: Socket.io channels for commands, feature toggles, captions, and AI events.
- Non-blocking: CPU-heavy tasks run in Web Workers (client) or background jobs (server).
- Telemetry & logging: media events and echo detection logged in `media_events_log`.

Client Responsibilities

- Audio processing (RNNoise via WASM, Web Audio): local only; also visualizer UI.
- Smart compose (natural): local n-gram/Markov-based prediction; optional Hf inference fallback over network.
- Host-only recording: MediaRecorder to capture combined audio+video then POST to server for upload.
- Sign Language recognition: mediapipe hands + lightweight classifier inside a Web Worker that sends landmarks to server via socket events.
- Speech-to-text: Chrome WebSpeech API (webkitSpeechRecognition) for low-latency captions.

Server Responsibilities

- TranslationService: translate text per user preferences (libretranslate fallback to Hf when configured).
- AIOrchestratorService: compose meeting-level features (meeting bot queries, summary orchestration, background summarization jobs).
- SummarizerService: server-side summarization (Hf/Gemini integration) run in background and store results in `ai_summaries`.
- MediaEventsService: logs echo/spatial events to DB and enforces policy actions (mute, warn) when necessary.
- ai-socket-handlers: central point to react to client events and apply host-level policies immediately.

Socket.io Events (examples)

- From client to server:
  - `ai:stt:text` — send recognized text for translation and captioning
  - `ai:sign:landmarks` — send compressed hand landmarks for classification
  - `ai:recording:upload` — server upload request (hosts only)
  - `ai:echo:detect` — suspected echo / proximity event
  - `ai:compose:request` — optional request for server-assisted suggestions

- From server to client:
  - `ai:caption` — translated/filtered caption to display per user
  - `ai:sign:detected` — sign language classification results
  - `ai:feature:disable` — when host disables a feature (policy enforcement)
  - `ai:meeting:summary` — post-meeting summary

Security & Privacy

- Audio processing (RNNoise) runs locally; no raw audio is uploaded unless user explicitly records and uploads.
- Sign language processing sends only hand landmarks (X,Y) — never raw frames.
- Translation uses server-side translation; user preferences stored in `user_ai_preferences`.

Next steps / Integration Points

- Add server services and socket handlers (TranslationService, SummarizerService, MediaEventsService, ai-socket-handlers).
- Add client modules: `audio-processor.js`, `smart-compose.js`, `sign-language-worker.js` (+ main wrapper), `recording-manager.js`.
- Wire STT -> server translation -> caption broadcast.
- Implement background job trigger at meeting end to summarize and store results and send email to host.

