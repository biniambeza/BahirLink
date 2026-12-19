# BahirLink — Emergency Response & Municipal Service Platform

**BahirLink** is a multi-platform, bilingual (English & Amharic) emergency response and municipal public-service coordination system built for Bahir Dar, Ethiopia. It connects **citizens** (authenticated or anonymous guests) with **government agencies, responder teams, field crews, and system administrators** in real time.

This repository (`bahirdarLink_web`) is the **React 19 Web Command Center & Public Portal**. Together with the backend API and Flutter mobile app, it forms a three-part ecosystem:

| Repository | Tech Stack | Role |
| :--- | :--- | :--- |
| **`bahirdarLink_web`** *(this repo)* | React 19, Vite 7, Tailwind CSS 4, React Router 7, Axios, Framer Motion, Recharts, Socket.IO Client, WebRTC | Public portal + role-based command dashboards (`admin`, `service-admin`, `agency`, `responder`, `crew`). |
| **`../BahirLink-Backend`** | Node.js 20, Express 4, Sequelize, PostgreSQL (Neon), Socket.IO 4, Cloudinary, Gemini API, Tesseract.js, `@vladmandic/face-api`, PDFKit | Central REST API, multi-actor JWT RBAC, Socket.IO chat & WebRTC signaling, AI translation, KYC verification, PDF reporting. |
| **`../BahirLink-App`** | Flutter (Dart), `flutter_webrtc`, `socket_io_client`, `flutter_map` (OpenStreetMap), `geolocator`, `record`, `flutter_secure_storage` | Citizen mobile app (iOS/Android) for authenticated & guest emergency reporting, GPS/map picking, media evidence, live chat, and video calls. |

---

## System Architecture

```
┌─────────────────────────┐       HTTPS REST + WSS (Socket.IO)        ┌─────────────────────────┐
│   BahirLink-App         │ ◄───────────────────────────────────────► │   BahirLink-Backend     │
│   (Flutter Mobile)      │                                           │   (Node.js / Express)   │
│   Citizens & Guests     │                                           │                         │
└───────────┬─────────────┘                                           │  • REST API (/api/*)    │
            │ WebRTC P2P Media (Video / Audio)                        │  • Socket.IO (Chat/RTC) │
            │◄───────────────────────────────┐                        │  • Lazy OCR & Face AI   │
            ▼                                ▼                        │  • Gemini Translation   │
┌─────────────────────────┐       HTTPS REST + WSS (Socket.IO)        └───────────┬─────────────┘
│   bahirdarLink_web      │ ◄─────────────────────────────────────────────────────┘
│   (React 19 + Vite)     │                                                       │
│   Admin / Agency /      │                                         ┌─────────────┴─────────────┐
│   Responder Dashboards  │                                         ▼                           ▼
└─────────────────────────┘                              ┌──────────────────┐        ┌──────────────────┐
                                                         │ Neon PostgreSQL  │        │    Cloudinary    │
                                                         │   (Sequelize)    │        │  (Photo/Video/   │
                                                         └──────────────────┘        │   Audio Media)   │
                                                         └──────────────────┘        └──────────────────┘
```

---

## Web Application (`bahirdarLink_web`) Architecture

### Directory Structure

```text
bahirdarLink_web/
├── public/                        # Static public assets
├── assets/                        # Project assets
├── src/
│   ├── main.jsx                   # App entry point; installs global Axios auth interceptor
│   ├── App.jsx                    # Route definitions, React.lazy code splitting & AnimatePresence
│   ├── index.css                  # Tailwind CSS v4 entry
│   ├── config/
│   │   ├── api.js                 # API_BASE, API_URL, mediaUrl(), shared Axios instance & installGlobalAuth()
│   │   └── session.js             # localStorage session keys, JWT decoding, expiry & role mapping
│   ├── components/
│   │   ├── ProtectedRoute.jsx     # JWT expiry, role cross-check & forced password-change guard
│   │   └── home/                  # Navbar, HeroSection, StatsSection, CapabilitiesSection, Footer
│   └── pages/
│       ├── home/HomePage.jsx      # Public landing page
│       ├── AboutPage.jsx          # Public about page
│       ├── ServicesPage.jsx       # Public services overview
│       ├── ContactPage.jsx        # Public contact page
│       ├── auth/
│       │   ├── LoginPage.jsx      # Multi-endpoint staff login (user / agency / responder)
│       │   └── ChangePasswordPage.jsx
│       └── Dashboards/
│           ├── admin/             # System Admin: agencies, agents, kebeles, categories, users, reports
│           ├── serviceAdmin/      # Service Admin: municipal service categories, requests, agents, reports
│           ├── agent/             # Agency Portal: incidents, responder teams, units
│           ├── responder/         # Responder Team: incidents, cases, Socket.IO chat & WebRTC video calls
│           └── crew/              # Field Crew: mission tracking & settings
├── vite.config.js                 # Vite + Tailwind v4 + Rollup manual vendor chunking
├── vercel.json                    # SPA fallback rewrite to /index.html
└── .env.example                   # VITE_API_URL template
```

### Key Frontend Patterns

1. **Multi-Actor Authentication & Session Security (`LoginPage.jsx`, `session.js`, `ProtectedRoute.jsx`)**
   - Because the backend maintains separate authenticatable tables (`User`, `Agency`, `ResponderTeam`), `LoginPage.jsx` probes `/api/users/login`, `/api/agency/agent-login`, and `/api/responderTeam/login` in sequence when given an email (or `/api/agency/agent-login` for a username).
   - `ProtectedRoute.jsx` validates JWT presence and expiration (`jwt-decode`), cross-checks the token's `{ type, role }` claims via `dashboardRoleFor()` against `localStorage`, and enforces `mustChangePassword` redirects for temporary-password logins.
   - `installGlobalAuth()` in `src/config/api.js` inspects `isBackendUrl(config)` before attaching the `Authorization: Bearer <token>` header so tokens never leak to third-party hosts.

2. **Real-Time Chat & WebRTC Video Calling (`src/pages/Dashboards/responder/pages/ChatTab.jsx`)**
   - Connects to the backend Socket.IO server with the JWT handshake.
   - Supports text messaging, in-browser audio recording, and live peer-to-peer WebRTC video/audio calls using Google STUN servers (`stun.l.google.com:19302`) and backend-relayed SDP offers/answers and ICE candidates.

3. **Performance & Deployment (`vite.config.js`, `vercel.json`)**
   - Route-level code splitting with `React.lazy` and `Suspense`.
   - Manual Rollup chunks (`vendor-react`, `vendor-motion`, `vendor-icons`) to keep bundle sizes balanced.
   - Configured for Vercel SPA routing via `vercel.json`.

---

## Backend (`BahirLink-Backend`) Architecture

The backend follows a layered **Routes → Middleware → Controllers → Services → Models** architecture, paired with a dedicated **Socket.IO** layer.

### Backend Directory Overview

| Folder | Responsibility |
| :--- | :--- |
| `server.js` | Express + HTTP + Socket.IO bootstrap, Render `trust proxy`, CORS allow-list, startup DB sync. |
| `config/` | `db.js` (Sequelize + Neon PostgreSQL SSL) and `cloudinaryConfig.js` (Multer-Cloudinary storage). |
| `models/` | 22 Sequelize models & associations (`models/index.js`), `localizedField.js`, and `defaultScope` credential exclusion. |
| `migrations/` | `ensureColumns.js` — idempotent `ADD COLUMN IF NOT EXISTS` checks run before `sequelize.sync()` (avoids destructive `alter: true`). |
| `middleware/` | `auth.js` (`verifyToken`, `adminOnly`, `staffOnly`), `socketAuth.js`, `lang.middleware.js`, `rateLimit.js`, `safeUpload.js`. |
| `routes/` | 22 REST route modules mounted under `/api/*`. |
| `controllers/` & `services/` | Domain logic for emergencies, services, cases, agencies, responder teams, crew, guests, translation, verification, and PDF reports. |
| `socket/` | `chatSocket.js` (emergency chat rooms) and `videoCallSocket.js` (WebRTC signaling). |
| `utils/` | `token.js`, `ownership.js`, `emergencyAccess.js`, `localize.js`, `translator.js`, `cloudinaryMedia.js`, `sendEmail.js`, `validator.js`. |

### Core Backend Capabilities

- **Multi-Actor JWT Contract (`utils/token.js`, `middleware/auth.js`):**
  Every token carries `{ id, role, type }` where `type` is `"user" | "agency" | "crew" | "responder"`, preventing ID collisions across tables. Access tokens expire in `1h`; refresh tokens expire in `7d`.
- **Emergency Lifecycle & Kebele Routing:**
  Citizens (or anonymous `Guest`s identified by `deviceId`) submit emergencies (`reported → assigned → in_progress → resolved`) tied to a `Kebele` (local administrative ward). `ResponderTeam`s are mapped to `Kebele`s via `ResponderTeamKebele` (M:M), and resolved incidents receive a `FinalReport` (exportable as PDF via `pdfkit`).
- **Bilingual (English / Amharic) Pipeline:**
  `lang.middleware.js` reads `Accept-Language` (`en` or `am`). Translatable fields are stored as PostgreSQL `JSONB` `{ en, am }` and flattened via `utils/localize.js`. `services/translationService.js` calls **Gemini (`gemini-2.5-flash`)** with structured JSON output and a **500-entry LRU cache**.
- **Lazy-Loaded KYC Verification (`controllers/verifyController.js`):**
  `tesseract.js` (OCR) and `@vladmandic/face-api` + `canvas` (128-D face descriptors) are required lazily inside the `/api/verify` handler so missing native binaries or model weights degrade gracefully to HTTP `503` without crashing the server.
- **Real-Time Chat & WebRTC Signaling (`socket/`):**
  - `chatSocket.js`: Enforces a **responder-first gate** (`Emergency.isChatEnabled` flips to `true` only when a `responderTeam` sends the first message).
  - `videoCallSocket.js`: Rings citizens via personal `identity_user_<id>` rooms, manages `emergency_<id>` call rooms, and relays `call:offer`, `call:answer`, `call:ice`, and `call:hangup`.

---

## Mobile Application (`BahirLink-App`) Overview

The Flutter client (`lib/`) provides citizens with:
- **Authenticated & Guest Reporting:** Anonymous emergency submission via `device_info_plus` (`deviceId`) or full citizen accounts with email & ID/selfie KYC verification.
- **Location & Evidence:** OpenStreetMap picker (`flutter_map`), GPS (`geolocator`), compressed photo/video uploads (`flutter_image_compress`), and voice notes (`record` + `audioplayers`).
- **Real-Time & Localization:** Socket.IO chat, `flutter_webrtc` video calls, and full English/Amharic UI (`app_en.arb`, `app_am.arb`) plus Gemini dynamic translation.

---

## Getting Started (Local Development)

### Prerequisites
- **Node.js** `20.x` and **npm**
- Access to a running `BahirLink-Backend` instance (local or production)

### Setup & Run (`bahirdarLink_web`)

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and set your backend URL (defaults to `https://bahirlink-backend-1.onrender.com` if omitted):
   ```env
   VITE_API_URL=http://localhost:5000
   ```

3. **Start the development server:**
   ```bash
   npm run dev
   ```

4. **Available Scripts:**
   - `npm run dev` — Start Vite dev server with HMR
   - `npm run build` — Build production bundle into `dist/`
   - `npm run preview` — Preview production build locally
   - `npm run lint` — Run ESLint across the project
