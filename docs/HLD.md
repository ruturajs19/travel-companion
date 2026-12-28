# High-Level Design (HLD): Travel Companion Platform

> **System Overview**: An end-to-end, cross-platform (Web, iOS, Android), AI-powered travel planning, real-time messaging, collaboration, and community platform built with a modern TypeScript `pnpm` monorepo architecture.

---

## 1. Executive Summary & Problem Statement

Modern travelers face fragmented workflows: research happens on social blogs, itinerary planning in spreadsheets or static note apps, group conversations in separate chat apps, and recommendations from generic search engines that lack context.

**Travel Companion** bridges this gap by unifying:
1. **Intelligent Trip Planning**: Multi-day itinerary generation with slot-based scheduling (morning/afternoon/evening), budget tracking, and geolocation.
2. **Semantic Search & Discovery**: Vector-based semantic search powered by `pgvector` and LLM embeddings, allowing travelers to search by natural language intent (e.g., *"quiet coastal road trip with hidden cafes"*).
3. **Collaborative Workspaces**: Multi-user permissions (Owner, Editor, Viewer) for co-planning trips with friends.
4. **Rich Social Storytelling**: Community blog posts, linked trip itineraries, follow graphs, and engagement metrics.
5. **Cost-Optimized AI Engine**: Integration with Google Gemini (`gemini-3.5-flash-lite`, `gemini-embedding-001`) with deterministic SHA-256 prompt response caching to prevent duplicate LLM calls and control operating costs.
6. **Cross-Platform Mobile App (iOS & Android)**: Native Expo (React Native) client in `apps/mobile` sharing end-to-end Zod contracts and TypeScript types with the API and web apps.
7. **Real-Time Messaging & Alerts**: Unified 1-on-1 direct messages and trip group chats powered by Socket.IO (`/chat`), featuring typing indicators, read receipts, online presence, live unread badges, and smart in-app / desktop notification alerts.

---

## 2. Requirements & System Constraints

### 2.1 Functional Requirements
- **Authentication & Identity**: Dual-mode auth supporting Argon2id password hashing and Google OAuth 2.0 via a secure, one-time code exchange pattern (supporting both web redirects and mobile deep links).
- **Trip & Itinerary Management**: CRUD for trips, automated multi-day structuring, activity ordering, budget categorization, and trip cloning/forking.
- **AI Travel Assistant**: Prompt-to-itinerary synthesis, day refinement, budget suggestions, and grounded Q&A via RAG over community stories.
- **Semantic Content Discovery**: High-dimensional vector search across published community travel logs.
- **Social Graph & Engagement**: Follow/unfollow travelers, like stories, comment threads, and user profiles.
- **Real-Time Chat & Notifications**: Persistent 1-on-1 DMs and auto-synced trip group chats across web and mobile with cursor-paginated history, typing indicators, read receipts, online presence, unread counts, and non-intrusive toast/banner/desktop alerts.

### 2.2 Non-Functional Requirements & Design Targets
- **Performance**: P95 API latency < 150ms for relational queries; < 300ms for vector similarity searches; sub-second Next.js SSR hydration; low-latency WebSocket message fan-out.
- **Reliability**: At-least-once chat delivery with automatic reconnection, dynamic JWT refresh on Socket.IO reconnect, room-join acknowledgments with retry, and message re-sync after drops.
- **Cost Efficiency**: Deterministic AI caching layer targeting a > 40% cache hit rate for common planning queries.
- **Type Safety & Maintainability**: End-to-end type safety from database schema (Prisma) to shared runtime validation (Zod) to API, Web, and Mobile clients.
- **Security**: Strict CORS policies, rotating refresh tokens, Argon2id password hashing, allowlisted OAuth redirect URIs, short-lived WebSocket auth bridge, and zero token exposure in URLs.

---

## 3. High-Level Architecture

The platform follows a **Clean Architecture / Modular Monolith** pattern organized as a `pnpm` workspace monorepo.

```mermaid
graph TB
    subgraph ClientTier["Client Tier"]
        Browser["Desktop & Mobile Browsers"]
        NextServer["apps/web: Next.js 16 App Router<br/>(RSC, Server Actions, /api/chat-token)"]
        MobileApp["apps/mobile: Expo SDK 58<br/>(React Native 0.88, expo-router, SecureStore)"]
    end

    subgraph GatewayTier["API Tier (apps/api)"]
        NestApp["NestJS 12 Core Application"]
        GuardPipes["Auth Guards, Socket.IO Auth Middleware<br/>& Zod Validation Pipes"]
        subgraph FeatureModules["Feature Modules"]
            AuthMod["AuthModule (JWT & OAuth)"]
            UsersMod["UsersModule"]
            TripsMod["TripsModule (Planning & Collab)"]
            PostsMod["PostsModule (Content & Markdown)"]
            DiscoverMod["DiscoveryModule (pgvector Search)"]
            AssistantMod["AssistantModule (RAG Q&A)"]
            AiMod["AiModule (Gemini & Cache)"]
            SocialMod["SocialModule (Follows, Likes, Comments)"]
            ChatMod["ChatModule (REST + Socket.IO /chat)"]
        end
    end

    subgraph DataTier["Data & Storage Tier"]
        PG[("PostgreSQL 16")]
        PGV[("pgvector Extension<br/>768-dim Embeddings")]
        Cloudinary["Cloudinary CDN<br/>(Media & Post Covers)"]
    end

    subgraph ExternalServices["External Services"]
        GoogleOAuth["Google Identity (OAuth 2.0)"]
        GeminiFlash["Google Gemini 3.5 Flash"]
        GeminiEmbed["Gemini Embedding 001"]
    end

    Browser <--> NextServer
    NextServer <-->|REST / JSON| GuardPipes
    Browser <-->|"WebSocket (Socket.IO /chat)"| GuardPipes
    MobileApp <-->|REST / JSON| GuardPipes
    MobileApp <-->|"WebSocket (Socket.IO /chat)"| GuardPipes
    GuardPipes --> NestApp
    NestApp --> FeatureModules

    AuthMod --> PG
    AuthMod --> GoogleOAuth
    UsersMod --> PG
    TripsMod --> PG
    PostsMod --> PG
    PostsMod --> Cloudinary
    DiscoverMod --> PGV
    AssistantMod --> PGV
    SocialMod --> PG
    ChatMod --> PG

    AiMod -->|Semantic Embedding| GeminiEmbed
    AiMod -->|Itinerary Generation| GeminiFlash
    AiMod -->|Embedding Storage| PGV
    AiMod -->|SHA256 Response Cache| PG
```

### Monorepo Structure
```
travel-companion/
├── apps/
│   ├── api/                 # NestJS 12 Modular Monolith REST + Socket.IO API
│   │   ├── prisma/          # Prisma schema, migrations, pgvector HNSW config
│   │   └── src/             # Auth, Users, Trips, Posts, Discovery, Assistant, AI, Social, Chat
│   ├── web/                 # Next.js 16 (Turbopack, App Router, React 19)
│   │   ├── src/app/         # (app) workspace, (auth), (marketing), api/chat-token
│   │   ├── src/components/  # Layout, AppShell, Trips, Posts, Auth, Chat & Notifier
│   │   └── src/lib/         # Server Actions, API clients, cookie session management
│   └── mobile/              # Expo SDK 58 (React Native 0.88, expo-router)
│       ├── src/app/         # (auth), (tabs) incl. Messages, trips/, blog/, chat/[id]
│       ├── src/components/  # UI primitives & ChatNotifier slide-down banner
│       ├── src/context/     # AuthContext (SecureStore + WebBrowser OAuth)
│       └── src/lib/         # API client, Socket.IO auto-refresh client, unread events
├── packages/
│   └── contracts/           # Shared Zod schemas, TS types, Enums, CHAT_EVENTS
├── docker-compose.yml       # Local PostgreSQL 16 + pgvector container
└── package.json             # Root pnpm workspaces scripts (dev, dev:api, dev:web, dev:mobile)
```

---

## 4. Key Architectural Subsystems & Deep Dives

### 4.1 Shared Contracts (`packages/contracts`)
To prevent drift between backend DTOs, web forms, and mobile screens, the platform uses a dedicated **Contracts** package built with `tsup` (dual ESM + CJS + DTS for Node/Next.js/Metro compatibility):
- **Zod Schemas**: Single source of truth for runtime validation (e.g., `loginRequestSchema`, `generateItineraryRequestSchema`, `discoveryQuerySchema`, `sendMessageSchema`, `messagesQuerySchema`).
- **Socket Event Contracts**: `CHAT_EVENTS` constants and payload interfaces (`TypingEventPayload`, `ReadReceiptPayload`, `PresenceUpdatePayload`, `SocketAck`).
- **Inferred Types**: TypeScript types automatically inferred via `z.infer<typeof schema>`.
- **Validation Pipes**: NestJS uses `ZodValidationPipe` to reject malformed requests at the network boundary before reaching service layers.

---

### 4.2 Secure Authentication Flow (Web & Mobile One-Time Code Exchange)
Standard OAuth flows that redirect back to clients with access tokens in query params (`?token=...`) leak credentials into browser history, referrer headers, and server access logs.

Travel Companion implements a **One-Time Code Exchange Pattern** for both Web and Mobile:

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Client as Web Browser / Mobile App
    participant API as NestJS API
    participant Google as Google Identity
    participant DB as PostgreSQL

    User->>Client: Click "Continue with Google"
    Client->>API: GET /api/v1/auth/google (?platform=mobile for native)
    API->>Google: Redirect to OAuth Consent (state=mobile when native)
    Google-->>User: Authenticate & Authorize
    Google-->>API: Callback with Auth Code (+ echoed state)
    API->>Google: Exchange for Profile & Email
    API->>DB: Upsert User & OAuthAccount
    API->>DB: Create short-lived OAuthCode (TTL: 60s)
    alt Web flow
        API-->>Client: 302 Redirect: http://localhost:3000/auth/callback?code=CODE
    else Mobile flow (state=mobile)
        API-->>Client: 302 Redirect: travelcompanion://auth/callback?code=CODE
    end
    Client->>API: GET /api/v1/auth/exchange/:code
    API->>DB: Atomically Redeem & Delete OAuthCode
    API-->>Client: Return { accessToken, refreshToken, expiresIn }
    Note over Client: Web stores httpOnly cookies<br/>Mobile stores tokens in expo-secure-store
```

- **Open-redirect protection**: `GoogleAuthGuard` only maps `?platform=mobile` to `state: 'mobile'`. Redirect targets are strictly selected from environment-configured URLs (`OAUTH_SUCCESS_REDIRECT` vs. `OAUTH_MOBILE_SUCCESS_REDIRECT`), never arbitrary query URLs.
- **LAN & Emulator support**: `apps/api/src/main.ts` binds to `0.0.0.0` (configurable via `HOST`), allowing Android emulators (`127.0.0.1` via automated `adb reverse`), iOS simulators (`localhost`), and physical devices on LAN to connect seamlessly.

---

### 4.3 AI Engine & Deterministic Response Caching

Calling Generative AI models for every trip query introduces high latency (2–5s) and linear API cost growth. The `AiModule` incorporates a deterministic cache layer:

```mermaid
flowchart TD
    Req[AI Itinerary Request] --> Norm[Normalize Destination, Days, Budget, Interests]
    Norm --> Hash["Compute SHA-256 Key: (operation + normalized_input)"]
    Hash --> CheckDB{Query AiCache Table}
    CheckDB -->|Cache Hit & Not Expired| ReturnCached[Return Cached Itinerary JSON < 20ms]
    CheckDB -->|Cache Miss or Expired| CallLLM[Invoke Gemini 3.5 Flash via AI Provider]
    CallLLM --> ValidateJSON[Validate Output against Contract Schema]
    ValidateJSON --> SaveCache[Save to AiCache with 24h TTL]
    SaveCache --> ReturnFresh[Return Generated Itinerary]
```

- **Pluggable Providers**: Implements the Strategy pattern (`AIProvider` interface) supporting:
  - `GeminiProvider`: Google Generative AI SDK with structured JSON validation + single repair retry and fallback generator.
  - `MockAiProvider`: Deterministic offline mock for CI/CD and local development without external API keys.

---

### 4.4 Semantic Search & Vector Discovery (`pgvector`)

Instead of maintaining a separate vector database (like Pinecone or Qdrant), which adds network latency, operational overhead, and dual-write consistency issues, Travel Companion uses **PostgreSQL with `pgvector`**:

```mermaid
flowchart LR
    subgraph Ingestion["Indexing Pipeline (On Publish)"]
        Post[Community Post] --> Chunk[Text Chunking]
        Chunk --> Embed[Gemini 001 Embedding Model]
        Embed --> Vector[768-dim Vector FloatArray]
        Vector --> PGInsert[("Insert into content_embedding<br/>(HNSW / Cosine Index)")]
    end

    subgraph Query["Search Pipeline"]
        SearchQuery[User Query: 'coastal hidden cafes'] --> QEmbed[Gemini 001 Embedding]
        QEmbed --> QVector[768-dim Query Vector]
        QVector --> CosineQuery["SQL: embedding <=> query_vector<br/>ORDER BY distance ASC LIMIT N"]
        CosineQuery --> PGInsert
        CosineQuery --> Results[Return Ranked PostSummaries / RAG Context]
    end
```

**Why `pgvector` over dedicated Vector DBs?**
1. **Transactional Integrity**: Embeddings share the same database as posts, eliminating cross-service sync failures.
2. **Hybrid Queries**: Relational filters (`status = 'PUBLISHED'`, `source_type`) combine with HNSW vector similarity in a single query plan.
3. **Operational Simplicity**: Single backup/restore, single connection pool, zero extra infrastructure cost.

---

### 4.5 Real-Time Chat & WebSocket Architecture (`ChatModule`)

Real-time messaging supports both **1-on-1 Direct Messages** and **Trip Group Chats** through a single unified data model and Socket.IO namespace (`/chat`).

```mermaid
sequenceDiagram
    autonumber
    participant ClientA as Client A (Web / Mobile)
    participant API as NestJS ChatGateway (/chat)
    participant DB as PostgreSQL
    participant ClientB as Client B (Web / Mobile)

    Note over ClientA,API: Socket.IO Handshake Middleware (afterInit)
    ClientA->>API: Connect (auth: { token: JWT })
    API->>API: Verify JWT, load User, validate Origin
    API->>API: Set socket.data.user & join user:<A>
    API-->>ClientA: emit 'connect' (auth & personal room guaranteed ready)
    ClientA->>API: conversation:join { conversationId } (with ack)
    API->>DB: Verify ConversationParticipant membership
    API->>API: Join conv:<conversationId>
    API-->>ClientA: ack { ok: true }

    Note over ClientA,ClientB: Live Message Flow (Dual-Room Fan-Out)
    ClientA->>API: message:send { conversationId, body }
    API->>DB: $transaction: create Message, update lastMessageAt & sender lastReadAt
    API-->>ClientA: ack { ok: true, data: message }
    API->>ClientB: emit 'message:new' to conv:<id> + user:<participantId> (deduped)
    API->>ClientB: emit 'conversation:updated' to user:<participantId>

    Note over ClientA,ClientB: Typing & Read Receipts
    ClientA->>API: typing:start / typing:stop
    API->>ClientB: emit 'user:typing' to conv:<id>
    ClientB->>API: message:read { conversationId, upToCreatedAt }
    API->>DB: Update participant.lastReadAt
    API->>ClientA: emit 'conversation:read' to conv:<id>
```

Key reliability & security decisions:
- **Handshake Auth Middleware (`afterInit` → `server.use`)**: Avoids the classic NestJS async `handleConnection` race condition where the client receives `'connect'` and emits `conversation:join` before `client.data.user` is populated.
- **Dual-Room Fan-Out**: `emitNewMessage` emits `message:new` to both `conv:<id>` and every participant's personal `user:<id>` room (Socket.IO automatically deduplicates sockets belonging to both rooms). Clients also deduplicate incoming `lastMessage` payloads from `conversation:updated` by message `id`.
- **Dynamic JWT Refresh on Reconnect**:
  - **Web**: Uses a `GET /api/chat-token` Next.js route handler (`Cache-Control: no-store`) that returns *only* the short-lived `accessToken` (never the refresh token) from the `httpOnly` cookie session, re-invoked inside Socket.IO's dynamic `auth: (cb) => ...` callback on every connect/reconnect.
  - **Mobile**: Decodes JWT `exp` locally inside `chat-socket.ts` and calls `/auth/refresh` before connecting/reconnecting whenever the access token is within 30 seconds of expiry.
- **Reconnect Re-Sync & REST Fallback**: Both Web and Mobile check `conversation:join` acknowledgments (retrying if needed), re-fetch latest messages on reconnect, and fall back to REST (`POST /api/v1/chat/conversations/:id/messages`) if the socket is temporarily disconnected.
- **Duplicate-Proof DMs & Synced Trip Chats**:
  - Direct conversations compute a deterministic sorted `directKey` (`"userA:userB"`) with a `@unique` constraint.
  - Trip conversations (`tripId @unique`) automatically upsert the trip owner and all current `TripCollaborator` members whenever opened.

---

### 4.6 Real-Time Notification Alerts

Both clients mount a global `ChatNotifier` component subscribed to the authenticated user's personal Socket.IO room so alerts fire anywhere in the app:

| Capability | Web (`apps/web`) | Mobile (`apps/mobile`) |
| :--- | :--- | :--- |
| **In-App Alert UI** | Floating top-right toast stack (max 3, 6s auto-dismiss, `Open chat →` link) | Spring-animated top slide-down banner (respects safe-area insets, 5s auto-dismiss, tap to open thread) |
| **Sound / Native Alert** | Subtle Web Audio API chime + Browser Desktop `Notification` when `document.hidden` (opt-in bell toggle) | In-app banner (OS-level background push via `expo-notifications` planned on roadmap) |
| **Smart Suppression** | Skips own messages and messages in the actively open conversation (unless tab is hidden) | Skips own messages and messages when already on `/chat/<conversationId>` |
| **Live Unread Badge** | `tc_chat_unread_changed` custom window event updates `AppShell` sidebar badge | `unread-events.ts` pub/sub updates `Chats` bottom-tab badge immediately |

---

## 5. Data Architecture & Entity Relationship Diagram

The database uses PostgreSQL 16 with relational integrity, foreign key cascades, unique constraints, and targeted composite/HNSW indexes.

```mermaid
erDiagram
    User ||--o{ OAuthAccount : has
    User ||--o{ RefreshToken : owns
    User ||--o{ Trip : owns
    User ||--o{ TripCollaborator : collaborates
    User ||--o{ Post : authors
    User ||--o{ Comment : writes
    User ||--o{ Like : gives
    User ||--o{ Follow : follows
    User ||--o{ ConversationParticipant : joins
    User ||--o{ Message : sends

    Trip ||--o{ ItineraryDay : contains
    Trip ||--o{ TripCollaborator : shares
    Trip ||--o| Conversation : hosts
    ItineraryDay ||--o{ Activity : schedules

    Post ||--o{ Comment : receives
    Post ||--o{ Like : receives
    Post ||--o{ ContentEmbedding : indexed_by

    Conversation ||--o{ ConversationParticipant : includes
    Conversation ||--o{ Message : contains

    User {
        string id PK
        string email UK
        string name
        string image
        string passwordHash
        string bio
        string homeLocation
        datetime createdAt
    }

    Trip {
        string id PK
        string ownerId FK
        string title
        string destination
        datetime startDate
        datetime endDate
        enum budgetLevel
        string_array interests
        enum visibility
        string sourceTripId
    }

    ItineraryDay {
        string id PK
        string tripId FK
        int dayNumber
        datetime date
        string summary
    }

    Activity {
        string id PK
        string dayId FK
        int order
        enum timeSlot
        string title
        string locationName
        float lat
        float lng
        int estimatedCost
    }

    Post {
        string id PK
        string authorId FK
        string title
        string slug UK
        json contentJson
        string coverImage
        string_array tags
        enum status
        datetime publishedAt
    }

    Conversation {
        string id PK
        enum type "DIRECT | TRIP"
        string title
        string tripId FK "unique, nullable"
        string directKey UK "sorted userA:userB"
        datetime lastMessageAt
        datetime createdAt
        datetime updatedAt
    }

    ConversationParticipant {
        string conversationId PK, FK
        string userId PK, FK
        datetime lastReadAt
        datetime joinedAt
    }

    Message {
        string id PK
        string conversationId FK
        string senderId FK
        string body
        datetime createdAt
        datetime updatedAt
        datetime deletedAt
    }

    ContentEmbedding {
        string id PK
        string sourceId FK
        string sourceType
        int chunkIndex
        string content
        vector_768 embedding
    }

    AiCache {
        string key PK
        json response
        datetime expiresAt
    }
```

---

## 6. Client Architecture (`apps/web` & `apps/mobile`)

### 6.1 Web: Server Components vs. Client Components (`apps/web`)
- **Server Components (RSC)**: Used for data fetching (`/dashboard`, `/trips`, `/posts`, `/discover`, `/messages`). Fetches directly from the internal API with cookie forwarding, eliminating initial loading spinners and providing SEO-ready HTML.
- **Server Actions & Route Handlers**: Used for mutations (`loginAction`, `registerAction`, `logoutAction`, chat actions) and secure browser bridges (`GET /api/chat-token`). Session cookies use `httpOnly` and `sameSite: 'lax'`.
- **Client Components**: Isolated to interactive UI widgets:
  - `AppShell`: Persistent collapsible navigation with live unread badge and zero hydration mismatch via `useSyncExternalStore`.
  - `UserNav`: Floating profile popover with keyboard traps and click-outside dismissal.
  - `ItineraryEditor`: Slot-based day planner with AI day refinement.
  - `ChatWorkspace`: Responsive split-pane real-time chat client with Socket.IO, typing indicators, read receipts, and opt-in Desktop Alerts.
  - `ChatNotifier`: App-wide toast + Web Audio chime + Desktop Notification listener.

### 6.2 Web Hydration & External Store Architecture
To support persistent client state (e.g., sidebar collapsed state in `localStorage` and `Notification.permission`) without causing React SSR hydration mismatches, the app uses `useSyncExternalStore`:
- **Server Snapshot**: Returns deterministic defaults (`false` / `'unsupported'`).
- **Client Snapshot**: Reads `localStorage` or `Notification.permission`.
- **Sync**: Updates atomically after hydration without triggering React 19's `react-hooks/set-state-in-effect` rule.

### 6.3 Mobile Architecture (`apps/mobile`)
- **Framework**: Expo SDK 58, React Native 0.88, React 19.3, and file-based routing via `expo-router` (`src/app/`).
- **Monorepo Resolution**: `metro.config.js` watches the monorepo root, resolves from both `apps/mobile/node_modules` and root `node_modules`, and enables `unstable_enableSymlinks` for `pnpm` workspaces.
- **Route Structure**:
  - `(auth)/`: `sign-in`, `sign-up`, and `auth/callback` (handles `travelcompanion://auth/callback?code=...`).
  - `(tabs)/`: Home Dashboard, My Trips, Discover (accessible signed out), Chats (with live unread badge), and Profile.
  - Stack screens: `trips/new` (AI generator), `trips/[id]` (itinerary editor + Trip Chat launcher), `blog/[slug]` (markdown story reader + like + linked trip), and `chat/[id]` (real-time thread).
- **Security & Networking**: Tokens live in `expo-secure-store` (iOS Keychain / Android Keystore) with automatic single-flight 401 refresh rotation and a 12s `AbortController` timeout inside `api-client.ts`, dynamic token resolution inside `chat-socket.ts`, and platform-aware base URL defaults (`127.0.0.1:3001` on Android emulator via `scripts/adb-reverse.mjs`, `localhost:3001` on iOS simulator, `EXPO_PUBLIC_API_URL` for physical devices/production, plus `EXPO_PUBLIC_USE_RN_FETCH=1` in `.env` for Android Expo Go SDK 58 stability).
- **Global Alerts**: `ChatNotifier` renders inside `RootLayout` using `Animated` native-driver transitions and safe-area insets.

---

## 7. Security, Resilience & Scalability Patterns

| Category | Implementation Strategy |
| :--- | :--- |
| **Password Security** | `argon2id` (memory-hard, resistant to GPU/ASIC cracking) with constant-time verification. |
| **Session Security** | Short-lived Access JWTs (15 min) + Long-lived Refresh Tokens (30 days) stored as SHA-256 hashes in DB with rotation. |
| **OAuth Token Safety** | Single-use `OAuthCode` (60s TTL) for both Web and Mobile deep links; redirect targets strictly allowlisted via env config. |
| **WebSocket Security** | JWT authentication + origin enforcement in Socket.IO `server.use()` middleware; per-event membership checks (`assertParticipant`). |
| **Cookie-to-Socket Bridge** | `GET /api/chat-token` returns only the short-lived `accessToken` (`Cache-Control: no-store`); refresh token remains `httpOnly`. |
| **API Boundary Validation** | Strict `ZodValidationPipe` stripping extraneous properties and rejecting invalid payloads. |
| **AI Abuse Prevention** | Rate limiting + SHA-256 prompt hashing for cache deduplication. |
| **Horizontal Scaling Path** | Stateless REST tier; add `@socket.io/redis-adapter` + Redis pub/sub when scaling `ChatGateway` across multiple API replicas. |

---

## 8. Senior Full Stack Interview Deep Dives

### Question 1: How do you handle schema evolution and contract synchronization across Web, Mobile, and API?
> **Answer**: By maintaining a shared `@travel-companion/contracts` workspace package compiled to both ESM and CJS via `tsup`, NestJS, Next.js, and Expo/Metro all import the exact same Zod schemas and Socket.IO event definitions (`CHAT_EVENTS`). Any breaking field change surfaces immediately as a TypeScript error across all three clients and the API before runtime.

### Question 2: Why choose `pgvector` inside PostgreSQL instead of a specialized vector database like Pinecone?
> **Answer**: At our scale, a dedicated vector database introduces extra network latency, cost, and dual-write consistency problems. With `pgvector`, embeddings share the same PostgreSQL database, enabling hybrid relational + HNSW vector similarity queries in a single query plan with simpler backups and operations.

### Question 3: How does the application avoid React Hydration Mismatch with browser-only APIs?
> **Answer**: Reading `localStorage` or `Notification.permission` during initial render breaks SSR hydration. Using React's `useSyncExternalStore` with deterministic `getServerSnapshot` values guarantees server and initial client markup match 100%, followed by an atomic client update subscribed to custom window events.

### Question 4: How is the AI layer architected to prevent API rate limits and cost spikes?
> **Answer**: A 3-layer protection model:
> 1. **Deterministic SHA-256 Prompt Caching**: Normalized inputs are hashed into `AiCache` keys so repeated queries return in < 20ms at zero token cost.
> 2. **Provider Abstraction**: Strategy pattern (`AIProvider`) decouples domain services from Gemini, enabling mock or alternate LLM providers.
> 3. **Schema-Validated Outputs**: Zod validation with a single JSON repair retry ensures predictable structured payloads.

### Question 5: How do you prevent race conditions and silent drops in NestJS Socket.IO gateways?
> **Answer**: Two classic failure modes occur: (1) authenticating inside async `OnGatewayConnection.handleConnection`, which lets the client emit `conversation:join` before `client.data.user` is set, and (2) reconnecting with an expired short-lived JWT. We solved both by moving JWT verification and `user:<id>` room joining into Socket.IO `server.use()` middleware (`afterInit`), using dynamic `auth: (cb) => ...` token refresh callbacks on both web and mobile, checking join acknowledgments with retry, dual-room broadcasting (`conv:<id>` + `user:<id>`), and re-syncing message history on reconnect.

### Question 6: How do you authenticate WebSockets safely when the web app stores JWTs in `httpOnly` cookies?
> **Answer**: Browser JavaScript cannot read `httpOnly` cookies directly. Rather than downgrading refresh tokens into `localStorage`, we expose a narrow `GET /api/chat-token` endpoint with `Cache-Control: no-store` that refreshes if needed server-side and returns *only* the short-lived `accessToken` + Socket.IO origin. The long-lived refresh token stays strictly `httpOnly`, while mobile reads directly from `expo-secure-store`.

---

## 9. Completed Milestones & Future Roadmap

### Recently Completed
- Cross-platform mobile app (`apps/mobile`, Expo SDK 58 / React Native 0.88) sharing `@travel-companion/contracts`.
- Real-time chat (`ChatModule`, Socket.IO `/chat`, DMs + trip group chats, typing indicators, read receipts, online presence, unread counts).
- In-app toast/banner + Web Audio chime + opt-in Desktop Notification alerts on Web and Mobile.
- Mobile Google OAuth deep-link exchange (`travelcompanion://auth/callback`) and LAN-accessible API binding.
- **Hardening & Bug Fixes**:
  - Per-user sliding-window `RateLimitService` (fixed `60_000` ms window, off-by-one, and `userId` isolation).
  - Recursive `stableNormalize` key sorting in `CacheService` + skipped caching of `GeminiProvider` fallback responses (`AI_FALLBACK_SYMBOL`).
  - Collaborator access on `PRIVATE` trips (`getTrip`, `listMyTrips`, `remixTrip`, `myRole`), `PATCH /api/v1/trips/:id` + `TripSettingsPanel` (dates/visibility/budget), and public trip read (`GET /api/v1/trips/public/:id`) so linked itineraries display on public blog posts even when signed out.
  - Fixed `markdown.tsx` paragraph split regex (`/\n{2,}/`) and added missing `name="name"` on web `profile-form.tsx`.
  - Added unit tests for `RateLimitService` and `CacheService`.

### Upcoming Roadmap
1. **Native Push Notifications**: Add `expo-notifications` + Expo Push token storage for background/locked-screen chat and invite alerts on iOS & Android.
2. **Horizontal WebSocket & Rate-Limit Scaling**: Plug in `@socket.io/redis-adapter`, Redis-backed rate limiting, and BullMQ + Redis for async embedding generation and email digests when running multiple API instances.
3. **Interactive Maps & Utilities**: Render existing `Activity.lat`/`lng` coordinates with route polylines, Open-Meteo weather overlay, `.ics` calendar export, and offline trip caching on mobile.
4. **Real-Time Itinerary Collaboration**: Extend Socket.IO or adopt Yjs CRDTs for Google Docs-style concurrent trip editing.
5. **Edge Caching**: Add CDN / stale-while-revalidate caching on public `/api/v1/discover` feeds.
