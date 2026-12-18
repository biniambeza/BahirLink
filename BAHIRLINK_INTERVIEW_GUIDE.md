# BahirLink — Complete Architecture & Interview Study Guide

> **Elevator Pitch (30 Seconds):**
> **BahirLink** is a multi-platform, bilingual (English & Amharic) emergency response and municipal public-service coordination platform built for Bahir Dar, Ethiopia. It connects **citizens** (authenticated or anonymous guests via a Flutter mobile app) with **government agencies, responder teams, field crews, and system administrators** (via a React web command dashboard), powered by a **Node.js/Express + PostgreSQL (Neon) + Socket.IO + WebRTC** backend with **AI-powered translation (Gemini)**, **OCR + Facial Recognition KYC verification**, and **automated PDF reporting**.

---

## 1. High-Level Ecosystem Overview

The workspace (`bahirdarLink_web.code-workspace`) consists of three repositories working together:

| Repository | Tech Stack | Role in the System |
| :--- | :--- | :--- |
| **`BahirLink-Backend`** | Node.js 20, Express 4, Sequelize, PostgreSQL (Neon), Socket.IO 4, Cloudinary, Gemini API, Tesseract.js, `@vladmandic/face-api`, PDFKit | Central REST API, RBAC auth, real-time chat & WebRTC signaling server, media pipeline, AI translation, KYC verification, PDF report generation. |
| **`bahirdarLink_web`** | React 19, Vite 7, Tailwind CSS 4, React Router 7, Axios, Framer Motion, Recharts, Socket.IO Client, `jwt-decode` | Role-based web command center for **System Admins**, **Service Admins**, **Agencies**, **Responder Teams**, and **Crews**, plus public landing pages. |
| **`BahirLink-App`** | Flutter (Dart), `flutter_webrtc`, `socket_io_client`, `flutter_map` (OpenStreetMap), `geolocator`, `record`, `flutter_secure_storage`, `intl` | Citizen-facing mobile app (iOS/Android) supporting authenticated & anonymous guest emergency reporting, GPS/map picking, photo/video/audio evidence, live chat, video calls, and English/Amharic localization. |

```
┌─────────────────────────┐         HTTPS / REST + WSS (Socket.IO)        ┌─────────────────────────┐
│   BahirLink-App         │ ◄───────────────────────────────────────────► │   BahirLink-Backend     │
│   (Flutter Mobile)      │                                               │   (Node.js / Express)   │
│   Citizens & Guests     │                                               │                         │
└───────────┬─────────────┘                                               │  • REST API (/api/*)    │
            │ WebRTC P2P Media (Video/Audio)                              │  • Socket.IO (Chat/RTC) │
            │◄───────────────────────────────┐                            │  • Lazy OCR & Face AI   │
            ▼                                ▼                            │  • Gemini Translation   │
┌─────────────────────────┐         HTTPS / REST + WSS (Socket.IO)        └───────────┬─────────────┘
│   bahirdarLink_web      │ ◄─────────────────────────────────────────────────────────┘
│   (React 19 + Vite)     │                                                           │
│   Admin / Agency /      │                                             ┌─────────────┴─────────────┐
│   Responder Dashboards  │                                             ▼                           ▼
└─────────────────────────┘                                  ┌──────────────────┐        ┌──────────────────┐
                                                             │ Neon PostgreSQL  │        │    Cloudinary    │
                                                             │   (Sequelize)    │        │  (Photo/Video/   │
                                                             └──────────────────┘        │   Audio Media)   │
                                                             └──────────────────┘        └──────────────────┘
```

---

## 2. Deep Dive: `BahirLink-Backend`

The backend follows a clean **Layered Architecture**: `Routes → Middleware → Controllers → Services → Models (Sequelize/PostgreSQL)`, plus a dedicated `socket/` layer for real-time features.

### Folder-by-Folder Breakdown

#### 1. `server.js` (Application Bootstrap & Lifecycle)
- **Trust Proxy:** Sets `app.set("trust proxy", 1)` because it deploys behind **Render**'s TLS terminator, ensuring `express-rate-limit` and `req.secure` read the real client IP.
- **CORS Allow-list:** Reads `CORS_ORIGINS` from env (defaulting to `localhost:5173` and `localhost:3000`). Requests without an `Origin` header (mobile app, curl, server-to-server) are allowed; browser origins are strictly checked.
- **Global Language Middleware:** Mounts `langMiddleware` on `/api` before all routes.
- **Startup Sequence:**
  1. `connectDB()` — Authenticates with Neon PostgreSQL via SSL.
  2. `ensureColumns(sequelize)` — Runs idempotent `ALTER TABLE IF EXISTS ... ADD COLUMN IF NOT EXISTS ...` migrations.
  3. `sequelize.sync()` — Creates any missing tables *without* `{ alter: true }` (safer for production).
  4. Starts HTTP + Socket.IO server on `PORT`.

#### 2. `config/`
- **`db.js`**: Configures Sequelize with `dialect: "postgres"` and SSL (`require: true, rejectUnauthorized: false`) for **Neon** serverless PostgreSQL.
- **`cloudinaryConfig.js`**: Configures `cloudinary` v2 and `multer-storage-cloudinary` (`bahirlink_uploads` folder, `resource_type: "auto"`, allowing `jpg`, `jpeg`, `png`, `mp4`).

#### 3. `models/` (22 Domain Models + Associations in `models/index.js`)
Key entities and relationships:
- **Actors & Auth:**
  - `User`: Citizens, `admin`, `serviceadmin`, `responder`, `agency`. Uses Sequelize `defaultScope` to **never** return `password`, `refreshToken`, `verificationCode`, or reset tokens unless `.unscoped()` is explicitly called.
  - `Guest`: Anonymous reporters tracked via `contactNo` and `deviceId` on `Emergency`.
  - `Agency` & `AgencyType`: Government/emergency agencies (e.g., Police, Health, Fire).
  - `ResponderTeam` & `ResponderTeamKebele`: Dispatch teams assigned to specific **Kebeles** (local administrative districts in Ethiopia) via M:M join table.
  - `Crew` & `CrewRole`: Field personnel belonging to a `ResponderTeam`.
- **Emergency & Dispatch Domain:**
  - `Emergency`: Core incident entity. Stores `description` & `subdivision` as **JSONB `{ en, am }`**, `location` (`{ latitude, longitude }` or GeoJSON Point), `mediaUrl` + `mediaPublicId` + `mediaType` (`photo | video | audio`), `status` (`reported → assigned → in_progress → resolved`), `reporterType` (`user | guest`), and chat state (`isChatEnabled`, `chatInitiatedByResponderTeamId`, `chatInitiatedAt`).
  - `EmergencyType` & `Category`: Categorizes emergencies; `EmergencyType` maps M:M to `AgencyType` (`EmergencyTypeAgencyTypes`).
  - `Kebele`: Geographic wards/districts used to route emergencies to responsible `ResponderTeam`s.
  - `Emerged`: Links related/merged emergencies.
  - `Assignment`: Tracks emergency assignments.
  - `FinalReport`: 1:1 closing report for a resolved `Emergency` (`injuredCount`, `deceasedCount`, `propertyDamage`, `propertyDamageValue`, `witnesses`, `suspects`, `media`, `incidentSummary`, `responderId`).
- **Public Services & Cases Domain:**
  - `Service`, `ServiceType`, `ServiceCategory`: Non-emergency municipal service requests submitted by citizens, linked to `Kebele`.
  - `Cases`, `CaseType`, `CaseReport`: Ongoing investigation/missing-person/case tracking linked to `Agency`, `ResponderTeam`, and `Kebele` (`lastSeenLocationId`).
- **Communication:**
  - `Message`: Chat messages tied to an `Emergency`, supporting `text` and `audio` (`audioUrl`), with `senderType` (`user` or `responderTeam`).
- **`localizedField.js`**: Helper returning `{ type: DataTypes.JSON, defaultValue: { en: "", am: "", originalLanguage } }`.

#### 4. `middleware/`
- **`auth.js`**:
  - `verifyToken`: Validates Bearer JWTs and enforces the v2 token contract `{ id, role, type }` where `type` must be in `ACCOUNT_TYPES` (`"user" | "agency" | "crew" | "responder"`).
  - `requireRole(...roles)`, `requireType(...types)`, `requireAccess({ userRoles, types })`.
  - Prebuilt guards: `adminOnly` (`admin` or `serviceadmin` users) and `staffOnly` (admins + `agency`, `responder`, `crew`).
- **`socketAuth.js`**:
  - Extracts JWT from `handshake.auth.token`, `headers.authorization`, or `query.token` (defensively stripping `"Bearer "`, accidental quotes, or `"null"`/`"undefined"`).
  - Loads the live DB record (`User`, `ResponderTeam`, `Agency`, or `Crew`) and attaches `socket.identity = { id, type, senderType, role, name }`.
- **`lang.middleware.js`**: Reads `Accept-Language` header (`am` vs `en`) and sets `req.lang`.
- **`rateLimit.js`**: `express-rate-limit` protections on login, registration, verification codes, forgot-password, refresh-token, and public translation endpoints.
- **`upload.js`, `audioUpload.js`, `safeUpload.js`**: Multer upload handlers + `safeUpload` wrapper that converts Multer/Cloudinary errors into clean `400` JSON responses instead of crashing with `500`.

#### 5. `routes/` & `controllers/` & `services/`
Every domain follows `routes/<domain>Routes.js` → `controllers/<domain>Controller.js` → `services/<domain>Service.js`.
Notable specialized controllers & services:
- **Identity Verification (KYC) — `verifyRoutes.js`, `verifyController.js`, `ocrService.js`, `faceService.js`:**
  - Accepts `id_image` + `selfie`.
  - **Lazy Loading Pattern:** `tesseract.js`, `@vladmandic/face-api`, and `canvas` are required lazily inside `loadEngine()` so missing native binaries or model weights (`face-models/`) never crash server startup—instead returning HTTP `503`.
  - Runs **Tesseract OCR** (`ocrExtract` + `parseIdFields` regex for ID number & DOB) and **Face Recognition** (`ssdMobilenetv1` + `faceLandmark68Net` + `faceRecognitionNet` 128-D descriptors).
  - Compares Euclidean distance; `< 0.55` = `"verified"`, otherwise `"rejected"`. Cleans up temp files in `finally`.
- **AI Bilingual Translation — `translationRoutes.js`, `translationController.js`, `translationService.js`:**
  - Public, rate-limited endpoint using **Google Gemini REST API** (`gemini-2.5-flash` by default) with `responseMimeType: "application/json"` and `responseSchema` to return `{ originalLanguage, en, am }`.
  - Uses a **500-entry in-memory LRU cache** (`Map`), 15s `AbortController` timeout, and Ge'ez Unicode regex (`/[ሀ-፿]/`) fallback detection.
  - Meanwhile, `utils/translator.js` & `emergencyService.js` also use `google-translate-api-x` for automatic background `{ en, am }` population on database writes.
- **PDF Final Reports — `finalReportController.js`:**
  - Uses `pdfkit` to generate downloadable incident closing PDFs and sanitizes array inputs (`witnesses`, `suspects`) against junk strings.
- **Media Cleanup — `utils/cloudinaryMedia.js`:**
  - Tracks `mediaPublicId` on `Emergency`, `Cases`, and `Service` so replacing media or deleting a record destroys the old Cloudinary asset (best-effort) and failed DB writes roll back uploaded files (`discardUploadedFile`).

#### 6. `socket/` (Real-Time Chat & WebRTC Video Calling)
- **`chatSocket.js`**:
  - Rooms: `emergency_<emergencyId>`.
  - **Responder-Initiated Chat Rule:** Citizens cannot send messages until a `responderTeam` sends the first message, which flips `Emergency.isChatEnabled = true`, sets `chatInitiatedByResponderTeamId`, and broadcasts `chat:enabled`.
  - Supports text and audio messages; emits `chat:new` and `receive_message` to the room.
- **`videoCallSocket.js`**:
  - Each connected user joins a personal room `identity_<senderType>_<id>` for direct incoming-call ringing.
  - **Signaling Flow:**
    1. Responder emits `call:initiate` → backend emits `call:incoming` to the citizen's `identity_user_<id>` room.
    2. Both join `emergency_<emergencyId>` via `call:join` → backend emits `call:peer-joined` (only once, preventing duplicate WebRTC offers).
    3. Backend relays `call:offer`, `call:answer`, `call:ice`, and `call:hangup` via `relay()` without re-joining the room.

#### 7. `migrations/` & `utils/`
- **`migrations/ensureColumns.js`**: Idempotent startup column checker using `information_schema.columns`.
- **`utils/token.js`**: Generates 1h Access Tokens and 7d Refresh Tokens with `{ id, role, type }`.
- **`utils/ownership.js` & `utils/emergencyAccess.js`**: Fine-grained authorization helpers (e.g., `canManageTeam` lets system admins manage any team, agencies manage their own teams, and responders manage only themselves).
- **`utils/localize.js`**: Recursively flattens `{ en, am }` JSON fields into the requested `req.lang` string before sending responses.

---

## 3. Deep Dive: `bahirdarLink_web` (Web Command Dashboard)

- **Routing & Code Splitting (`src/App.jsx`):** Uses `React.lazy` + `Suspense` + `framer-motion` `AnimatePresence` for smooth page transitions.
- **API & Auth (`src/config/api.js`, `src/config/session.js`):**
  - Points to `VITE_API_URL` (defaults to `https://bahirlink-backend-1.onrender.com/api`).
  - `installGlobalAuth()` attaches Bearer tokens **only** to requests targeting `API_BASE` so tokens never leak to third-party URLs.
  - `ProtectedRoute.jsx` checks token existence, JWT expiry (`jwt-decode`), cross-checks `claims.type` against `localStorage` role, and enforces `mustChangePassword` redirects for temporary-password logins.
- **Dashboards (`src/pages/Dashboards/`):**
  - `admin/`: Manages agencies, agents, categories, kebeles, users, reports, and analytics (`recharts`).
  - `serviceAdmin/`: Manages municipal public service categories, requests, agents, and reports.
  - `agent/` (Agency): Manages responder teams, incidents, and units.
  - `responder/`: Manages assigned emergencies (`EmergencyDetailDrawer`), cases (`CaseDetailPage`), live `ChatTab` (Socket.IO + WebRTC), and profile.
  - `crew/`: Field crew mission views (`CrewMissionsPage`).

---

## 4. Deep Dive: `BahirLink-App` (Flutter Mobile App)

- **Configuration (`lib/config/api_config.dart`):** Uses `--dart-define=API_BASE_URL=...` (defaulting to the Render production URL) and resolves relative vs. Cloudinary media URLs.
- **Localization (`lib/l10n/`):** Full English (`app_en.arb`) and Amharic (`app_am.arb`) UI localization + `gemini_translation_service.dart` for dynamic content.
- **Features (`lib/presentation/` & `lib/services/`):**
  - **Auth & KYC:** Login, signup, forgot password, email verification, and ID/selfie verification (`verify_screen.dart`, `verification_service.dart`).
  - **Guest Mode:** Unauthenticated citizens can still report emergencies (`guest_emergency_report_page.dart`, `guest_dashboard_page.dart`) using `device_info_plus` (`deviceId`).
  - **Location & Evidence:** OpenStreetMap picker (`flutter_map` + `latlong2`), GPS (`geolocator`), image/video compression (`flutter_image_compress`), and voice recording (`record` + `audioplayers`).
  - **Real-Time:** Socket.IO chat (`chat_page.dart`) and live WebRTC video calls (`call_page.dart`, `call_services.dart`).

---

## 5. Key Architectural Decisions & Interview Talking Points

If an interviewer asks *"Why did you build it this way?"* or *"What technical challenges did you solve?"*, highlight these exact patterns from the codebase:

1. **Multi-Tenant / Multi-Actor JWT Contract (`{ id, role, type }`):**
   - Unlike simple apps with one `User` table, BahirLink has 4 separate authenticatable tables (`User`, `Agency`, `ResponderTeam`, `Crew`). Including `type` in the JWT and validating it in both REST (`auth.js`) and WebSocket (`socketAuth.js`) prevents ID collisions (e.g., `Agency #5` vs `User #5`) and enforces strict RBAC.
2. **Resilient Startup with Lazy ML Loading (`verifyController.js`):**
   - `tesseract.js` and `@vladmandic/face-api` + `canvas` are heavy native dependencies. Lazy-loading them inside the verification route ensures a missing binary or model file degrades gracefully to HTTP `503` on `/api/verify` without taking down emergency reporting.
3. **Production-Safe Schema Evolution (`ensureColumns.js`):**
   - Running `sequelize.sync({ alter: true })` in production can be destructive or slow. Instead, the backend runs an idempotent `ADD COLUMN IF NOT EXISTS` script before `sync()` so new columns (like `mediaPublicId`) are safely added on boot.
4. **Bilingual-First Data Model (`JSONB` + Gemini LRU Cache):**
   - Storing `{ en, am }` in PostgreSQL `JSONB` columns and flattening them via `localize()` based on `Accept-Language` keeps API responses clean for mobile/web clients. Using Gemini with structured JSON output + a 500-item LRU cache keeps translation fast and cost-effective.
5. **Defensive Real-Time Chat & WebRTC Signaling:**
   - **Responder-first chat gate** (`isChatEnabled`) prevents spam and ensures a real responder team claims the thread before two-way messaging opens.
   - **Separated `call:join` vs `relay()`** in `videoCallSocket.js` prevents `call:peer-joined` from firing repeatedly during ICE/SDP exchange, avoiding WebRTC offer loops.
6. **Anonymous Guest Reporting:**
   - In emergencies, citizens may not have time to register or log in. Supporting `Guest` + `deviceId` tracking lets anyone submit an emergency with GPS & media immediately.

---

## 6. Common Interview Questions & Model Answers

**Q: How does an emergency flow from a citizen's phone to a responder?**
> A citizen (or guest) submits an emergency via `POST /api/emergencies/users/:userId` (or `/guests`) with GPS coordinates, `kebeleId`, `emergencyTypeId`, and optional media (streamed to Cloudinary via Multer). The backend auto-translates `description` and `subdivision` into `{ en, am }` JSONB and stores the record with status `reported`. Agencies and `ResponderTeam`s mapped to that `Kebele` (via `ResponderTeamKebele`) see it on their React dashboard, update its status (`assigned → in_progress → resolved`), initiate Socket.IO chat or a WebRTC video call, and finally submit a `FinalReport` (exportable as a PDF via `pdfkit`).

**Q: How do you secure sensitive fields and prevent data leaks?**
> Sequelize `defaultScope` on `User` and `ResponderTeam` strips `password`, `refreshToken`, and verification codes by default. Controllers use explicit field allow-lists (no `...req.body` spread), `rateLimit.js` protects auth/translation endpoints, and on the frontend `installGlobalAuth()` checks `isBackendUrl()` before attaching the Bearer token so credentials never leak to external domains.

**Q: How does real-time video calling work?**
> The backend does **not** proxy video streams—it acts as a **WebRTC signaling server** over Socket.IO (`videoCallSocket.js`). A responder emits `call:initiate`, which rings the citizen's personal room (`identity_user_<id>`). Both peers join `emergency_<id>`, exchange SDP offers/answers and ICE candidates through the backend, and establish a peer-to-peer media stream (`flutter_webrtc` on mobile, browser WebRTC on React).
