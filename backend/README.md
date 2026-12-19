# BahirLink-Backend

Mission-critical REST API, real-time Socket.IO & WebRTC signaling server, and AI/ML service layer for **BahirLink** — a bilingual (English & Amharic) emergency response and municipal public-service coordination platform for Bahir Dar, Ethiopia.

> **Connected Clients:**
> - **Web Command Center (`bahirdarLink_web`)**: React 19 + Vite + Tailwind CSS dashboards for Admins, Service Admins, Agencies, Responder Teams, and Field Crews.
> - **Citizen Mobile App (`BahirLink-App`)**: Flutter app for authenticated & anonymous guest emergency reporting, GPS/map picking, live chat, and WebRTC video calls.

---

## Tech Stack

- **Runtime & Framework:** Node.js `20.x`, Express `4`, HTTP + Socket.IO `4`
- **Database & ORM:** PostgreSQL (Neon Serverless with SSL) + Sequelize `6`
- **Authentication & Security:** JWT (`jsonwebtoken` access + refresh tokens), `bcryptjs`, `express-rate-limit`, `zod`, Sequelize `defaultScope` credential exclusion
- **Media & Storage:** Cloudinary (`cloudinary` + `multer-storage-cloudinary`)
- **AI & Computer Vision:**
  - Google Gemini REST API (`gemini-2.5-flash`) for structured bilingual (`en`/`am`) translation with an in-memory LRU cache
  - `google-translate-api-x` for automatic background field localization
  - `tesseract.js` (OCR) + `@vladmandic/face-api` & `canvas` (128-D face descriptors) for lazy-loaded KYC ID/selfie verification
- **Documents & Email:** `pdfkit` (incident closing PDF reports), `nodemailer` (verification codes & temporary passwords)

---

## Architecture Overview

The backend follows a strict **Routes → Middleware → Controllers → Services → Models** layered architecture, alongside a **Socket.IO** real-time layer:

```text
BahirLink-Backend/
├── server.js                  # Express + Socket.IO bootstrap, CORS allow-list, trust proxy, DB startup
├── config/
│   ├── db.js                  # Sequelize PostgreSQL (Neon SSL) connection
│   └── cloudinaryConfig.js    # Cloudinary & Multer storage configuration
├── migrations/
│   └── ensureColumns.js       # Idempotent ADD COLUMN IF NOT EXISTS startup checks before sync()
├── models/                    # 22 Sequelize models + associations (models/index.js)
├── middleware/
│   ├── auth.js                # verifyToken, requireRole, requireType, adminOnly, staffOnly
│   ├── socketAuth.js          # Defensive JWT extraction & DB identity loading for Socket.IO
│   ├── lang.middleware.js     # Reads Accept-Language ('en' | 'am') into req.lang
│   ├── rateLimit.js           # Rate limiters for auth, verification, refresh, and translation
│   ├── upload.js / audioUpload.js
│   └── safeUpload.js          # Converts Multer/Cloudinary errors into clean HTTP 400 responses
├── routes/                    # 22 Express route modules mounted under /api/*
├── controllers/               # HTTP request/response handling & explicit field allow-lists
├── services/                  # Business logic, Sequelize queries, Gemini, OCR, Face recognition
├── socket/
│   ├── chatSocket.js          # Emergency chat rooms (responder-initiated chat gate)
│   └── videoCallSocket.js     # WebRTC signaling (call:initiate, call:join, offer/answer/ice/hangup)
└── utils/                     # token.js, ownership.js, emergencyAccess.js, localize.js, cloudinaryMedia.js, etc.
```

---

## Key Engineering Highlights

1. **Multi-Actor JWT Contract (`utils/token.js`, `middleware/auth.js`):**
   Tokens carry `{ id, role, type }` where `type` is one of `"user" | "agency" | "crew" | "responder"`. Because each actor lives in its own table, encoding `type` prevents ID collisions and enforces strict RBAC across both REST and Socket.IO.
2. **Resilient Startup with Lazy ML Loading (`controllers/verifyController.js`):**
   Heavy native dependencies (`tesseract.js`, `@vladmandic/face-api`, `canvas`) are loaded lazily inside `/api/verify` so missing native binaries or model weights (`face-models/`) never crash server startup—gracefully returning HTTP `503` instead.
3. **Production-Safe Schema Evolution (`migrations/ensureColumns.js`):**
   `sequelize.sync()` runs without `{ alter: true }`; additive columns (such as `mediaPublicId`) are applied idempotently via `ALTER TABLE IF EXISTS ... ADD COLUMN IF NOT EXISTS` on boot.
4. **Bilingual-First Data Model (`JSONB` + Gemini LRU Cache):**
   Translatable attributes are stored as PostgreSQL `JSONB` `{ en, am }` objects and flattened per request via `utils/localize.js` based on `Accept-Language`. `services/translationService.js` uses Gemini structured JSON output with a 500-entry LRU cache.
5. **Real-Time Chat & WebRTC Signaling (`socket/`):**
   - `chatSocket.js`: Citizens cannot post until a `responderTeam` sends the first message, flipping `Emergency.isChatEnabled = true`.
   - `videoCallSocket.js`: Rings citizens via personal `identity_user_<id>` rooms and relays WebRTC `offer`, `answer`, `ice`, and `hangup` events inside `emergency_<id>` rooms.
6. **Cloudinary Asset Lifecycle (`utils/cloudinaryMedia.js`):**
   Tracks `mediaPublicId` on `Emergency`, `Cases`, and `Service` records to clean up replaced/deleted assets and roll back uploads on failed DB writes.

---

## API Route Groups (`/api/*`)

| Prefix | Purpose |
| :--- | :--- |
| `/api/users` | Registration, login, email verification, password reset, refresh tokens, profile, admin user list |
| `/api/guests` | Anonymous guest tracking |
| `/api/emergencies` | Citizen & guest emergency reporting, Kebele routing, status updates (`reported → assigned → in_progress → resolved`) |
| `/api/categories`, `/api/emergencyType` | Emergency taxonomy & agency-type mappings |
| `/api/agency`, `/api/agencyType` | Agency management & agent login |
| `/api/responderTeam`, `/api/crew`, `/api/crewRole` | Responder teams, Kebele assignments, and field crew management |
| `/api/kebele` | Administrative ward (Kebele) management |
| `/api/service`, `/api/serviceCategory`, `/api/serviceType` | Municipal public service requests |
| `/api/cases`, `/api/caseType`, `/api/caseReports` | Investigation/missing-person cases & reports |
| `/api/emerged` | Linked/merged emergency records |
| `/api/finalReport` | Closing incident reports & `pdfkit` PDF export |
| `/api/message` | Emergency chat history |
| `/api/verify` | OCR + Face-API ID/selfie identity verification |
| `/api/translation` | Public rate-limited Gemini English ↔ Amharic translation |

---

## Getting Started (Local Development)

### Prerequisites
- **Node.js** `20.x` and **npm**
- A PostgreSQL database (e.g., **Neon**)
- Cloudinary account (for media uploads)

### Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and fill in your credentials:
   - `PORT` (default `5000`)
   - `NODE_ENV` (`development` or `production`)
   - `DATABASE_URL` (PostgreSQL connection string)
   - `JWT_SECRET` & `JWT_REFRESH_SECRET` (distinct random strings)
   - `CORS_ORIGINS` (comma-separated allowed browser origins)
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
   - `FACE_MODELS_PATH` *(optional, defaults to `./face-models`)*
   - `GEMINI_API_KEY`, `GEMINI_MODEL` *(optional, defaults to `gemini-2.5-flash`)*

3. **Run the server:**
   ```bash
   npm run dev     # Development with nodemon
   npm start       # Production
   ```
