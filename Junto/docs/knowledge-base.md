# Junto Chatbot Knowledge Base — System Overview

## English / EN

### 1. Overview

This document summarizes the chatbot/knowledge components inside the Junto codebase, the main services, data flows, and where to find implementation. It intentionally avoids any sensitive values (API keys, secrets, user data).

### 2. High-level components

- Client UI: `client/views/partials/user-dashboard/floating-chat.ejs` — floating chat widget that sends `chatbot:send` events and calls server `/chat` endpoint.
- Server routes: `server/src/routes/chatbot.js` — public `POST /chat`, authenticated `GET/DELETE /history`, `GET /info`.
- Controller: `server/src/controllers/chatbotController.js` — accepts messages, detects language, calls `chatbotService`, logs (if authenticated) to conversations repo.
- Service (RAG + AI): `server/src/services/chatbotService.js` — primary orchestration: knowledge search (vector + legacy), AI generation, HF/Google fallbacks, conversation history cache.
- Embedding and AI services: `server/src/services/ai/EmbeddingService.js`, `GoogleAIService.js`, `EmbeddingService` used to generate embeddings; `sync-embeddings.js` script to backfill embeddings.
- Vector knowledge repo: `server/src/infra/drizzle/repositories/ChatbotVKnowledgeRepository.js` — stores `chatbot_v_knowledge` with fields: id, content, metadata, embedding (stored as text JSON).
- Legacy knowledge repo: `server/src/infra/drizzle/repositories/ChatbotKnowledgeRepository.js` — full-text knowledge table `chatbot_knowledge` with category, question, answer, language, keywords.
- Conversation logs: `server/src/infra/drizzle/repositories/ChatbotConversationsRepository.js` and DB table `chatbot_conversations`.
- Admin controllers: `server/src/controllers/admin/chatbotKnowledgeController.js` — admin actions to add/list/delete knowledge and trigger embedding jobs.

### 3. Data flow (simplified)

1. User types message in web UI -> frontend dispatches `chatbot:send` -> server `POST /chat` handled by `chatbotController.handleMessage`.
2. Controller detects language and forwards message to `chatbotService.processMessage(userMessage, userId, language)`.
3. `chatbotService.processMessage`:
   - Calls `searchKnowledgeBase(query)` which:
     - Attempts embedding generation via `EmbeddingService`.
     - If embedding present, calls Postgres RPC `match_knowledge` via `ChatbotVKnowledgeRepository.matchKnowledge` for vector similarity (RAG) on `chatbot_v_knowledge`.
     - If vector matches found returns best match (content, similarity, topic).
     - If no vector match, falls back to keyword search (`chatbot_knowledge.keywords`), then full-text search using `ChatbotKnowledgeRepository.searchByQuestion` and normalization steps for Arabic.
   - If knowledge match found -> returns answer to controller and logs conversation (if user authenticated).
   - If no knowledge match -> `generateAIResponse(prompt, context, language)` is called which uses:
     - `GoogleAIService` (Gemini) when configured.
     - Optionally Hugging Face (`@huggingface/inference`) if `ALLOW_HF_FALLBACK=true` and HF API key present.
     - Otherwise returns curated fallback responses.
4. When new vector knowledge entries are created or exist without embeddings, the helper script `sync-embeddings.js` uses `GoogleAIService.embedText` to generate embeddings and updates `chatbot_v_knowledge.embedding`.

### 4. Database tables (relevant)

- chatbot_v_knowledge (schema file: `server/src/infra/drizzle/schema/chatbot_v_knowledge.js`)
  - id (uuid)
  - content (text)
  - metadata (jsonb)
  - embedding (text) — JSON text array of floats

- chatbot_knowledge (schema file: `server/src/infra/drizzle/schema/chatbot_knowledge.js`)
  - id, category, question, answer, language, keywords (text[]), is_active, created_at, updated_at

- chatbot_conversations (see `scripts/db/database.sql`) — stores user_id, user_message (trimmed), bot_response (trimmed), source, topic, timestamps

Note: All repositories use `drizzle-orm` wrappers for queries; some repository functions call raw `pgPool.query` for full-text searches or RPC calls.

### 5. AI Providers & Key env variables

(Do not store secret values in docs — only variable names listed.)

- GOOGLE_AI_API_KEY, GOOGLE_APPLICATION_CREDENTIALS — used by `GoogleAIService` for Gemini generation and embeddings.
- HUGGING_FACE_API_KEY — optional; when present `chatbotService` may initialize a HF client for generation fallback.
- CHATBOT_MODEL, CHATBOT_MAX_TOKENS, CHATBOT_TEMPERATURE — runtime config for generation.
- FORCE_GOOGLE_AI, ALLOW_HF_FALLBACK — toggles to force or allow fallbacks.
- HUGGING_FACE credentials or inference-provider setup may be required for certain HF models.

### 6. How to add or update knowledge

- Legacy manual entries: use `chatbot_knowledge` table via admin APIs (see `admin/chatbotKnowledgeController.js`).
- Vector knowledge: add rows to `chatbot_v_knowledge` with `content` and optional `metadata`; run `sync-embeddings.js` (or admin `generateEmbeddings` job) to compute/store embeddings.

### 7. Security & Privacy notes

- This document does NOT include any secret values or user data.
- Conversation logging: authenticated user conversations are stored in `chatbot_conversations` — follow retention and PII policies in deployment.
- Environment variables must be set on the host, not committed to source code. `.env.example` exists in `server/` to show names only.
- Postgres RPC `match_knowledge` executes vector similarity in DB — embedding arrays are passed to the RPC; ensure network and DB access are protected.

### 8. Key files & entry points

- Frontend chat widget: `client/views/partials/user-dashboard/floating-chat.ejs`
- Server entry: `server/server.js` (app init, middleware)
- Chatbot orchestration: `server/src/services/chatbotService.js`
- Embeddings/AI: `server/src/services/ai/GoogleAIService.js`, `server/src/services/ai/EmbeddingService.js`, `sync-embeddings.js`
- Repositories: `server/src/infra/drizzle/repositories/*` (ChatbotVKnowledgeRepository.js, ChatbotKnowledgeRepository.js, ChatbotConversationsRepository.js)
- Admin API controller: `server/src/controllers/admin/chatbotKnowledgeController.js`

---

## العربية / AR

### 1. نظرة عامة

توثيق مُلخّص لمكونات شات بوت/قاعدة المعرفة داخل مشروع Junto: مكونات النظام، سير البيانات، وأماكن الملفات المهمة. الوثيقة لا تحتوي على قيم سرية أو بيانات مستخدمين.

### 2. المكونات الأساسية

- واجهة المستخدم: `client/views/partials/user-dashboard/floating-chat.ejs` — عنصر الدردشة العائم الذي يرسل أحداث ويدعو نقطة النهاية `/chat` في الخادم.
- المسارات: `server/src/routes/chatbot.js` — `POST /chat` مفتوح، و`GET/DELETE /history` للمستخدمين المسجلين، و`GET /info` للمعلومات العامة.
- المتحكم: `server/src/controllers/chatbotController.js` — يستقبل الرسائل، يكتشف اللغة، يستدعي `chatbotService` ويسجل المحادثات إذا كان المستخدم موثقًا.
- الخدمة: `server/src/services/chatbotService.js` — منسق البحث في قاعدة المعرفة (RAG) والتوليد عبر AI، يدير حالات العودة إلى Hugging Face أو Google.
- خدمات الذكاء/التضمين: `server/src/services/ai/EmbeddingService.js`, `GoogleAIService.js` و`sync-embeddings.js` لملء التضمينات.
- مخزن المعرفة المتجهية: `server/src/infra/drizzle/repositories/ChatbotVKnowledgeRepository.js` مع جدول `chatbot_v_knowledge` (content, metadata, embedding).
- مخزن المعرفة التقليدية: `server/src/infra/drizzle/repositories/ChatbotKnowledgeRepository.js` مع جدول `chatbot_knowledge` (question/answer/keywords).
- سجلات المحادثات: `server/src/infra/drizzle/repositories/ChatbotConversationsRepository.js` و`chatbot_conversations` في قاعدة البيانات.
- تحكم إداري: `server/src/controllers/admin/chatbotKnowledgeController.js` لإضافة/حذف/قوائم المعرفة وتشغيل مهام إنشاء التضمينات.

### 3. تدفق البيانات (مبسط)

1. المستخدم يرسل رسالة من الواجهة -> `POST /chat` -> `chatbotController.handleMessage`.
2. المتحكم يكشف اللغة ويرسل الرسالة إلى `chatbotService.processMessage`.
3. داخل `chatbotService`:
   - تنفيذ `searchKnowledgeBase(query)`:
     - محاولة توليد تضمين عبر `EmbeddingService`.
     - إذا وُجد تضمين، استدعاء RPC في Postgres `match_knowledge` عبر `ChatbotVKnowledgeRepository.matchKnowledge` للبحث المتجه.
     - إن وُجدت مطابقة متجهية تُرجع أفضل نتيجة.
     - إن لم توجد، الرجوع للبحث بالكلمات المفتاحية ثم البحث النصي الكامل في `chatbot_knowledge`، مع خطوات تطبيع اللغة العربية.
   - إن وُجدت إجابة من القاعدة تُستخدم وتُسجّل (إن كان المستخدم مسجلاً).
   - إن لم توجد إجابة تُستعمل `generateAIResponse` التي تعتمد على `GoogleAIService` أو HF كبديل أو ردود افتراضية.
4. لإضافة معرفات متجهية جديدة بدون تضمين، يُشغّل `sync-embeddings.js` أو وظيفة إدارية لتوليد التضمينات وتخزينها.

### 4. جداول قاعدة البيانات (ذات صلة)

- chatbot_v_knowledge: id, content, metadata (jsonb), embedding (text JSON)
- chatbot_knowledge: id, category, question, answer, language, keywords[], is_active, timestamps
- chatbot_conversations: user_id, user_message, bot_response, source, topic, created_at/updated_at

### 5. موفّرو الذكاء والمتغيرات البيئية المهمة

(لا ندرج قيمًا سرية هنا، فقط أسماء المتغيرات.)

- GOOGLE_AI_API_KEY, GOOGLE_APPLICATION_CREDENTIALS — لخدمات Google (توليد النص والتضمينات).
- HUGGING_FACE_API_KEY — اختيارية، لواجهة Hugging Face كبديل.
- CHATBOT_MODEL, CHATBOT_MAX_TOKENS, CHATBOT_TEMPERATURE — إعدادات تشغيلية.
- FORCE_GOOGLE_AI, ALLOW_HF_FALLBACK — تشغيل/تعطيل خيارات fallback.

### 6. كيفيّة إضافة/تحديث المعرفة

- إدخالات الـ FAQ التقليدية: جدول `chatbot_knowledge` عبر واجهات الإدارة (`admin/chatbotKnowledgeController.js`).
- المعرفة المتجهية: أضف صفًا في `chatbot_v_knowledge` مع `content` و`metadata` ثم شغّل مهمة إنشاء التضمينات (`sync-embeddings.js` أو admin job).

### 7. أمن وخصوصية

- لا تحتوي هذه الوثيقة على مفاتيح أو بيانات مستخدمين.
- يتم تخزين سجلات المحادثات للمستخدمين المسجّلين في `chatbot_conversations`. تابع سياسات الاحتفاظ والخصوصية قبل تشغيل بيئات إنتاجية.
- لا ترفع ملفات `.env` إلى المصدَر. استخدم `server/.env.example` كمرجع.

### 8. مواقع الملفات الأساسية

- واجهة المستخدم: `client/views/partials/user-dashboard/floating-chat.ejs`
- نقطة البداية: `server/server.js`
- المنسق الرئيسي: `server/src/services/chatbotService.js`
- توليد التضمينات: `sync-embeddings.js`, `server/src/services/ai/GoogleAIService.js`, `server/src/services/ai/EmbeddingService.js`
- قواعد البيانات والـ Repositories: `server/src/infra/drizzle/*`
- واجهات الإدارة: `server/src/controllers/admin/chatbotKnowledgeController.js`

---

If you want, I can:

- Expand sections with sequence diagrams or mermaid diagrams.
- Produce a short README for maintainers explaining how to run `sync-embeddings.js` and admin embedding job.
- Add inline links to the repository files (relative paths).

(End of knowledge base summary.)
