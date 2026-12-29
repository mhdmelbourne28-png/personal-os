---
description: Consolidated safety, multi-account OAuth, automation webhook, and Google Health API guardrails for Personal OS orchestration.
---

# Personal OS Orchestrator Rules

Apply these guardrails whenever orchestrating Personal OS across Desktop, Web, Mobile, or Remote sessions:

## 1. Multi-Account Safety & Human-in-the-Loop Mutations
- **Label every item with its account slot and email**: When summarizing Gmail, Calendar, Meet, Drive, or Tasks across Accounts 1 (`Personal`), 2 (`Work`), and 3 (`Projects`), always attribute every item to its exact account email so the user never acts on the wrong inbox or calendar.
- **Confirm every external mutation**: Require explicit user confirmation naming the target account email, action type, title/recipient, and affected count before creating Calendar events, creating Tasks, moving Drive files, sending emails, or deleting records.
- **Prefer drafts over direct sends**: Use Gmail drafts (`gmail.compose`) and let the user review and click Send rather than sending outbound emails autonomously.
- **Respect least-privilege OAuth scopes**: Request `.readonly` scopes for triage, search, and conflict analysis; only use write scopes (`gmail.compose`, `calendar.events`, `tasks`) for explicitly confirmed actions.

## 2. Zero Secret & Token Persistence
- **Never store OAuth tokens on disk or in Firestore**: Browser multi-account GSI tokens live exclusively in memory (`Map<1|2|3, Token>`). Never write access tokens, refresh tokens, client secrets, API keys, or webhook secrets into Firestore, `localStorage`, git commits, or chat transcripts.
- **Fail closed on inbound webhooks**: Both `/api/integrations/events/webhook` (constant-time `Authorization: Bearer` secret) and `/api/integrations/health-connect/webhook` (constant-time `Authorization: Bearer` secret + Tink ECDSA P-256 `GOOGLE-HEALTH-API-SIGNATURE`) must reject unauthenticated or invalidly signed requests with HTTP `401`.
- **Keep Firestore rules strict**: Maintain deny-by-default ownership checks (`ownerId == request.auth.uid`), deterministic UID-scoped IDs where applicable, and bounded field validation across all 6 collections (`workspaceAccounts`, `workspaceItems`, `reminders`, `goals`, `healthLogs`, `skills`).

## 3. Wearable & Google Health API Standard
- **Never target deprecated Google Fit APIs**: Legacy Google Fit APIs are deprecated. Always route Nothing Smartwatch / CMF Watch metrics through **Nothing X -> Android Health Connect -> Google Health Mobile App -> Google Health API v4 (`health.googleapis.com/v4`)** or validated CSV/JSON watch exports.
- **Verify raw webhook bytes**: Verify `GOOGLE-HEALTH-API-SIGNATURE` against the unmodified UTF-8 request body using Tink ECDSA P-256 (`SHA-256` DER) and Google's auto-rotating public keyset (`https://www.gstatic.com/googlehealthapi/webhooks/webhooks_public_keyset.json`).
- **Cite canonical docs**: Reference https://developers.google.com/health and https://developer.android.com/health-and-fitness/health-connect when advising on wearable sync or Health API integration.

## 4. Portable Skills & Automations Architecture
- **Keep 3 layers decoupled**: (1) Portable Skill Logic (`SKILL.md` + Gemini Gem instructions), (2) Isolated Runtime OAuth Credentials, and (3) Hosted Streamable HTTP MCP Tools (`https://my-personal-os.cloud.run/mcp`).
- **Plan-aware automation routing**: Use **Google Workspace Studio** for Business/Enterprise accounts and **Google Apps Script + Tasks in Gemini** for $0 personal `@gmail.com` automation, funneling events into the same `/api/integrations/events/webhook` contract.
