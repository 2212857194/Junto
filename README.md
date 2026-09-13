# Junto — Real-Time Smart Virtual Collaboration

> **A Website for a Smart Virtual Collaboration Platform**
> Bachelor's Graduation Project — Software Engineering Department, Faculty of Information Technology, **University of Tripoli** (Fall 2025)

![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=node.js&logoColor=white)
![Express.js](https://img.shields.io/badge/Express.js-000000?style=for-the-badge&logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![Socket.io](https://img.shields.io/badge/Socket.io-010101?style=for-the-badge&logo=socket.io&logoColor=white)
![WebRTC](https://img.shields.io/badge/WebRTC-333333?style=for-the-badge&logo=webrtc&logoColor=white)
![JavaScript](https://img.shields.io/badge/Vanilla_JS-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![EJS](https://img.shields.io/badge/EJS-B4CA65?style=for-the-badge&logo=javascript&logoColor=black)

---

## Table of Contents

1. [About Junto](#-about-junto)
2. [Why Junto Was Built](#-why-junto-was-built)
3. [Key Features](#-key-features)
4. [AI & Real-Time Intelligence](#-ai--real-time-intelligence)
5. [System Architecture](#️-system-architecture)
6. [Tech Stack](#-tech-stack)
7. [Repository Structure](#-repository-structure)
8. [Diagrams & Design Assets](#️-diagrams--design-assets)
9. [Feature Walkthrough Videos](#-feature-walkthrough-videos)
10. [Development Methodology](#-development-methodology)
11. [Testing Strategy](#-testing-strategy)
12. [Getting Started](#-getting-started)
13. [Localization (i18n)](#-localization-i18n)
14. [Naming Rationale](#-naming-rationale)
15. [Author & Supervision](#-author--supervision)
16. [License](#-license)

---

## About Junto

**Junto – Real-Time Smart Virtual Collaboration** is a full-stack, web-based virtual collaboration platform designed to support real-time meetings, lectures, and professional/educational interaction. It goes beyond a simple video-conferencing page: Junto is a complete platform that lets users create **workspaces**, manage **instant or persistent meeting rooms**, communicate through **audio, video, and text chat**, share files, manage a shared **calendar**, and run **intelligent, AI-assisted search** — all inside one unified system, in both **Arabic (RTL)** and **English (LTR)**.

The platform was built as a Bachelor of Information Technology graduation research project at the **University of Tripoli**, authored by **Danya Mahmoud Saleh Musbah**, supervised by **Dr. Mohamed E. Gumah Abdulrahman** (Fall 2025).

## Why Junto Was Built

Junto was born out of a real, recurring problem rather than a hypothetical one. In Libya, internet connectivity is often unstable — network drops are frequent, and reconnecting can take time. Losing connection mid-lecture commonly means losing the lecture's content entirely, since there is usually no recording, transcript, or auto-generated summary to fall back on. This is made worse by limited access to schools, universities, and workplaces in many areas, combined with poor transportation infrastructure (traffic congestion is heavy even for those with a car, and non-existent public alternatives for those without) — which is precisely why universities, schools, and companies in Libya rely so heavily on online platforms in the first place.

Junto was designed from the ground up to address this gap: a collaboration platform whose **entire technical architecture** — not just a single feature — is built to stay usable and resilient under weak, low-bandwidth network conditions. That design goal shaped almost every technology decision described in this document:

- A **deliberately lightweight frontend**: Vanilla HTML5/CSS3/ES6 JavaScript modules instead of a heavy SPA framework, to minimize load time and resource consumption.
- A **unified JavaScript stack** (Node.js + Express.js on the server) instead of splitting frontend/backend across different ecosystems (e.g., Django), to simplify maintenance and reduce architectural overhead.
- A **layered, modular backend**, where each concern (auth, meetings, workspaces, AI, etc.) is isolated into its own layer/service so the system degrades gracefully and remains maintainable.
- **AI-powered meeting summarization and live transcription**, so that even if a connection drops or a student misses a live session, the content of the meeting isn't lost.

## Key Features

Junto's functionality was formally derived from a full requirements-engineering pass (102 functional requirements, structured per **IEEE Std 830-1998** for Software Requirements Specifications). The major functional areas are summarized below.

### Authentication & Account Management

- Registration with full name, email, and password, with real-time validation (disposable-email detection, password strength, duplicate-email checks).
- Mandatory acceptance of Terms of Use and Privacy Policy before account creation.
- Email verification via a confirmation link.
- Login via email/password **or** social providers (**Google, GitHub, Discord**).
- Secure, **JWT**-based session management.
- Password recovery and reset via secure, time-limited tokens.
- Logout from the current device or from all active sessions/devices.

### Profile & Settings

- Auto-generated profile on registration; view/update personal information.
- Interface language toggle (Arabic / English) and theme toggle (light / dark).
- Default audio/video device preferences.
- Management of active linked devices.
- Permanent account deletion with confirmation.

### Workspaces

- Create workspaces with configurable settings; join existing workspaces via a join code.
- Workspaces categorized as "owned" vs. "joined."
- Member management, member listing, and usage analytics/statistics.
- Activity report export in **PDF** and **CSV**.
- Workspace metadata (name, description, type) view/update, with a customizable accent color and the ability to regenerate the join code.
- File upload, listing, opening, downloading, replacing, and permission-based deletion within a workspace.
- Workspace deletion protected by a double-confirmation mechanism.

### Calendar

- Create, edit, and delete events, including recurring events.
- Link events directly to meeting/lecture rooms.
- **Google Calendar** synchronization.
- Day / week / month views, with reminders/notifications for upcoming events.
- Dedicated workspace calendars synchronized across members.

### Chat

- Direct (1:1) messaging and workspace-level group chat.
- Real-time delivery via Socket.io, with message replies, edits, deletion, and pinning.
- Emoji reactions and `@mentions`.
- Typing indicators and read receipts.
- In-chat file sharing.

### Meeting / Lecture Rooms

- Instant or scheduled rooms, with a **pre-join device-check screen** (camera/mic test) before entry.
- Unique room links/IDs for controlled, private access.
- Configurable automatic room cleanup after a defined period of inactivity.
- Manual participant invites via email/search, or **bulk CSV import** of participant lists.
- Dynamic video grid that adapts automatically to participant count, with layout controls.
- Real-time mute/camera/screen-share controls and a live sidebar showing participant connection/media status.
- Collaborative multi-user **whiteboard**.
- **Live speech-to-text transcription** (Arabic by default).
- **Real-time multilingual translation** of transcribed speech.
- **In-room text-to-speech (TTS)**.
- **Automatic AI-generated meeting/lecture summary**, emailed to participants after the session ends.
- In-room screen sharing, text chat, and collaborative note-taking with real-time sync and persistence.
- Whiteboard content persistence, hand-raise, and emoji reactions.

### Search & AI Chatbot

- Platform-wide search across all system resources.
- Fuzzy/"smart" search with typo tolerance.
- Persistent, manageable search history (delete one entry or clear all).
- Bilingual (Arabic/English) **AI chatbot** with conversation history for answering user questions.

### Personal Room

- A private, always-available personal meeting room accessible after authentication, with account-linked content management.

### Admin Dashboard

- User management and role editing.
- Live monitoring of active rooms, with the ability to force-end a room.
- Workspace and workspace-member management.
- System-wide usage statistics and report export.
- Full activity/audit log.
- System settings and role/permission management.

## AI & Real-Time Intelligence

Junto integrates a hybrid stack of cloud and local AI/NLP services, chosen specifically to balance capability, cost, latency, and Libya's bandwidth constraints:

| Capability                                     | Technology                                                                                                                                                 | Purpose                                                                                                                       |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Meeting summarization & action-item extraction | **Google Generative AI** (`gemini-1.5-flash`, `gemini-3-flash-preview`)                                                                                    | Long-context, low-cost summarization and complex query handling                                                               |
| AI chatbot / semantic search (RAG)             | **Hugging Face API** + `sentence-transformers/all-MiniLM-L6-v2` embeddings, via a custom `EmbeddingService` and Drizzle ORM-managed vector storage         | Meaning-based (not just keyword) search over the system's knowledge base before falling back to a general AI-generated answer |
| Real-time translation                          | **Hybrid translation system**: local **LibreTranslate** (via a Python CLI bridge) as the primary engine, with **Google Translate API** as a cloud fallback | Privacy and zero marginal cost by default, with guaranteed continuity if the local engine fails                               |
| Text-to-speech                                 | **Google Cloud Text-to-Speech REST API** (e.g., `ar-XA-Standard-A` voice), with audio cached in **Tebi Storage**                                           | Natural-sounding speech output while avoiding repeated processing of identical text                                           |
| Local NLP / tokenization                       | **`natural`** (Node.js NLP library), used inside `TranscriptionService.js`                                                                                 | Instant keyword/tokenization without round-tripping every word to the cloud, preserving real-time performance                 |

## System Architecture

Junto follows a **Client–Server architecture** with a clear separation between the user-facing interface and the backend, and an **advanced layered architecture** on the server side to separate concerns, reduce coupling, and support long-term maintainability and scalability.

**Architectural layers:**

1. **Presentation Layer** — Server-rendered **EJS** templates + independent, on-demand-loaded **vanilla JavaScript (ES6) modules** on the client, built under a "Performance-First" philosophy and an "Interaction Islands" pattern. Deliberately avoids heavy frontend frameworks/bundlers to minimize Time-to-Interactive and resource usage — critical for low-bandwidth environments. Includes an adaptive CSS engine (CSS variables), full responsive design, and native bi-directional (RTL/LTR) text support.
2. **Application Layer** — Core business logic: controllers, services, and routes (auth, workspaces, meetings, calendar, chat, search, admin, etc.), built on **Node.js + Express.js**.
3. **Real-Time Communication Layer** — **Socket.io** (chat, live notifications, presence, collaborative features) and **WebRTC + PeerJS** (peer-to-peer audio/video calls, reducing server load and latency).
4. **AI Services Layer** — The hybrid AI/NLP stack described above (summarization, translation, TTS, transcription, semantic search/RAG, chatbot).
5. **Data Management Layer** — **PostgreSQL** with **Drizzle ORM** (TypeScript-based, type-safe query building).
6. **Storage & File Management Layer** — **Tebi Storage** (S3-compatible object storage) via `@aws-sdk/client-s3`, used for shared files and cached AI-generated audio.

This layered separation means each layer — presentation, application logic, real-time transport, AI services, data, and storage — can be modified, scaled, or replaced with minimal impact on the others.

## Tech Stack

| Category                    | Technologies                                                                                                                                                                  |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Frontend**                | HTML5, CSS3, Vanilla JavaScript (ES6 Modules), EJS (server-side templating)                                                                                                   |
| **Backend**                 | Node.js, Express.js                                                                                                                                                           |
| **Database & ORM**          | PostgreSQL, Drizzle ORM (TypeScript)                                                                                                                                          |
| **Real-Time Communication** | Socket.io, Socket.io-client, WebRTC, PeerJS                                                                                                                                   |
| **AI / NLP**                | Google Generative AI (Gemini), Hugging Face API, `sentence-transformers/all-MiniLM-L6-v2`, LibreTranslate, Google Translate API, Google Cloud Text-to-Speech, `natural` (NLP) |
| **Object Storage**          | Tebi Storage (S3-compatible), `@aws-sdk/client-s3`                                                                                                                            |
| **Security & Middleware**   | Helmet.js, `express-rate-limit`, `express-session`, `connect-flash`, `cookie-parser`, `cors`, `multer`, JWT                                                                   |
| **Search Utilities**        | `fuse.js`, `lunr`, `cheerio`, `axios`, `node-fetch`                                                                                                                           |
| **Scheduling & Email**      | `node-cron`, `nodemailer`                                                                                                                                                     |
| **Logging**                 | Winston + Daily Rotate File                                                                                                                                                   |
| **Dev Tooling**             | Visual Studio Code, Git & GitHub, Nodemon                                                                                                                                     |
| **Methodology**             | Modified Waterfall (with selective Agile practices)                                                                                                                           |

## Repository Structure

```
Junto/
├── client/
│   ├── public/
│   │   ├── css/
│   │   │   ├── style.css
│   │   │   └── components/          # workspace, admin, meeting, shared, ai,
│   │   │                             # user-dashboard, auth, home, errors,
│   │   │                             # floating-chat, notifications styles
│   │   ├── js/
│   │   │   ├── main.js
│   │   │   ├── lib/                 # lucide, peerjs, socket.io client bundles
│   │   │   ├── components/ui/       # custom-alert, toast-notification
│   │   │   ├── modules/
│   │   │   │   ├── workspace/       # workspace dashboard, chat, files, members, reports...
│   │   │   │   ├── meeting/         # WebRTC, whiteboard, recording, notes, chat, layout...
│   │   │   │   ├── socket/          # socket-manager.js
│   │   │   │   ├── chat/            # chat-manager, direct-chat
│   │   │   │   ├── calendar/        # calendar-core.js
│   │   │   │   ├── user-dashboard/  # personal-room, user-dashboard
│   │   │   │   ├── ai/              # orchestrator, worker, transcription, translation...
│   │   │   │   └── features/        # file-sharing, notifications, lms-integration
│   │   │   └── i18n/                # i18n.js, ar.json, en.json
│   │   └── assets/                  # images, icons, avatars, uploads
│   ├── views/
│   │   ├── partials/                # header, footer, sidebar, floating-chat
│   │   └── pages/                   # home, auth, meeting, user-dashboard, admin, errors
│   └── routes/frontend-routes.js
│
├── server/
│   ├── src/
│   │   ├── app.js
│   │   ├── models/
│   │   ├── controllers/             # workspace, ai, meeting, auth, user, calendar,
│   │   │                             # chatbot, directChat, search, admin
│   │   ├── routes/                  # workspace, meeting, api, ai, users, calendar,
│   │   │                             # chat, chatbot, personal-room, search, files, admin
│   │   ├── middleware/              # auth, validation, upload, rateLimit, language, role...
│   │   ├── services/                # ai, workspace, calendar, meeting, auth, storage,
│   │   │                             # email, notification, lmsIntegration...
│   │   ├── utils/                   # helpers, encryption, fuzzySearch, logger, validators...
│   │   ├── config/                  # database, storage, i18n, google-calendar
│   │   └── sockets/                 # ai, workspace, meeting, chat, room, whiteboard, admin handlers
│   ├── tests/                       # unit, integration, performance
│   ├── locales/                     # ar.json, en.json
│   ├── .env / .env.example
│   ├── package.json
│   └── server.js
│
├── docs/                            # api docs, setup.md, deployment.md, architecture.md
├── scripts/                         # deploy, backup, migration, monitoring
├── config/                          # default/development/production/test JSON configs
├── media/                           # documentation, presentation, poster, diagrams, UI, videos
└── README.md
```

## Diagrams & Design Assets

Supporting design and analysis artifacts are included under `media/`:

- **`media/Documentation.pdf`** — the full graduation research documentation (analysis, design, implementation, and testing chapters).
- **`media/Junto – Real-Time Smart Virtual presentation.pdf`** — project presentation deck.
- **`media/poster.pdf`** — project poster.
- **`media/images/Diagrams/`**
  - `use cases/` — UML Use Case diagrams (system actors and their permitted interactions).
  - `erd/` — Entity–Relationship Diagram (database schema and table relationships).
  - `activity diagram/` — UML Activity diagrams for core workflows.
  - `sequence diagram/` — UML Sequence diagrams for key interaction flows.
- **`media/images/UI/`**
  - `Lofi wireframes/` — early low-fidelity wireframes.
  - `Final UI/` — final desktop, tablet, and mobile interface screenshots.
- **`media/images/favicon_io/`** — favicon assets.

## Feature Walkthrough Videos

Recorded demo videos are organized under `media/videos/`, one per major subsystem:

- Admin Dashboard
- Authentication System
- Calendar System
- Chatbot
- Chat System
- File Management System
- Junto — All Features (full walkthrough)
- Junto — Short (highlight reel)
- Language & Theme System
- Profile Management System
- Rooms System & AI Real-Time Features
- Search System
- Workspace System

## Development Methodology

Junto was developed using a **Modified Waterfall model**, selectively combined with Agile principles — a hybrid approach chosen to balance strict phase-based organization with the flexibility needed for a resource-constrained, individually developed project. Development proceeded through clearly defined phases: requirements analysis → system design → implementation → testing → refinement, with the ability to revisit earlier phases as needed, and iterative, modular development of critical components.

**Project timeline (Fall 2025 – Winter 2026):**

| Phase                                                            | Duration | Start        | End          |
| ---------------------------------------------------------------- | -------- | ------------ | ------------ |
| Planning                                                         | 1 week   | Oct 1, 2025  | Oct 7, 2025  |
| Requirements Analysis                                            | 1 week   | Oct 8, 2025  | Oct 14, 2025 |
| Design (UI + Database Schema)                                    | 2 weeks  | Oct 15, 2025 | Oct 28, 2025 |
| Implementation — Core Structure & Auth                           | 1 week   | Oct 29, 2025 | Nov 4, 2025  |
| Implementation — Personal Room                                   | 1 week   | Nov 5, 2025  | Nov 11, 2025 |
| Implementation — Quick Rooms                                     | 1 week   | Nov 12, 2025 | Nov 18, 2025 |
| Implementation — Profile, Settings & Security                    | 1 week   | Nov 19, 2025 | Nov 25, 2025 |
| Implementation — Calendar & Google Calendar Integration          | 1 week   | Nov 26, 2025 | Dec 2, 2025  |
| Implementation — Workspaces                                      | 1 week   | Dec 3, 2025  | Dec 9, 2025  |
| Implementation — Admin Dashboard                                 | 2 weeks  | Dec 10, 2025 | Dec 23, 2025 |
| Implementation — AI (Summarization, Translation, STT, Assistant) | 1 week   | Dec 24, 2025 | Dec 30, 2025 |
| Implementation — Global Search                                   | 1 week   | Dec 31, 2025 | Jan 6, 2026  |
| Comprehensive Testing (Integration & Performance)                | 1 week   | Jan 7, 2026  | Jan 13, 2026 |
| Final Release & Documentation                                    | 1 week   | Jan 14, 2026 | Jan 20, 2026 |

## Testing Strategy

Quality was verified using a multi-level testing strategy, as documented in the project's Testing and Results chapter:

- **Unit Testing** — individual functions/services validated in isolation.
- **Black-Box Testing** — functional behavior validated against requirements without inspecting internal implementation.
- **Integration Testing** — verifying correct interaction between system components/services (backend services, repositories, and cross-module communication).

## Getting Started

> ⚠️ **Note on accuracy:** The exact environment variable names, npm scripts, and database migration commands are defined in `server/.env.example` and `server/package.json`, which were not included in the source documentation used to write this README. The steps below describe the general setup flow — please verify exact commands/variable names against those files before running the project.

## Localization (i18n)

Junto was designed with full bilingual support from the ground up, not as an afterthought:

- **Arabic (RTL)** and **English (LTR)**, with automatic page-direction switching based on the selected language.
- Client-side i18n via `client/public/js/i18n/` (`i18n.js`, `ar.json`, `en.json`) and server-side localization via `server/locales/` (`ar.json`, `en.json`).
- Native RTL support in the presentation layer (no external RTL polyfills required).

## Naming Rationale

- **"Junto"** is a Spanish word meaning _"together"_ / _"as one"_, reflecting the platform's core theme of collaboration and collective interaction.
- The name is short (5 letters) and easy to pronounce in both Arabic and English.
- It is also used as a backronym: **J**oin **U**s **N**ow, **T**alk **O**nline.

## Author & Supervision

- **Author:** Danya Mahmoud Saleh Musbah — Bachelor of Information Technology, University of Tripoli
- **Supervisor:** Dr. Mohamed E. Gumah Abdulrahman
- **Department:** Software Engineering Department, Faculty of Information Technology
- **Term:** Fall 2025

## License

> ⚠️ No license file or license section was found in the provided project documentation. Add a `LICENSE` file to the repository to clearly define usage/distribution terms before publishing this project publicly.

---

<p align="center">Built to keep learning and collaboration online — even when the connection isn't.</p>
