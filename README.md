# Personal OS — Multi-Account AI Command Center & Portable Orchestration Platform

[![Live App](https://img.shields.io/badge/Live-my--personal--os.cloud.run-0f766e?style=flat-square)](https://my-personal-os.cloud.run)
[![MCP Endpoint](https://img.shields.io/badge/MCP-Streamable%20HTTP%20(8%20Tools)-1d4ed8?style=flat-square)](https://my-personal-os.cloud.run/mcp)
[![Security Rules](https://img.shields.io/badge/Firestore%20Rules-4%2F5%20Audited-15803d?style=flat-square)](./firestore.rules)
[![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?style=flat-square)](./package.json)

A production-grade, real-time **Personal OS** that unifies **3 Google Workspace / Gmail accounts** (Gmail, Calendar, Meet, Drive, Tasks), proactive AI orchestration, **Google Workspace Studio / Personal Gmail Apps Script** automations, portable **Skills** (`SKILL.md` + Gemini Gems), a **Nothing Smartwatch** biometric analytics pipeline (Android Health Connect -> Google Health API v4), and a **hosted Streamable HTTP MCP server**—engineered for zero-token persistence and human-in-the-loop safety.

- **Live Dashboard:** https://my-personal-os.cloud.run
- **Hosted Streamable HTTP MCP Server:** https://my-personal-os.cloud.run/mcp
- **Engineering Deep Dive:** [ORCHESTRATION_GUIDE.md](./ORCHESTRATION_GUIDE.md)
- **Portable Antigravity Plugin Bundle:** [personal-os-plugin/](./personal-os-plugin/)

---

## System Architecture

```mermaid
flowchart TB
  subgraph Client["Browser Command Center (React 19 + TypeScript + Tailwind v4)"]
    UI["7 Modules: Command Center | 3-Account Hub | AI Assistant |\nAutomations | Skill Studio | Fitness Coach | Future Goals"]
    GSI["In-Memory GSI OAuth Token Map\n(Slots 1, 2, 3 — Never Persisted)"]
    AutoSync["Visibility-Aware Auto-Sync Pulse\n+ Meet Desktop Alerts"]
  end

  subgraph Accounts["3 Connected Google Accounts"]
    A1["Account 1: Personal\nGmail · Calendar · Meet · Drive · Tasks"]
    A2["Account 2: Work\nGmail · Calendar · Meet · Drive · Tasks"]
    A3["Account 3: Projects\nGmail · Calendar · Meet · Drive · Tasks"]
  end

  subgraph Automations["External Automation & Wearable Pipelines"]
    Flows["Google Workspace Studio Flows\n& Personal Gmail Apps Script"]
    Watch["Nothing / CMF Smartwatch\n-> Nothing X -> Android Health Connect\n-> Google Health App -> Health API v4"]
  end

  subgraph Cloud["Cloud Run (Node.js 22 + Express 5) & Firestore Enterprise"]
    API["server.js\n• Firebase ID Token Auth\n• Dual Gemini / Deterministic AI Assistant\n• Constant-Time Bearer Automation Webhook\n• Tink ECDSA P-256 Health Webhook\n• SSRF-Hardened GitHub Skill Importer\n• Streamable HTTP /mcp (8 Tools)"]
    DB["Firestore Enterprise (personal-os-db)\n6 Owner-Only Collections\n4/5 Audited Security Rules"]
  end

  subgraph Portable["Carry-Everywhere AI Ecosystem"]
    Plugin["personal-os-plugin/\nplugin.json · rules/AGENTS.md\nskills/ · mcp_config.json · stdio fallback"]
    Gemini["Shared Gemini Gem\n(Copy for Gemini -> Share to Accounts 2 & 3)"]
  end

  UI --> GSI --> A1 & A2 & A3
  UI <-->|Real-Time onSnapshot| DB
  UI -->|Bearer Firebase ID Token| API
  Flows -->|Bearer Secret POST| API
  Watch -->|Tink ECDSA P-256 Signed POST| API
  Plugin -->|Streamable HTTP JSON-RPC| API
  UI -.->|Dual Compiler: SKILL.md / Gem| Gemini
```

---

## Core Capabilities

| Module | What It Does | Key Engineering Pattern |
| :--- | :--- | :--- |
| **Command Center** | Unified real-time overview across all 3 accounts, cross-account Calendar conflict guard, reminders, readiness badge, and top Future Goals. | Firestore `onSnapshot` listeners + `Promise.allSettled` partial-failure sync. |
| **3-Account Hub** | Connects 3 independent Google/Gmail accounts simultaneously (`Personal`, `Work`, `Projects`) for Gmail, Calendar, Meet, Drive, and Tasks. | Strictly in-memory `Map<1\|2\|3, Token>` (never saved to `localStorage` or DB) + least-privilege scopes. |
| **AI Assistant** | Cross-account daily briefings, uninterrupted free-slot finder across all 3 calendars, priority inbox triage, and 1-click **Gmail Draft** creation (`gmail.compose`) with human confirmation. | Dual-mode orchestrator (`@google/genai` structured JSON when `GEMINI_API_KEY` is present, deterministic engine on $0 Starter Tier) + `ConfirmActionModal`. |
| **Automations Hub** | Ready-to-run blueprints for **Google Workspace Studio** (Business/Enterprise), **Tasks in Gemini**, and a generated **$0 Personal Gmail Apps Script** + universal webhook log. | Fail-closed constant-time `Authorization: Bearer` (`PERSONAL_OS_WEBHOOK_SECRET`) inbound event webhook + live simulator. |
| **Skill Studio** | Build, import (file, paste, or SSRF-hardened GitHub URL), validate, and export portable skills as both open-standard `SKILL.md` and frontmatter-free **Gemini Gem** instructions. | Decoupled 3-layer portability: Skill Logic vs. Isolated OAuth vs. Hosted HTTPS MCP. |
| **Fitness Coach** | 7/30-day rolling biometric trend charts (accessible inline SVG + semantic `<table>`), half-window deltas, RHR/sleep recovery alerts, CSV/JSON Watch importer, and live Tink ECDSA self-test. | Zero-dependency **Tink ECDSA P-256 (`SHA-256` DER)** raw-body verifier with 30-day key rotation auto-refresh + atomic `writeBatch` imports. |
| **Future Goals** | Long-term milestone tracker anchored to each morning's first deep-work block. | Owner-only Firestore persistence tied directly into AI Assistant & Coach prioritization. |

---

## Hosted & Local MCP Server (8 Tools)

Connect any MCP-compatible host (Antigravity Desktop/Web/Mobile/CLI, IDEs, or custom agents) to **`https://my-personal-os.cloud.run/mcp`** (Streamable HTTP) or run the local stdio mirror (`node personal-os-plugin/mcp-server/index.mjs`):

1. `get_personal_os_status` — Live backend health, coach mode, and cryptographic verifier state
2. `get_daily_briefing` — Prioritized daily execution flow across all 3 accounts
3. `check_schedule_conflicts` — Exact cross-account Calendar/Meet overlap detection
4. `find_free_slots` — Merged busy-interval math returning uninterrupted focus/workout windows
5. `get_fitness_readiness` — Readiness score (0–100) and Peak / Steady / Recover training prescription
6. `get_health_connect_contract` — Nothing Watch -> Android Health Connect -> Google Health API v4 Tink webhook spec
7. `validate_skill_markdown` — YAML frontmatter + body validator for portable `SKILL.md` files
8. `get_automation_contract` — Bearer-authenticated webhook spec for Workspace Studio & Apps Script

---

## Security & Privacy Highlights

- **4/5 Audited Firestore Security Rules** ([firestore.rules](./firestore.rules)): Deny-by-default rules enforcing `ownerId == request.auth.uid`, UID-bound deterministic document IDs (`${uid}_${date}`), field whitelists, and size bounds across all 6 collections.
- **Zero OAuth Token Persistence**: Browser multi-account GSI tokens exist only in JS heap memory for the active session.
- **Fail-Closed & Cryptographically Verified Webhooks**:
  - Google Health API v4 webhook verifies `Authorization: Bearer` via constant-time `crypto.timingSafeEqual` plus `GOOGLE-HEALTH-API-SIGNATURE` (Tink ECDSA P-256 wire format `[0x01][uint32BE keyId][DER]`) against unmodified UTF-8 body bytes, auto-refreshing Google's public keyset on 30-day key rotation.
  - Universal Automation webhook verifies `Authorization: Bearer <PERSONAL_OS_WEBHOOK_SECRET>` using constant-time `crypto.timingSafeEqual` and implements a two-step `{"type":"verification"}` handshake.
- **SSRF Protection**: Remote skill imports allowlist only `https://raw.githubusercontent.com/` and `https://github.com/.../blob/...` URLs with redirect and size caps.
- **Human-in-the-Loop Confirmation**: Every external write (Calendar event, Google Task, Gmail draft) displays account email, target, and action details in `ConfirmActionModal` before execution.

---

## Wearable & Google Health API Notice

> **Deprecation Notice:** Legacy **Google Fit APIs are deprecated**. This project exclusively uses **Android Health Connect** for on-device wearable aggregation (`Nothing X -> Health Connect`) and the **Google Health API v4** (`health.googleapis.com/v4`) for cloud access and signed webhooks.
>
> - Google Health API Overview: https://developers.google.com/health
> - Sync with Local Datastores: https://developers.google.com/health/data-management/sync/local-datastores
> - Google Health Webhooks: https://developers.google.com/health/webhooks
> - Webhook Signature Verification: https://developers.google.com/health/notifications
> - Android Health Connect: https://developer.android.com/health-and-fitness/health-connect

---

## Quick Start

### 1. Local Development
```bash
# 1. Install dependencies (Node.js 22+ or Bun 1.2+)
npm install

# 2. Configure environment variables (copy template; never commit .env)
cp .env.example .env

# 3. Run typecheck, security rules lint, automated tests, and production build
npm run typecheck
npm run lint:rules
npm test
npm run build

# 4. Run full-stack production server locally (serves built dist/ + API + /mcp)
npm start
```

### 2. Installing on Your Phone (PWA + Native Android Companion & Widget — $0)
- **Installable Phone Web App (PWA):** Open https://my-personal-os.cloud.run in Android Chrome or iOS Safari and tap **Install / Add to Home Screen**. Includes mobile bottom navigation, safe-area insets, and the **Morning Wake-Up & Affirmations Ritual** card synced in real time.
- **Native Android Companion + Home-Screen Widget (`android-companion/`):** Kotlin + Jetpack Compose + **Android Health Connect (`1.1.0`)** + **Jetpack Glance (`1.1.1`)** + **WorkManager**. Detects your Nothing Smartwatch's exact sleep `endTime` locally on-device (no Google Cloud billing needed), fires a Watch-mirrored Morning Exercise + Affirmations notification once per morning, and renders a live Home-Screen Dashboard Widget. GitHub Actions CI automatically builds and attaches `personal-os-companion-debug-apk` on every push.

### 3. Installing the Portable Antigravity Plugin
Copy or link [personal-os-plugin/](./personal-os-plugin/) into your Antigravity customization root (`.agents/plugins/personal-os/`):
```text
personal-os-plugin/
├── plugin.json               # Native Antigravity plugin manifest
├── mcp_config.json           # Hosted Streamable HTTP endpoint (/mcp)
├── rules/
│   └── AGENTS.md             # Consolidated safety, OAuth & Health API rules
├── skills/
│   └── personal-os/
│       └── SKILL.md          # Portable 3-account orchestration runbook
└── mcp-server/
    └── index.mjs             # Zero-dependency 8-tool local stdio fallback
```

### 4. Production Secrets (Optional Upgrade Beyond Starter Tier)
Everything runs for $0 on Google Cloud Starter Tier out of the box. To unlock live server-side Gemini coaching and unattended cloud webhooks on a billed GCP project, mount these via **Secret Manager**:
- `GEMINI_API_KEY` — Enables Gemini structured JSON coaching & assistant planning
- `HEALTH_WEBHOOK_BEARER_SECRET` — Enables live Google Health API v4 webhook ingestion alongside Tink ECDSA P-256 verification
- `PERSONAL_OS_WEBHOOK_SECRET` — Enables live Workspace Studio / Apps Script webhook ingestion

---

## Project Structure

```text
.
├── server.js                         # Express 5 API, Gemini/deterministic coach, Tink ECDSA & Bearer webhooks, phone-sync, /mcp
├── firestore.rules                   # 4/5 audited deny-by-default Firestore Enterprise rules
├── firebase-blueprint.json           # Canonical schema across all 6 flat collections
├── public/                           # PWA manifest.webmanifest, network-first sw.js, and 4 PNG/SVG icons
├── src/
│   ├── App.tsx                       # Unified Command Center, PWA mobile bottom nav, Auto-Sync Pulse & Firestore state
│   ├── firebase.ts                   # Named Firestore Enterprise DB initialization & structured error telemetry
│   ├── types.ts                      # Strict TypeScript interfaces across all modules
│   ├── services/
│   │   ├── googleAuth.ts             # In-memory 3-slot GSI OAuth token manager
│   │   ├── workspaceSync.ts          # Gmail, Calendar, Meet, Drive, Tasks sync + conflict & free-slot math + Gmail drafts
│   │   ├── morningRitual.ts          # Customizable Morning Wake-Up & Affirmations Ritual synced to Firestore skills
│   │   ├── skillParser.ts            # Bidirectional SKILL.md & Gemini Gem compiler
│   │   ├── automationBlueprints.ts   # Workspace Studio flows, Gemini Tasks & Personal Gmail Apps Script generator
│   │   └── healthAnalytics.ts        # 7/30-day biometric trends, rolling deltas, recovery alerts & CSV/JSON importer
│   └── components/
│       ├── MorningRitualCard.tsx     # Daily affirmations checklist, Read Aloud audio & Watch wake-up trigger preview
│       ├── AssistantHub.tsx          # Proactive AI Assistant, free-slot scheduler & 1-click Gmail draft queue
│       ├── AutomationsHub.tsx        # Workspace Studio blueprints, Apps Script exporter & webhook simulator
│       ├── FitnessCoachHub.tsx       # Accessible SVG trend charts, Watch CSV/JSON bulk importer & Tink ECDSA self-test UI
│       ├── SkillStudio.tsx           # Skill builder, GitHub/paste/file importer & multi-account Gemini/Antigravity exporter
│       ├── ConfirmActionModal.tsx    # Human-in-the-loop mutation approval dialog
│       └── GoogleAuthorizeButton.tsx # Accessible slot-aware Google Sign-In button
├── android-companion/                # Native Kotlin Android app (Health Connect 1.1.0 + WorkManager + Jetpack Glance widget)
├── personal-os-plugin/               # Distributable Antigravity plugin bundle
├── .agents/skills/                   # Workspace-level personal-os-orchestrator SKILL.md
├── tests/personal-os.test.mjs        # Zero-dependency Node test suite (crypto, MCP, PWA, Android manifest & secret hygiene)
├── .github/workflows/ci.yml          # GitHub Actions CI pipeline (Web/API/Rules + Android APK artifact build)
└── ORCHESTRATION_GUIDE.md            # Career & architecture mastery playbook
```
