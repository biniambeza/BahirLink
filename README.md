# BahirLink — Emergency Response & Municipal Service Platform

**BahirLink** is a multi-platform, bilingual (English & Amharic) emergency response and municipal public-service coordination system built for Bahir Dar, Ethiopia. It connects **citizens** (authenticated users and anonymous guests) with **government agencies, responder teams, field crews, and system administrators** in real time.

This monorepo brings together all three components of the BahirLink platform:

| Directory | Stack | Purpose | Docs |
| :--- | :--- | :--- | :--- |
| **[`frontend/`](./frontend)** | React 19, Vite 7, Tailwind CSS 4, React Router 7, Axios, Socket.IO Client, WebRTC | Public portal & role-based command dashboards (`admin`, `service-admin`, `agency`, `responder`, `crew`). | [frontend/README.md](./frontend/README.md) |
| **[`backend/`](./backend)** | Node.js 20, Express 4, Sequelize, PostgreSQL (Neon), Socket.IO 4, Cloudinary, Gemini API, Tesseract.js, `@vladmandic/face-api`, PDFKit | Central REST API, multi-actor JWT RBAC, Socket.IO chat & WebRTC signaling, AI translation, KYC verification, PDF reporting. | [backend/README.md](./backend/README.md) |
| **[`app/`](./app)** | Flutter (Dart), `flutter_webrtc`, `socket_io_client`, `flutter_map` (OpenStreetMap), `geolocator`, `record`, `audioplayers` | Citizen mobile app (Android/iOS/Web/Desktop) for authenticated & guest emergency/service reporting, GPS/map picking, live chat, and video calls. | [app/README.md](./app/README.md) |

---

## System Architecture

```text
┌─────────────────────────┐       HTTPS REST + WSS (Socket.IO)        ┌─────────────────────────┐
│   app/ (Flutter App)    │ ◄───────────────────────────────────────► │   backend/ (Node/Express)│
│   Citizens & Guests     │                                           │                         │
└───────────┬─────────────┘                                           │  • REST API (/api/*)    │
            │ WebRTC P2P Media (Video / Audio)                        │  • Socket.IO (Chat/RTC) │
            │◄───────────────────────────────┐                        │  • Lazy OCR & Face AI   │
            ▼                                ▼                        │  • Gemini Translation   │
┌─────────────────────────┐       HTTPS REST + WSS (Socket.IO)        └───────────┬─────────────┘
│   frontend/ (React/Vite)│ ◄─────────────────────────────────────────────────────┘
│   Admin / Agency /      │                                                       │
│   Responder Dashboards  │                                         ┌─────────────┴─────────────┐
└─────────────────────────┘                                         ▼                           ▼
                                                         ┌──────────────────┐        ┌──────────────────┐
                                                         │ Neon PostgreSQL  │        │    Cloudinary    │
                                                         │   (Sequelize)    │        │  (Photo/Video/   │
                                                         └──────────────────┘        │   Audio Media)   │
                                                                                     └──────────────────┘
```

---

## Repository Structure

```text
BahirLink/
├── frontend/          # Web Command Center & Public Portal (React 19 + Vite)
├── backend/           # REST API, Socket.IO & WebRTC Signaling Server (Node.js + Express)
├── app/               # Citizen Mobile Application (Flutter / Dart)
└── README.md          # Monorepo overview & setup guide
```

---

## Core Capabilities

- **Emergency Reporting & Kebele Routing:** Citizens and anonymous guests submit incidents (`reported → assigned → in_progress → resolved`) routed to administrative wards (`Kebele`), agencies, responder teams, and field crews, with `pdfkit` closing reports.
- **Municipal Services & Cases:** Public service request workflows and investigation/missing-person case reporting.
- **Real-Time Communication:** Socket.IO emergency chat rooms (with responder-first chat gating) and peer-to-peer WebRTC video/audio calling between citizens and responders.
- **Bilingual Support (English & Amharic):** Localized UI (`app_en.arb` / `app_am.arb` in Flutter), PostgreSQL `JSONB` `{ en, am }` content localization, and Gemini-powered translation (`POST /api/translation/gemini`).
- **Identity Verification (KYC):** Lazy-loaded OCR (`tesseract.js`) and face descriptor matching (`@vladmandic/face-api`) via `/api/verify`.

---

## Getting Started (Local Development)

### 1. Backend (`backend/`)

**Prerequisites:** Node.js `20.x`, npm, PostgreSQL (e.g., Neon), and a Cloudinary account.

```bash
cd backend
npm install
cp .env.example .env   # Fill in DATABASE_URL, JWT secrets, SMTP, Cloudinary, etc.
npm run dev            # Starts Express + Socket.IO on http://localhost:5000
```

See [backend/README.md](./backend/README.md) for all environment variables and `/api/*` endpoints.

### 2. Web Frontend (`frontend/`)

**Prerequisites:** Node.js `20.x` and npm.

```bash
cd frontend
npm install
cp .env.example .env   # Set VITE_API_URL=http://localhost:5000
npm run dev            # Starts Vite dev server (default http://localhost:5173)
```

See [frontend/README.md](./frontend/README.md) for scripts, dashboard roles, and deployment details.

### 3. Mobile App (`app/`)

**Prerequisites:** Flutter SDK (`>=3.0.0 <4.0.0` Dart SDK) and Android Studio / Xcode / Chrome.

```bash
cd app
flutter pub get
flutter gen-l10n
flutter run
```

See [app/README.md](./app/README.md) for app structure, dependencies, and backend URL configuration.
