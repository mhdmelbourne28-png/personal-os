# Personal OS — Career & Orchestration Mastery Guide

Welcome to your **Personal OS**. This guide explains **how every layer works under the hood** across Phases 1 through 4D so you can architect, debug, secure, and showcase multi-account AI orchestration systems professionally.

- **Custom Live URL:** https://my-personal-os.cloud.run
- **Hosted HTTPS MCP Endpoint:** https://my-personal-os.cloud.run/mcp
- **Google Health v4 Webhook Endpoint:** https://my-personal-os.cloud.run/api/integrations/health-connect/webhook
- **Universal Automation Webhook Endpoint:** https://my-personal-os.cloud.run/api/integrations/events/webhook

---

## 1. End-to-End Architecture

```mermaid
flowchart TB
  subgraph User["You (Desktop / Mobile / Watch)"]
    Browser["Web Command Center (my-personal-os.cloud.run)\n7 Views + Visibility-Aware Auto-Sync + Meet Alerts"]
    Watch["Nothing / CMF Smartwatch"]
  end

  subgraph AuthLayer["Identity & Least-Privilege Auth"]
    FBAuth["Firebase Auth (Google Sign-In)"]
    GSI["Client-Side GSI (In-Memory Token Map: Slots 1, 2, 3)"]
  end

  subgraph GoogleEcosystem["3 Connected Google Workspace Accounts"]
    Acc1["Account 1: Personal\n(Gmail, Calendar, Meet, Drive, Tasks)"]
    Acc2["Account 2: Work\n(Gmail, Calendar, Meet, Drive, Tasks)"]
    Acc3["Account 3: Projects\n(Gmail, Calendar, Meet, Drive, Tasks)"]
  end

  subgraph AutomationLayer["Event-Driven Automations (Phase 4B)"]
    Studio["Google Workspace Studio Flows\n(Business/Enterprise)"]
    AppsScript["$0 Personal Gmail Apps Script\n& Tasks in Gemini"]
  end

  subgraph HealthPipeline["Wearable & Health Pipeline (Phase 3 & 4C)"]
    NothingX["Nothing X App"]
    HC["Android Health Connect\n(On-Device Hub)"]
    GHApp["Google Health Mobile App\n(~15 min sync)"]
    GHAPI["Google Health API v4\n(health.googleapis.com/v4)"]
  end

  subgraph Backend["Cloud Run + Firestore Enterprise"]
    Express["server.js (Express 5)\n• AI Assistant & Coach (/api/assistant/run, /api/coach/plan)\n• Tink ECDSA P-256 Health Webhook + Self-Test\n• Constant-Time Bearer Automation Webhook\n• SSRF-Safe Skill Fetcher + Streamable HTTP /mcp (8 Tools)"]
    DB["Firestore (personal-os-db)\n6 Real-Time Collections + 4/5 Audited Security Rules"]
  end

  subgraph PortableAI["Carry-Everywhere AI Layer (Phase 4D)"]
    Skill["SKILL.md & Personal Skill\n(Antigravity Plugins -> Skills)"]
    Gem["Shared Gemini Gem\n(Account 1 -> Shared via Drive to 2 & 3)"]
    Plugin["personal-os-plugin/\n(plugin.json + rules/AGENTS.md + 8-tool MCP)"]
  end

  Browser --> FBAuth
  Browser --> GSI
  GSI --> Acc1 & Acc2 & Acc3
  Browser <-->|onSnapshot + ownerId rules| DB
  Browser -->|Bearer ID Token| Express
  Studio & AppsScript -->|Bearer Secret POST| Express
  Watch --> NothingX --> HC --> GHApp --> GHAPI
  GHAPI -->|2-step handshake + Tink ECDSA P-256 POST| Express
  Skill --> Plugin
  Plugin -->|Streamable HTTP JSON-RPC| Express
  Skill -.->|Copy for Gemini| Gem
```

---

## 2. File-by-File Map (Learn the System to the Core)

| File | Role | Key Engineering Principle |
| :--- | :--- | :--- |
| [firebase-blueprint.json](./firebase-blueprint.json) | Canonical data schema for 6 flat collections (`workspaceAccounts`, `workspaceItems`, `reminders`, `goals`, `healthLogs`, `skills`) | Single source of truth linking UI TypeScript types and database rules |
| [firestore.rules](./firestore.rules) | Database firewall (deny by default, 4/5 audited) | Strict `ownerId == request.auth.uid`, deterministic UID-bound doc IDs, `get()` foreign-ref checks, and field-length bounds |
| [src/firebase.ts](./src/firebase.ts) | Firebase SDK initialization + structured telemetry | Targets named Firestore Enterprise DB `personal-os-db` and emits `FirestoreErrorInfo` |
| [src/services/googleAuth.ts](./src/services/googleAuth.ts) | Multi-account OAuth Token Manager | **In-memory `Map<1\|2\|3, Token>` only** — zero token persistence in storage/DB; includes `gmail.compose` for safe draft creation |
| [src/services/workspaceSync.ts](./src/services/workspaceSync.ts) | Gmail, Calendar, Meet, Drive & Tasks fetcher + conflict & free-slot engine + Gmail draft writer | Uses `Promise.allSettled` for partial-failure resilience, interval merging (`findFreeWindowsAcrossAccounts`), and silent background refresh |
| [src/components/AssistantHub.tsx](./src/components/AssistantHub.tsx) | Phase 4A Proactive AI Assistant | Generates structured cross-account plans, displays uninterrupted free windows, and queues confirmed 1-click Gmail reply drafts |
| [src/services/automationBlueprints.ts](./src/services/automationBlueprints.ts) | Phase 4B Automation Blueprint & Apps Script Generator | Distinguishes Workspace Studio (paid Workspace) vs. $0 Personal Gmail Apps Script + Gemini Tasks, emitting Bearer-authenticated webhook scripts |
| [src/components/AutomationsHub.tsx](./src/components/AutomationsHub.tsx) | Phase 4B Automations & Universal Webhook Console | Interactive disclosure blueprints, live Apps Script generator, webhook simulator, and event delivery log |
| [src/services/healthAnalytics.ts](./src/services/healthAnalytics.ts) | Phase 4C Biometric Analytics & Watch CSV/JSON Parser | Computes 7/30-day rolling averages, half-window deltas, RHR spike / consecutive short-sleep alerts, and rule-clamped bulk imports |
| [src/components/FitnessCoachHub.tsx](./src/components/FitnessCoachHub.tsx) | Phase 4C Upgraded Fitness Coach Workspace | Accessible inline SVG trend charts (`<figure>` + semantic `<table>`), Watch CSV/JSON bulk importer, and live Tink ECDSA self-test |
| [src/services/skillParser.ts](./src/services/skillParser.ts) | Portable `SKILL.md` parser/builder + Gemini Gem exporter | Compiles 1 canonical skill definition into both open-standard `SKILL.md` and frontmatter-free **Gemini Gem** instructions |
| [src/components/SkillStudio.tsx](./src/components/SkillStudio.tsx) | Build, Import & Export Skill Studio | Supports File/Paste/GitHub import, live dual-format preview (`SKILL.md` vs `Gemini Gem`), and 1-click carry-everywhere actions |
| [src/components/ConfirmActionModal.tsx](./src/components/ConfirmActionModal.tsx) | Human-in-the-loop confirmation dialog | Prevents silent AI/app mutations across Calendar, Tasks, Gmail Drafts, or Skill Library |
| [server.js](./server.js) | Cloud Run Node.js 22 / Express 5 backend | Firebase ID token auth, dual Gemini/deterministic AI Assistant & Coach, zero-dependency Tink ECDSA P-256 webhook verifier, constant-time Bearer automation webhook, SSRF-safe GitHub fetcher, and **Streamable HTTP `/mcp` (8 tools)** |
| [personal-os-plugin/](./personal-os-plugin/) | Phase 4D Distributable Antigravity Plugin | Bundles `plugin.json`, consolidated `rules/AGENTS.md`, `skills/personal-os/SKILL.md`, hosted `mcp_config.json`, and 8-tool local stdio fallback |
| [tests/personal-os.test.mjs](./tests/personal-os.test.mjs) | Phase 4D Automated Verification Suite | Zero-dependency `node:test` coverage for Tink ECDSA P-256 crypto, all 8 MCP tools (HTTP + stdio), fail-closed webhooks, and plugin/secret hygiene |

---

## 3. Troubleshooting Your 3 Gmail Connections

Your OAuth Client ID lives in your own standard GCP project. Open **3-Account Hub -> Connection Diagnostics** inside the app to copy your exact origin URL, and double-check:

1. **Authorized JavaScript origins** (in Google Auth Platform -> Clients):
   - `https://my-personal-os.cloud.run` *(mapped custom domain)*
   - `https://personal-os-1093096927518.asia-south1.run.app`
   - `https://personal-os-6h5ty2srla-el.a.run.app`
   - `http://localhost:5173` and `http://localhost:8080`
2. **Test users** (Google Auth Platform -> Audience): Add all **3 Gmail addresses** while the app is in Testing mode.
3. **Enabled APIs** (APIs & Services -> Library): Enable **Gmail API**, **Google Calendar API**, **Google Drive API**, and **Google Tasks API**.

---

## 4. Phase 4B: Automations & Universal Webhook Hub

- **Google Workspace Studio** (formerly Google Workspace Flows) enables no-code Starter -> Step -> Webhook automations on **Google Workspace Business/Enterprise** accounts.
- **Personal `@gmail.com` $0 Equivalent**: Open **Automations -> Personal Gmail Apps Script** in Personal OS to generate a ready-to-paste `Code.gs` script for `script.google.com` that watches priority labels or morning calendars and sends authenticated JSON payloads (`Authorization: Bearer <PERSONAL_OS_WEBHOOK_SECRET>`) to `POST /api/integrations/events/webhook`.
- **Fail-Closed Verification**: `server.js` validates `Authorization: Bearer <PERSONAL_OS_WEBHOOK_SECRET>` using constant-time `crypto.timingSafeEqual` and supports the `{"type":"verification"}` handshake. Until `PERSONAL_OS_WEBHOOK_SECRET` is configured, inbound external calls fail closed with HTTP `401`, while signed-in users can test end-to-end flows immediately via **Test Webhook Simulator**.

---

## 5. Phase 4C: Nothing Smartwatch & Google Health API v4 Verification

> **Important:** Legacy **Google Fit APIs are deprecated**. Use **Android Health Connect** for on-device wearable sync and the **Google Health API v4** (`health.googleapis.com/v4`) for cloud access and webhooks.

### What Is Built in `server.js` & `FitnessCoachHub.tsx`
- **Zero-Dependency Tink ECDSA P-256 Verifier**: `POST /api/integrations/health-connect/webhook` captures unmodified UTF-8 request bytes via Express's `verify` hook, decodes the Base64 `GOOGLE-HEALTH-API-SIGNATURE` wire format (`[0x01 prefix][4-byte uint32BE keyId][DER ECDSA signature]`), decodes Google's protobuf `EcdsaPublicKey` (`x` tag 3, `y` tag 4) from `https://www.gstatic.com/googlehealthapi/webhooks/webhooks_public_keyset.json` (6-hour cache + automatic forced refresh on unknown `keyId` for Google's 30-day rotation), and verifies the signature via Node's native `crypto.verify('sha256', ...)`.
- **Live Cryptographic Self-Test**: Authenticated endpoint `POST /api/integrations/health-connect/verify-selftest` generates an ephemeral P-256 keypair, encodes a Tink keyset + signed wire envelope, proves an authentic payload verifies, and proves a 1-byte tampered payload is rejected—accessible directly via **Fitness Coach -> Run ECDSA Self-Test**.
- **Watch CSV/JSON Bulk Import & 7/30-Day Trends**: Import up to 30 days of Nothing Watch / Health Connect CSV or JSON rows atomically (`writeBatch` with deterministic `${uid}_${YYYY-MM-DD}` IDs) to light up 7/30-day SVG trend charts, rolling half-window deltas, and RHR/sleep recovery alerts.

### Turning On Real Live Webhooks & Gemini AI (Production Upgrade)
On Google Cloud **Starter Tier**, Secret Manager is locked until you upgrade billing at `https://console.cloud.google.com/welcome?project=funky-quality-k4flp&utm_source=antigravity`. Once upgraded (or on any standard GCP project):
1. Store `GEMINI_API_KEY`, `HEALTH_WEBHOOK_BEARER_SECRET`, and `PERSONAL_OS_WEBHOOK_SECRET` in **Secret Manager** and mount them via `--set-secrets` on Cloud Run.
   - `server.js` automatically switches `/api/coach/plan` and `/api/assistant/run` to **Gemini structured JSON output**.
2. Pair your Nothing Watch in **Nothing X** -> enable **Health Connect** sync -> connect Health Connect inside the **Google Health mobile app** (~15 min background sync).
3. Register your subscriber pointing to `https://my-personal-os.cloud.run/api/integrations/health-connect/webhook` with your matching `Bearer` secret.

Official documentation:
- Google Health API overview: https://developers.google.com/health
- Setup Google Cloud & OAuth: https://developers.google.com/health/setup
- Sync with local datastores: https://developers.google.com/health/data-management/sync/local-datastores
- Webhook subscriptions: https://developers.google.com/health/webhooks
- Notification payload & signature verification: https://developers.google.com/health/notifications
- Android Health Connect: https://developer.android.com/health-and-fitness/health-connect

---

## 6. Testing Your Hosted & Local MCP Servers (8 Tools)

Your hosted server is live at **`https://my-personal-os.cloud.run/mcp`**. Test it from any terminal:

```bash
curl -sS https://my-personal-os.cloud.run/mcp | jq .

curl -sS -X POST https://my-personal-os.cloud.run/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | jq '.result.tools | map(.name)'
```

Available tools (identical across both Streamable HTTP `/mcp` and `personal-os-plugin/mcp-server/index.mjs`):
1. `get_personal_os_status`
2. `get_daily_briefing`
3. `check_schedule_conflicts`
4. `find_free_slots`
5. `get_fitness_readiness`
6. `get_health_connect_contract`
7. `validate_skill_markdown`
8. `get_automation_contract`

---

## 7. Carrying & Running Skills Across All 3 Accounts (Antigravity & Gemini)

As an AI systems orchestrator, keep **three layers cleanly separated**:
1. **Skill Logic (Portable):** Stored once in your Personal OS **Skill Studio** and compiled into open-standard `SKILL.md` (Antigravity/CLI/agents) and frontmatter-free **Gemini Gem** instructions.
2. **Account Credentials (Isolated OAuth):** Never baked into a skill file. Each runtime supplies its own OAuth tokens at runtime.
3. **Shared State & Tools (Hosted HTTPS MCP):** Served from `https://my-personal-os.cloud.run/mcp` so Desktop, Web, Mobile, and Remote Agents call the exact same 8-tool contract.

### Path A — All 3 Accounts Inside One Antigravity Session
1. **Connect all Workspace plugins:** Ensure **Gmail**, **Google Calendar**, **Google Drive**, **Google Docs**, and **Google Sheets** are installed under **Plugins -> Installed**.
2. **Attach Accounts 2 & 3 inside each plugin:** Manage accounts inside each Workspace plugin to authorize your other 2 Gmail addresses via multi-account OAuth.
3. **Carry your plugin & skills everywhere:**
   - Your core `personal-os-orchestrator` skill is saved to your Antigravity account (`Plugins -> Skills`) and synced to Phase 4D parity.
   - Install [personal-os-plugin/](./personal-os-plugin/) under `.agents/plugins/personal-os/` in any project to inherit consolidated `rules/AGENTS.md`, `skills/personal-os/SKILL.md`, and `mcp_config.json` automatically.

### Path B — Carry 1 Skill Across All 3 Accounts in Gemini
1. Open **Skill Studio** at `https://my-personal-os.cloud.run` and click **Copy for Gemini** on any skill.
2. Sign into **Gemini** with **Account 1** -> open **Gem Manager -> New Gem** -> paste the instructions and enable **Google Workspace** apps (`@Gmail`, `@Google Calendar`, `@Google Drive`, `@Google Tasks`).
3. Click **Share** on that Gem (powered by Google Drive sharing) and share it with **Account 2** and **Account 3**.

---

## 8. Phase 4D: Portfolio CI/CD & Quality Gates

Every push or pull request runs [.github/workflows/ci.yml](./.github/workflows/ci.yml):
1. `npm run typecheck` — Strict TypeScript verification (`tsc --noEmit`)
2. `npm run lint:rules` — Firebase Security Rules static lint (`eslint firestore.rules`)
3. `node --check server.js` & `node --check personal-os-plugin/mcp-server/index.mjs` — Server & MCP syntax verification
4. `npm test` — Runs [tests/personal-os.test.mjs](./tests/personal-os.test.mjs) (Tink ECDSA P-256 valid + tamper tests, live HTTP `/mcp` + stdio MCP 8-tool parity tests, fail-closed `401` webhook checks, plugin manifest + `AGENTS.md` size-cap validation, and secret hygiene scan)
5. `npm run build` — Production Vite bundle build
