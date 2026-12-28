# 🌍 Travel Companion

> An end-to-end, cross-platform (Web, iOS, Android) AI-powered travel planning, real-time messaging, collaboration, and community platform built with a modern TypeScript `pnpm` monorepo.

[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue.svg)](https://www.typescriptlang.org/)
[![Next.js](https://img.shields.io/badge/Next.js-16.5-black.svg)](https://nextjs.org/)
[![NestJS](https://img.shields.io/badge/NestJS-12.x-red.svg)](https://nestjs.com/)
[![Expo](https://img.shields.io/badge/Expo-SDK%2058-000020.svg)](https://expo.dev/)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-4.x-010101.svg)](https://socket.io/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16%20%2B%20pgvector-blue.svg)](https://github.com/pgvector/pgvector)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-v4-38bdf8.svg)](https://tailwindcss.com/)

---

## ✨ Features

- **AI Itinerary Planning & Refinement**: Multi-day trip generation with slot-based scheduling (morning/afternoon/evening), estimated costs, and per-day AI refinement powered by Google Gemini (plus offline mock provider).
- **Real-Time Chat & Alerts**: Unified 1-on-1 direct messages and auto-synced trip group chats via Socket.IO (`/chat`) with typing indicators, read receipts, online presence, unread badges, and smart in-app / desktop notification alerts on Web and Mobile.
- **Cross-Platform Mobile App (`apps/mobile`)**: Native iOS & Android app built with Expo SDK 58, React Native 0.88, and `expo-router`, sharing Zod contracts and types directly with the API and web app.
- **Trip Collaboration & Sharing**: Invite collaborators (`OWNER`, `EDITOR`, `VIEWER`) on private trips, edit trip title/dates/budget/visibility (`PRIVATE`, `UNLISTED`, `PUBLIC`), remix trips, and display linked non-private itineraries on public blog posts even when signed out.
- **Semantic Search & RAG Assistant**: Hybrid relational + 768-dim `pgvector` HNSW similarity search across published stories, powering both `/discover` and the grounded AI Travel Assistant.
- **Community Storytelling**: Markdown blog posts linked to itineraries, likes, comments, and follow graphs.
- **Hardened Security & AI Caching**: Argon2id passwords, rotating refresh tokens, single-use OAuth exchange codes (web & mobile deep links), per-user sliding-window AI rate limiting, recursive SHA-256 prompt cache normalization, and fallback-response cache exclusion.

---

## 📖 Architecture & Design Documentation

For system diagrams, sequence flows, ERD, security patterns, and interview deep-dives, read the **[High-Level Design Document (HLD)](./docs/HLD.md)**.

Highlights covered in the HLD:
- **Modular Monolith Monorepo**: NestJS 12 API, Next.js 16 Web, and Expo SDK 58 Mobile sharing `@travel-companion/contracts`.
- **Secure OAuth Flow**: One-time code exchange for both Web (`httpOnly` cookies) and Mobile (`travelcompanion://auth/callback`, `expo-secure-store`).
- **Real-Time Socket.IO Architecture**: Handshake middleware auth (`server.use()`), dual-room fan-out, dynamic JWT refresh on reconnect, and `/api/chat-token` cookie-to-socket bridge.
- **AI Engine & Caching**: Deterministic recursive SHA-256 `AiCache`, per-user sliding-window rate limits, and pluggable Gemini/Mock providers.
- **pgvector Semantic Discovery**: Hybrid relational + HNSW vector search inside PostgreSQL 16.
- **SSR Hydration Safety**: `useSyncExternalStore` for `localStorage` and browser notification permission state.

---

## 🚀 Tech Stack

- **Web (`apps/web`)**: Next.js 16.5 (Turbopack, App Router, React 19), Tailwind CSS v4, Lucide Icons, `socket.io-client`.
- **Mobile (`apps/mobile`)**: Expo SDK 58, React Native 0.88, `expo-router`, `expo-secure-store`, `expo-web-browser`, `socket.io-client`.
- **Backend API (`apps/api`)**: NestJS 12, Socket.IO (`@nestjs/websockets` + `@nestjs/platform-socket.io`), Passport JWT & Google OAuth 2.0, Argon2id, Zod Validation Pipes, Pino logging.
- **Shared Contracts (`packages/contracts`)**: Zod v4 schemas, inferred TypeScript types, enums, and `CHAT_EVENTS` built to ESM/CJS/DTS via `tsup`.
- **Database & Storage**: PostgreSQL 16 with `pgvector`, Prisma ORM 6, Cloudinary CDN (upload signature endpoint).
- **AI & Embeddings**: Google Gemini (`gemini-3.5-flash-lite`, `gemini-embedding-001`), pluggable provider strategy.
- **Tooling**: `pnpm` workspaces, `tsup`, Vitest, ESLint 9, Prettier.

---

## 🗂️ Monorepo Structure

```text
travel-companion/
├── apps/
│   ├── api/                 # NestJS 12 REST + Socket.IO API (port 3001)
│   ├── web/                 # Next.js 16 web app (port 3000)
│   └── mobile/              # Expo SDK 58 iOS & Android app (Metro port 8081)
├── packages/
│   └── contracts/           # Shared Zod schemas, TS types, and CHAT_EVENTS
├── docs/
│   └── HLD.md               # High-Level Design Document
├── docker-compose.yml       # Local PostgreSQL 16 + pgvector
└── package.json             # Root pnpm workspace scripts
```

---

## 🛠️ Quick Start

### Prerequisites
- Node.js 20+
- `pnpm` 9+
- Docker & Docker Compose (for PostgreSQL + `pgvector`)
- *(Optional, for mobile)* Expo Go on a physical device, Xcode (iOS Simulator), or Android Studio (Android Emulator)

### 1. Clone & Install Dependencies
```bash
git clone https://github.com/ruturajs19/travel-companion.git
cd travel-companion
pnpm install
```

### 2. Configure Environment
- Copy/configure environment variables for the services you run (see `.env.example`, `apps/api/.env.example`, and `apps/mobile/.env.example`):
  - **API**: `apps/api/.env` (`DATABASE_URL`, JWT secrets, optional Google OAuth, `AI_PROVIDER=mock` or `gemini` + `GEMINI_API_KEY`).
  - **Web**: `apps/web/.env.local` (`BACKEND_API_URL`, `NEXT_PUBLIC_API_URL`).
  - **Mobile**: `apps/mobile/.env` (optional `EXPO_PUBLIC_API_URL` for physical devices, `EXPO_PUBLIC_USE_RN_FETCH=1` for Android Expo Go SDK 58 stability).

### 3. Start Database (PostgreSQL + pgvector)
```bash
docker compose up -d
```

### 4. Apply Migrations & Generate Prisma Client
```bash
pnpm --filter @travel-companion/api prisma:migrate:deploy
```
*(Or push schema directly during prototyping: `pnpm prisma:db:push`.)*

### 5. Start API & Web Development Servers
```bash
pnpm dev
```
Or run them separately:
```bash
pnpm dev:api   # Backend API  -> http://localhost:3001/api/v1 (health: /api/v1/health)
pnpm dev:web   # Web App      -> http://localhost:3000
```

---

## 📱 Running the Mobile App (`apps/mobile`)

Make sure PostgreSQL and the API (`pnpm dev:api`) are running first.

- **Android Emulator** *(auto-runs `scripts/adb-reverse.mjs` to forward ports `3001` and `8081`, targeting `http://127.0.0.1:3001/api/v1`)*:
  ```bash
  pnpm --filter @travel-companion/mobile run android
  ```
- **iOS Simulator** *(uses `http://localhost:3001/api/v1`)*:
  ```bash
  pnpm --filter @travel-companion/mobile run ios
  ```
- **Physical Device (Expo Go, same Wi-Fi)**:
  1. Find your Mac's LAN IP (`ipconfig getifaddr en0`).
  2. Set `EXPO_PUBLIC_API_URL=http://<your-lan-ip>:3001/api/v1` in `apps/mobile/.env`.
  3. Run `pnpm dev:mobile` and scan the QR code with Expo Go.
- **Browser Preview (no emulator required)**:
  ```bash
  pnpm --filter @travel-companion/mobile run web
  ```

> **Android Expo Go note:** Keep `EXPO_PUBLIC_USE_RN_FETCH=1` in `apps/mobile/.env` to avoid Expo SDK 58's native `expo/fetch` hang/cancel issue on Android.

---

## 📜 Useful Root Scripts

| Command | Description |
| :--- | :--- |
| `pnpm dev` | Build contracts, then start API and Web in watch mode |
| `pnpm dev:api` | Start NestJS API in watch mode (`:3001`) |
| `pnpm dev:web` | Start Next.js web app (`:3000`) |
| `pnpm dev:mobile` | Start Expo / Metro bundler (`:8081`) |
| `pnpm build` | Build all workspaces |
| `pnpm build:contracts` | Rebuild `@travel-companion/contracts` |
| `pnpm prisma:db:push` | Push Prisma schema to PostgreSQL |
| `pnpm typecheck` | Run TypeScript checks across workspaces |
| `pnpm lint` | Run ESLint across workspaces |
| `pnpm test` | Run unit test suites (Vitest) |
| `pnpm format` | Format repository files with Prettier |

---

## 🧹 Troubleshooting

- **Web Turbopack `Module not found` after `pnpm install`:** Stop `next dev`, remove the stale cache (`rm -rf apps/web/.next`), and restart `pnpm dev:web`.
- **API `EADDRINUSE` on port `3001`:** Another API process is already running — stop it before starting a new one.
- **Mobile emulator hangs on login/signup:** Ensure `adb reverse tcp:3001 tcp:3001` is active (automatic via `run android`) and `EXPO_PUBLIC_USE_RN_FETCH=1` is set in `apps/mobile/.env`.
