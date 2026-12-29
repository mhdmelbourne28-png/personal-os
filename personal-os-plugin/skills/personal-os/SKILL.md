---
name: personal-os
description: >-
  Portable Personal OS skill for coordinating 3 Google Workspace accounts,
  schedule conflict and free-slot checks, Gmail draft triage, Workspace Studio /
  Apps Script automations, 7/30-day biometric fitness coaching, and long-term
  goal execution from any Antigravity surface (Desktop, Mobile, CLI, Remote).
---

# Personal OS (Portable Plugin Edition)

Follow this orchestration loop whenever asked to plan the day, triage emails,
find free focus blocks, check meetings, design automations, coach fitness, or
review future goals across all 3 Google accounts (`Personal`, `Work`, `Projects`):

## 1. Remote & Local MCP Tools (`https://my-personal-os.cloud.run/mcp`)
Use the bundled `personal-os` MCP server (8 tools) whenever available:
- `get_personal_os_status` — verify live backend health, coach mode, and signature verifier status.
- `get_daily_briefing` — generate a prioritized cross-account daily plan.
- `check_schedule_conflicts` — detect overlapping Calendar/Meet blocks across Accounts 1, 2, and 3.
- `find_free_slots` — compute open focus or workout windows across all 3 calendars combined.
- `get_fitness_readiness` — score daily readiness (0–100) and prescribe Peak/Steady/Recover workouts.
- `get_health_connect_contract` — inspect the Nothing Smartwatch -> Android Health Connect -> Google Health API v4 Tink ECDSA webhook contract.
- `validate_skill_markdown` — lint portable `SKILL.md` frontmatter and body quality.
- `get_automation_contract` — inspect the Bearer-authenticated webhook contract for Google Workspace Studio and Personal Gmail Apps Script flows.

## 2. Daily Execution Loop
1. **Multi-Account Triage**: Group Gmail, Calendar, Meet, Drive, and Tasks by exact account slot and email address. Surface only items needing a decision, reply, or preparation.
2. **Conflict & Free-Slot Guard**: Run cross-account conflict checks before proposing any meeting or workout block; use `find_free_slots` to protect uninterrupted 60–90 min deep-work windows.
3. **Biometric-Aware Coaching**: Factor in 7/30-day sleep duration, resting heart rate trends, recovery alerts, steps, and meeting load (via Android Health Connect -> Google Health API v4 or Watch CSV/JSON import—never deprecated Google Fit).
4. **Goal-First Focus**: Anchor the top morning block to an active Future Goal's `nextAction`.
5. **Confirm All External Mutations**: Prefer Gmail drafts over direct sends, and always confirm the exact target account, title/recipient, and item count before mutating Calendar, Gmail, Drive, or Tasks.
