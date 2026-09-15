<p align="center">
  <img src="Junto/client/public/assets/images/logo.v.png" alt="Junto Favicon" width="100" height="100" />
</p>

<h1 align="center">Junto — Real-Time Smart Virtual Collaboration</h1>

<p align="center">
  <b>A Website for a Smart Virtual Collaboration Platform</b><br/>
  Bachelor's Graduation Project — Software Engineering Department, Faculty of Information Technology, <b>University of Tripoli</b> (Fall 2025)
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=node.js&logoColor=white" />
  <img src="https://img.shields.io/badge/Express.js-000000?style=for-the-badge&logo=express&logoColor=white" />
  <img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" />
  <img src="https://img.shields.io/badge/Socket.io-010101?style=for-the-badge&logo=socket.io&logoColor=white" />
  <img src="https://img.shields.io/badge/WebRTC-333333?style=for-the-badge&logo=webrtc&logoColor=white" />
  <img src="https://img.shields.io/badge/Vanilla_JS-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black" />
  <img src="https://img.shields.io/badge/EJS-B4CA65?style=for-the-badge&logo=javascript&logoColor=black" />
</p>

---

## Table of Contents

1. [About Junto](#-about-junto)
2. [Why Junto Was Built](#-why-junto-was-built)
3. [Screenshots (Final UI)](#-screenshots-final-ui)
4. [Key Features](#-key-features)
5. [AI & Real-Time Intelligence](#-ai--real-time-intelligence)
6. [System Architecture](#️-system-architecture)
7. [Tech Stack](#-tech-stack)
8. [Repository Structure](#-repository-structure)
9. [Design & Analysis Diagrams](#️-design--analysis-diagrams)
   - [Lo-Fi Wireframes](#lo-fi-wireframes)
   - [Database Design (ERD)](#database-design-erd)
   - [Use Case Diagram](#use-case-diagram)
   - [Activity Diagrams](#activity-diagrams)
   - [Sequence Diagrams](#sequence-diagrams)
10. [Feature Walkthrough Videos](#-feature-walkthrough-videos)
11. [Development Methodology](#-development-methodology)
12. [Testing Strategy](#-testing-strategy)
13. [Getting Started](#-getting-started)
14. [Localization (i18n)](#-localization-i18n)
15. [Naming Rationale](#️-naming-rationale)
16. [Author & Supervision](#-author--supervision)
17. [License](#-license)

---

## About Junto

**Junto – Real-Time Smart Virtual Collaboration** is a full-stack, web-based virtual collaboration platform designed to support real-time meetings, lectures, and professional/educational interaction. It goes beyond a simple video-conferencing page: Junto is a complete platform that lets users create **workspaces**, manage **instant or persistent meeting rooms**, communicate through **audio, video, and text chat**, share files, manage a shared **calendar**, and run **intelligent, AI-assisted search** — all inside one unified system, in both **Arabic (RTL)** and **English (LTR)**.

The platform was built as a Bachelor of Information Technology graduation research project at the **University of Tripoli**, authored by **Danya Mahmoud Saleh Musbah**, supervised by **Dr. Mohamed E. Gumah Abdulrahman** (Fall 2025).

**Full feature walkthrough:** [`media/videos/Junto-All-Features.mp4`](media/videos/Junto-All-Features.mp4)

## Why Junto Was Built

Junto was born out of a real, recurring problem rather than a hypothetical one. In Libya, internet connectivity is often unstable — network drops are frequent, and reconnecting can take time. Losing connection mid-lecture commonly means losing the lecture's content entirely, since there is usually no recording, transcript, or auto-generated summary to fall back on. This is made worse by limited access to schools, universities, and workplaces in many areas, combined with poor transportation infrastructure (traffic congestion is heavy even for those with a car, and non-existent public alternatives for those without) — which is precisely why universities, schools, and companies in Libya rely so heavily on online platforms in the first place.

Junto was designed from the ground up to address this gap: a collaboration platform whose **entire technical architecture** — not just a single feature — is built to stay usable and resilient under weak, low-bandwidth network conditions. That design goal shaped almost every technology decision described in this document:

- A **deliberately lightweight frontend**: Vanilla HTML5/CSS3/ES6 JavaScript modules instead of a heavy SPA framework, to minimize load time and resource consumption.
- A **unified JavaScript stack** (Node.js + Express.js on the server) instead of splitting frontend/backend across different ecosystems (e.g., Django), to simplify maintenance and reduce architectural overhead.
- A **layered, modular backend**, where each concern (auth, meetings, workspaces, AI, etc.) is isolated into its own layer/service so the system degrades gracefully and remains maintainable.
- **AI-powered meeting summarization and live transcription**, so that even if a connection drops or a student misses a live session, the content of the meeting isn't lost.

## Screenshots (Final UI)

> Final, high-fidelity interface screenshots (desktop, tablet, and mobile) are stored in `media/images/UI/Final UI/`. Referenced below by their existing file names — add them to the same relative path in your repository for them to render.

<p align="center">
  <img src="media/images/post 2 , without backgorund.png" alt="Junto — Desktop, Tablet & Mobile Poster" width="80%" />
</p>

<p align="center">
  <img src="media/images/UI/Final UI/Mobile.png" alt="Junto — Mobile UI" width="32%" />
  <img src="media/images/UI/Final UI/Tablet.png" alt="Junto — Tablet UI" width="32%" />
  <img src="media/images/UI/Final UI/Desktop.png" alt="Junto — Desktop UI" width="32%" />
</p>

<details>
<summary><b>More screens</b> (additional desktop views)</summary>

<p align="center">
  <img src="media/images/UI/Final UI/Desktop 2.png" width="32%" />
  <img src="media/images/UI/Final UI/Desktop 3.png" width="32%" />
  <img src="media/images/UI/Final UI/Desktop 4.png" width="32%" />
  <img src="media/images/UI/Final UI/Desktop 5.png" width="32%" />
  <img src="media/images/UI/Final UI/Desktop 6.png" width="32%" />
  <img src="media/images/UI/Final UI/Desktop 7.png" width="32%" />
  <img src="media/images/UI/Final UI/Desktop 8.png" width="32%" />
  <img src="media/images/UI/Final UI/Desktop 9.png" width="32%" />
  <img src="media/images/UI/Final UI/Desktop 10.png" width="32%" />
  <img src="media/images/UI/Final UI/Desktop 11.png" width="32%" />
</p>

</details>

The full set of final interface screens (home, dashboard, authentication, meeting rooms, workspaces, admin panel, error pages, and more) is available as a gallery under `media/images/UI/Final UI/`.

## Key Features

Junto's functionality was formally derived from a full requirements-engineering pass (102 functional requirements, structured per **IEEE Std 830-1998** for Software Requirements Specifications). The major functional areas are summarized below, each with a link to its recorded feature walkthrough.

### Authentication & Account Management

- Registration with full name, email, and password, with real-time validation (disposable-email detection, password strength, duplicate-email checks).
- Mandatory acceptance of Terms of Use and Privacy Policy before account creation.
- Email verification via a confirmation link.
- Login via email/password **or** social providers (**Google, GitHub, Discord**).
- Secure, **JWT**-based session management.
- Password recovery and reset via secure, time-limited tokens.
- Logout from the current device or from all active sessions/devices.

[`media/videos/Authentication-System.mp4`](media/videos/Authentication-System.mp4)

### Profile & Settings

- Auto-generated profile on registration; view/update personal information.
- Interface language toggle (Arabic / English) and theme toggle (light / dark).
- Default audio/video device preferences.
- Management of active linked devices.
- Permanent account deletion with confirmation.

[`media/videos/Profile-Management-System.mp4`](media/videos/Profile-Management-System.mp4) · [`media/videos/Language-and-Theme-System.mp4`](media/videos/Language-and-Theme-System.mp4)

### Workspaces

- Create workspaces with configurable settings; join existing workspaces via a join code.
- Workspaces categorized as "owned" vs. "joined."
- Member management, member listing, and usage analytics/statistics.
- Activity report export in **PDF** and **CSV**.
- Workspace metadata (name, description, type) view/update, with a customizable accent color and the ability to regenerate the join code.
- File upload, listing, opening, downloading, replacing, and permission-based deletion within a workspace.
- Workspace deletion protected by a double-confirmation mechanism.

[`media/videos/Workspace-System.mp4`](media/videos/Workspace-System.mp4) · [`media/videos/File-Management-System.mp4`](media/videos/File-Management-System.mp4)

### Calendar

- Create, edit, and delete events, including recurring events.
- Link events directly to meeting/lecture rooms.
- **Google Calendar** synchronization.
- Day / week / month views, with reminders/notifications for upcoming events.
- Dedicated workspace calendars synchronized across members.

[`media/videos/calendar system.mp4`](media/videos/calendar%20system.mp4)

### Chat

- Direct (1:1) messaging and workspace-level group chat.
- Real-time delivery via Socket.io, with message replies, edits, deletion, and pinning.
- Emoji reactions and `@mentions`.
- Typing indicators and read receipts.
- In-chat file sharing.

[`media/videos/Chat-System.mp4`](media/videos/Chat-System.mp4)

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

[`media/videos/Rooms-System-and-AI-Real-Time-Features.mp4`](media/videos/Rooms-System-and-AI-Real-Time-Features.mp4)

### Search & AI Chatbot

- Platform-wide search across all system resources.
- Fuzzy/"smart" search with typo tolerance.
- Persistent, manageable search history (delete one entry or clear all).
- Bilingual (Arabic/English) **AI chatbot** with conversation history for answering user questions.

[`media/videos/Search-System.mp4`](media/videos/Search-System.mp4) · [`media/videos/chatbot.mp4`](media/videos/chatbot.mp4)

### Personal Room

- A private, always-available personal meeting room accessible after authentication, with account-linked content management.

### Admin Dashboard

- User management and role editing.
- Live monitoring of active rooms, with the ability to force-end a room.
- Workspace and workspace-member management.
- System-wide usage statistics and report export.
- Full activity/audit log.
- System settings and role/permission management.

[`media/videos/Admin Dashboard.mp4`](media/videos/Admin%20Dashboard.mp4)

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

**All layers together:**

<p align="center">
  <img src="media/images/Diagrams/architecture/architecture-all-layers.png" alt="Junto — All architecture layers together" width="80%" />
</p>

Below is each layer on its own, as documented in the system design chapter:

**1. Presentation Layer** — Server-rendered **EJS** templates + independent, on-demand-loaded **vanilla JavaScript (ES6) modules** on the client, built under a "Performance-First" philosophy and an "Interaction Islands" pattern. Deliberately avoids heavy frontend frameworks/bundlers to minimize Time-to-Interactive and resource usage — critical for low-bandwidth environments. Includes an adaptive CSS engine (CSS variables), full responsive design, and native bi-directional (RTL/LTR) text support.

<p align="center"><img src="media/images/Diagrams/architecture/architecture-presentation-layer.png" alt="Presentation layer components" width="70%" /></p>

**2. Application Layer** — Core business logic: controllers, services, and routes (auth, workspaces, meetings, calendar, chat, search, admin, etc.), built on **Node.js + Express.js**.

<p align="center"><img src="media/images/Diagrams/architecture/architecture-application-layer.png" alt="Application layer components" width="70%" /></p>

**3. AI Services Layer** — The hybrid AI/NLP stack described above (summarization, translation, TTS, transcription, semantic search/RAG, chatbot).

<p align="center"><img src="media/images/Diagrams/architecture/architecture-ai-services-layer.png" alt="AI services layer components" width="70%" /></p>

**4. Storage & File Management Layer** — **Tebi Storage** (S3-compatible object storage) via `@aws-sdk/client-s3`, used for shared files and cached AI-generated audio.

<p align="center"><img src="media/images/Diagrams/architecture/architecture-storage-layer.png" alt="Storage & file management layer components" width="70%" /></p>

**5. Data Management Layer** — **PostgreSQL** with **Drizzle ORM** (TypeScript-based, type-safe query building).

<p align="center"><img src="media/images/Diagrams/architecture/architecture-data-layer.png" alt="Data management layer components" width="70%" /></p>

**6. Real-Time Communication Layer** — **Socket.io** (chat, live notifications, presence, collaborative features) and **WebRTC + PeerJS** (peer-to-peer audio/video calls, reducing server load and latency).

<p align="center"><img src="media/images/Diagrams/architecture/architecture-realtime-layer.png" alt="Real-time communication layer components" width="70%" /></p>

This layered separation means each layer — presentation, application logic, real-time transport, AI services, data, and storage — can be modified, scaled, or replaced with minimal impact on the others.

## Tech Stack

Logos are shown where a standard icon exists; smaller utility libraries are listed as plain text.

| Category                    | Technologies                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Frontend**                | ![HTML5](https://img.shields.io/badge/-HTML5-E34F26?logo=html5&logoColor=white) ![CSS3](https://img.shields.io/badge/-CSS3-1572B6?logo=css3&logoColor=white) ![JavaScript](https://img.shields.io/badge/-JavaScript-F7DF1E?logo=javascript&logoColor=black) EJS (server-side templating)                                                                                                                                            |
| **Backend**                 | ![Node.js](https://img.shields.io/badge/-Node.js-339933?logo=node.js&logoColor=white) ![Express.js](https://img.shields.io/badge/-Express.js-000000?logo=express&logoColor=white)                                                                                                                                                                                                                                                   |
| **Database & ORM**          | ![PostgreSQL](https://img.shields.io/badge/-PostgreSQL-4169E1?logo=postgresql&logoColor=white) ![Drizzle](https://img.shields.io/badge/-Drizzle_ORM-C5F74F?logo=drizzle&logoColor=black)                                                                                                                                                                                                                                            |
| **Real-Time Communication** | ![Socket.io](https://img.shields.io/badge/-Socket.io-010101?logo=socket.io&logoColor=white) ![WebRTC](https://img.shields.io/badge/-WebRTC-333333?logo=webrtc&logoColor=white) PeerJS                                                                                                                                                                                                                                               |
| **AI / NLP**                | ![Google Cloud](https://img.shields.io/badge/-Google_Generative_AI-4285F4?logo=googlecloud&logoColor=white) ![Hugging Face](https://img.shields.io/badge/-Hugging_Face-FFD21E?logo=huggingface&logoColor=black) `sentence-transformers/all-MiniLM-L6-v2` LibreTranslate ![Google Translate](https://img.shields.io/badge/-Google_Translate-4285F4?logo=googletranslate&logoColor=white) Google Cloud Text-to-Speech `natural` (NLP) |
| **Object Storage**          | Tebi Storage ![Amazon S3](https://img.shields.io/badge/-aws--sdk/client--s3-569A31?logo=amazons3&logoColor=white)                                                                                                                                                                                                                                                                                                                   |
| **Security & Middleware**   | Helmet.js `express-rate-limit` `express-session` `connect-flash` `cookie-parser` `cors` `multer` ![JWT](https://img.shields.io/badge/-JWT-000000?logo=jsonwebtokens&logoColor=white)                                                                                                                                                                                                                                                |
| **Search Utilities**        | `fuse.js` `lunr` `cheerio` ![Axios](https://img.shields.io/badge/-axios-5A29E4?logo=axios&logoColor=white) `node-fetch`                                                                                                                                                                                                                                                                                                             |
| **Scheduling & Email**      | `node-cron` `nodemailer`                                                                                                                                                                                                                                                                                                                                                                                                            |
| **Logging**                 | Winston + Daily Rotate File                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Dev Tooling**             | ![VS Code](https://img.shields.io/badge/-VS_Code-007ACC?logo=visualstudiocode&logoColor=white) ![Git](https://img.shields.io/badge/-Git-F05032?logo=git&logoColor=white) ![GitHub](https://img.shields.io/badge/-GitHub-181717?logo=github&logoColor=white) ![Nodemon](https://img.shields.io/badge/-Nodemon-76D04B?logo=nodemon&logoColor=white)                                                                                   |
| **Methodology**             | Modified Waterfall (with selective Agile practices) — see [Development Methodology](#-development-methodology)                                                                                                                                                                                                                                                                                                                      |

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
│   │   └── assets/                  # images (incl. logo.png), icons, avatars, uploads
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

## Design & Analysis Diagrams

Supporting design and analysis artifacts are included under `media/`. The wireframes, ERD, use case, and activity diagrams below were produced during the system analysis and design phases documented in `media/Documentation.pdf`.

### Lo-Fi Wireframes

> Early low-fidelity wireframes are stored in `media/images/UI/Lofi wireframes/` (19 screens). Referenced here by relative path — place this README alongside the existing project folders for the gallery to render.

<p align="center">
  <img src="media/images/UI/Lofi wireframes/Screenshot 2026-02-04 152428.png" width="24%" />
  <img src="media/images/UI/Lofi wireframes/Screenshot 2026-02-04 152522.png" width="24%" />
  <img src="media/images/UI/Lofi wireframes/Screenshot 2026-02-04 152608.png" width="24%" />
  <img src="media/images/UI/Lofi wireframes/Screenshot 2026-02-04 152751.png" width="24%" />
</p>

<p align="center">
  <img src="media/images/UI/Lofi wireframes/Screenshot 2026-02-04 152536.png" width="24%" />
  <img src="media/images/UI/Lofi wireframes/Screenshot 2026-02-04 152551.png" width="24%" />
  <img src="media/images/UI/Lofi wireframes/Screenshot 2026-02-04 153030.png" width="24%" />
  <img src="media/images/UI/Lofi wireframes/Screenshot 2026-02-04 153003.png" width="24%" />
</p>

### Database Design (ERD)

The full, system-wide Entity–Relationship Diagram (all entities and relationships in one model, rather than one diagram per module):

<p align="center">
  <img src="media/images/Diagrams/erd/ERD.jpg" alt="Junto — System-wide ERD" width="95%" />
</p>

### Use Case Diagram

The comprehensive use case diagram, covering every actor (Workspace Administrator, Workspace Member, Registered User, Guest User, Meeting Host, Meeting Participant, System Administrator) and their interactions with the system, including external actors (Google Calendar, External Notification Service):

<p align="center">
  <img src="media/images/Diagrams/use cases/use-case-overview.jpg" alt="Junto — Comprehensive Use Case Diagram" width="80%" />
</p>

The overview above groups every use case into packages per functional area. The detailed use case diagram for each individual package:

<details>
<summary><b>Click to expand all 9 per-feature use case diagrams</b></summary>

| Diagram                                                            | Package                 |
| ------------------------------------------------------------------ | ----------------------- |
| ![](media/images/Diagrams/use%20cases/auth-system.jpg)             | Authentication System   |
| ![](media/images/Diagrams/use%20cases/profile.jpg)                 | Profile                 |
| ![](media/images/Diagrams/use%20cases/workspace.jpg)               | Workspace               |
| ![](media/images/Diagrams/use%20cases/workspace-calendar.jpg)      | Workspace Calendar      |
| ![](media/images/Diagrams/use%20cases/personal-calendar.jpg)       | Personal Calendar       |
| ![](media/images/Diagrams/use%20cases/real-time-chat.jpg)          | Real-Time Chat          |
| ![](media/images/Diagrams/use%20cases/rooms.jpg)                   | Meeting / Lecture Rooms |
| ![](media/images/Diagrams/use%20cases/search and chatbot.jpg)      | Search & Chatbot        |
| ![](media/images/Diagrams/use%20cases/admin-system-management.jpg) | Admin System Management |

</details>

### Activity Diagrams

<details>
<summary><b>Click to expand all 20 activity diagrams</b> (registration, authentication, workspaces, calendar, chat, meeting rooms, AI services, search, admin, and more)</summary>

| Diagram                                                                                  | Process                                     |
| ---------------------------------------------------------------------------------------- | ------------------------------------------- |
| ![](media/images/Diagrams/activity%20diagram/activity-01-register-account.png)           | Account Registration                        |
| ![](media/images/Diagrams/activity%20diagram/activity-02-authentication.png)             | Authentication                              |
| ![](media/images/Diagrams/activity%20diagram/activity-03-session-logout.png)             | Active Session Management & Logout          |
| ![](media/images/Diagrams/activity%20diagram/activity-04-profile-account.png)            | Profile & Account Management                |
| ![](media/images/Diagrams/activity%20diagram/activity-05-settings-devices.png)           | System Settings & Active Devices            |
| ![](media/images/Diagrams/activity%20diagram/activity-06-workspace-create-members.png)   | Workspace Creation & Member Management      |
| ![](media/images/Diagrams/activity%20diagram/activity-07-workspace-settings-reports.png) | Workspace Settings & Analytics Reports      |
| ![](media/images/Diagrams/activity%20diagram/activity-08-file-management.png)            | File Management & Data Repository           |
| ![](media/images/Diagrams/activity%20diagram/activity-09-calendar-sync.png)              | Calendar Event Management & Sync            |
| ![](media/images/Diagrams/activity%20diagram/activity-10-messaging.png)                  | Instant Messaging & Message Management      |
| ![](media/images/Diagrams/activity%20diagram/activity-11-live-indicators.png)            | Live Interaction & Presence Indicators      |
| ![](media/images/Diagrams/activity%20diagram/activity-12-room-creation-access.png)       | Meeting Room Creation & Access Verification |
| ![](media/images/Diagrams/activity%20diagram/activity-13-live-collaboration.png)         | Live Interaction & Collaboration            |
| ![](media/images/Diagrams/activity%20diagram/activity-14-ai-services.png)                | AI Services Processing                      |
| ![](media/images/Diagrams/activity%20diagram/activity-15-global-search.png)              | Global Search                               |
| ![](media/images/Diagrams/activity%20diagram/activity-16-chatbot-processing.png)         | AI Assistant Message Processing             |
| ![](media/images/Diagrams/activity%20diagram/activity-17-personal-room.png)              | Personal Room Management                    |
| ![](media/images/Diagrams/activity%20diagram/activity-18-user-role-management.png)       | User & Role Management                      |
| ![](media/images/Diagrams/activity%20diagram/activity-19-room-monitoring-control.png)    | Active Room Monitoring & Control            |
| ![](media/images/Diagrams/activity%20diagram/activity-20-system-settings.png)            | System Settings Management                  |

</details>

### Sequence Diagrams

<details>
<summary><b>Click to expand all 17 sequence diagrams</b></summary>

| Diagram                                                                              | Flow                        |
| ------------------------------------------------------------------------------------ | --------------------------- |
| ![](media/images/Diagrams/sequence%20diagram/sign%20up.png)                          | Sign Up                     |
| ![](media/images/Diagrams/sequence%20diagram/local%20login.png)                      | Local Login                 |
| ![](media/images/Diagrams/sequence%20diagram/OAuth%20login.png)                      | OAuth Login                 |
| ![](media/images/Diagrams/sequence%20diagram/password%20reset.png)                   | Password Reset              |
| ![](media/images/Diagrams/sequence%20diagram/create%20and%20manage%20workspace.png)  | Create & Manage Workspace   |
| ![](media/images/Diagrams/sequence%20diagram/member%20workspace%20management.png)    | Workspace Member Management |
| ![](media/images/Diagrams/sequence%20diagram/file%20management.png)                  | File Management             |
| ![](media/images/Diagrams/sequence%20diagram/calendar.png)                           | Calendar                    |
| ![](media/images/Diagrams/sequence%20diagram/real-time%20chat.png)                   | Real-Time Chat              |
| ![](media/images/Diagrams/sequence%20diagram/join%20and%20pre-set%20flow%20room.png) | Join & Pre-Set Room Flow    |
| ![](media/images/Diagrams/sequence%20diagram/room%20management.png)                  | Room Management             |
| ![](media/images/Diagrams/sequence%20diagram/In-room%20interaction.png)              | In-Room Interaction         |
| ![](media/images/Diagrams/sequence%20diagram/AI%20integration.png)                   | AI Integration              |
| ![](media/images/Diagrams/sequence%20diagram/search.png)                             | Search                      |
| ![](media/images/Diagrams/sequence%20diagram/chatbot.png)                            | Chatbot                     |
| ![](media/images/Diagrams/sequence%20diagram/personal%20room%20flow.png)             | Personal Room Flow          |
| ![](media/images/Diagrams/sequence%20diagram/statistic.png)                          | Statistics                  |

</details>

## Feature Walkthrough Videos

Recorded demo videos are organized under `media/videos/` (also linked individually under each feature above):

| Video                                        | Covers                                               |
| -------------------------------------------- | ---------------------------------------------------- |
| `Junto-All-Features.mp4`                     | Full platform walkthrough                            |
| `Junto-short.mp4`                            | Short highlight reel                                 |
| `Authentication-System.mp4`                  | Login, registration, OAuth, sessions                 |
| `Profile-Management-System.mp4`              | Profile & account settings                           |
| `Language-and-Theme-System.mp4`              | Localization & theme switching                       |
| `Workspace-System.mp4`                       | Workspace creation & management                      |
| `File-Management-System.mp4`                 | Workspace file upload/download/sharing               |
| `calendar system.mp4`                        | Calendar & Google Calendar sync                      |
| `Chat-System.mp4`                            | Direct & workspace chat                              |
| `Rooms-System-and-AI-Real-Time-Features.mp4` | Meeting rooms, transcription, translation, summaries |
| `Search-System.mp4`                          | Platform-wide search                                 |
| `chatbot.mp4`                                | AI chatbot                                           |
| `Admin Dashboard.mp4`                        | Admin dashboard                                      |

## Development Methodology

Junto was developed using a **Modified Waterfall model**, selectively combined with Agile principles — a hybrid approach chosen to balance strict phase-based organization with the flexibility needed for a resource-constrained, individually developed project. Development proceeded through clearly defined phases: requirements analysis → system design → implementation → testing → refinement, with the ability to revisit earlier phases as needed, and iterative, modular development of critical components.

<p align="center">
  <img src="media/images/waterfall.png" alt="Modified Waterfall methodology used in Junto" width="55%" />
</p>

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

### Prerequisites

- [Node.js](https://nodejs.org/) (LTS recommended) and npm
- A running **PostgreSQL** instance
- API credentials for the third-party services used by the AI layer (Google Generative AI / Gemini, Hugging Face, Google Cloud Text-to-Speech, Google Calendar, Google/GitHub/Discord OAuth), and object storage (Tebi Storage), as applicable

### Setup

```bash
# 1. Clone the repository
git clone <repository-url>
cd Junto

# 2. Install server dependencies
cd server
npm install

# 3. Configure environment variables
cp .env.example .env
# Then fill in .env with your database connection string, JWT secret,
# OAuth credentials, AI/service API keys, and storage credentials.

# 4. Run database migrations / seed data (see scripts/migration/)
node ../scripts/migration/migrate.js
node ../scripts/migration/seed-data.js

# 5. Start the development server
npm run dev   # or: node server.js — check package.json for the exact script name
```

The application will then be available at the local address/port configured in your environment file.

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

This project is licensed under the **MIT License** — see the [`LICENSE`](LICENSE) file for the full text. In short, you're free to use, copy, modify, merge, publish, and distribute this software, provided the original copyright notice is retained.

> ℹ MIT was chosen as a permissive default since no license was specified in the original project documentation. Feel free to replace it with a different license if you'd prefer different terms before publishing.

---

<p align="center">Built to keep learning and collaboration online — even when the connection isn't.</p>
