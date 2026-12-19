# BahirLink-App (`app/`)

Citizen mobile client for **BahirLink** — a bilingual (English & Amharic) emergency response and municipal public-service coordination platform for Bahir Dar, Ethiopia.

Built with **Flutter** (`first_app` package in `pubspec.yaml`), the app connects citizens (both registered accounts and anonymous guests) with emergency responders, municipal services, and case reporting in real time.

> **Related Components in this Monorepo:**
> - **[`../backend`](../backend)**: Node.js + Express + Sequelize + PostgreSQL + Socket.IO & WebRTC signaling server.
> - **[`../frontend`](../frontend)**: React 19 + Vite web portal & command dashboards for Admins, Agencies, Responder Teams, and Field Crews.

---

## Features

- **Authenticated & Guest Access:** Full citizen registration, email verification, password reset, and KYC verification (`verify_screen.dart`), plus anonymous guest reporting via device ID (`device_info_plus`).
- **Emergency & Municipal Service Reporting:** Submit emergency incidents (`user_emergency_report_page.dart`, `guest_emergency_report_page.dart`), municipal service requests (`user_service_report_page.dart`), and investigation/missing-person cases (`case_report_page.dart`).
- **Location & Media Evidence:** Interactive OpenStreetMap picker (`flutter_map` + `latlong2`), GPS tracking (`geolocator`), compressed image capture/selection (`image_picker`, `flutter_image_compress`), and audio recording/playback (`record`, `audioplayers`).
- **Real-Time Chat & Video Calls:** Socket.IO messaging (`socket_io_client`) and peer-to-peer WebRTC video/audio calls (`flutter_webrtc`) with responder teams.
- **Bilingual Localization (English & Amharic):** Flutter `intl` + ARB localization (`lib/l10n/app_en.arb`, `lib/l10n/app_am.arb`) alongside dynamic Gemini translation (`gemini_translation_service.dart`).

---

## Tech Stack & Key Dependencies

- **Framework:** Flutter (Dart SDK `>=3.0.0 <4.0.0`)
- **Localization:** `flutter_localizations`, `intl` (`l10n.yaml`)
- **Real-Time & Networking:** `socket_io_client`, `flutter_webrtc`, `http`, `http_parser`
- **Maps & GPS:** `flutter_map`, `latlong2`, `geolocator`
- **Media & Audio:** `image_picker`, `flutter_image_compress`, `record`, `audioplayers`
- **Device & Storage:** `shared_preferences`, `device_info_plus`, `path_provider`, `path`
- **UI:** `animate_do`, `flutter_launcher_icons`

---

## Directory Structure

```text
app/
├── l10n.yaml                      # ARB localization configuration (lib/l10n → app_localizations.dart)
├── pubspec.yaml                   # Dependencies, assets, and launcher icon config
├── assets/images/                 # App images (bg.jpg, logo.webp, avatar.jpg)
└── lib/
    ├── main.dart                  # Application entry point
    ├── core/widgets/              # Shared UI widgets (bottom_navbar.dart, translated_text.dart)
    ├── l10n/                      # English (app_en.arb) & Amharic (app_am.arb) localizations
    ├── model/                     # Data models (emergency, service, case, types)
    ├── presentation/              # Screens: auth, home, dashboard, categories, reporting, reports, cases, chat, call, profile, settings
    └── services/                  # REST, Socket.IO, WebRTC, auth, device, Kebele, verification & translation services
```

---

## Getting Started (Local Development)

### Prerequisites

- **Flutter SDK** installed (`flutter doctor`)
- **Dart SDK** `>=3.0.0 <4.0.0`
- A running **`backend/`** server (local `http://localhost:5000` or deployed instance)

### Setup & Run

1. **Install packages:**
   ```bash
   flutter pub get
   ```

2. **Generate localization files:**
   ```bash
   flutter gen-l10n
   ```

3. **Backend API URL:**
   - `lib/services/app_config_service.dart` defaults `backendBaseUrl` to `http://localhost:5000` (configurable via `SharedPreferences`).
   - `lib/services/auth_service.dart` uses `http://localhost:5000` in debug builds and `https://bahirlink-backend-1.onrender.com` in release builds (`kReleaseMode`).

4. **Run the app:**
   ```bash
   flutter run
   ```
