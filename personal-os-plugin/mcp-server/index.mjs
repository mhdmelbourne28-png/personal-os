#!/usr/bin/env node
/**
 * Personal OS — Zero-Dependency Stdio MCP Server (JSON-RPC 2.0)
 *
 * Local stdio counterpart with full 8-tool parity alongside the hosted
 * Streamable HTTP MCP server at https://my-personal-os.cloud.run/mcp.
 *
 * Exposes 8 tools:
 *  1. get_personal_os_status
 *  2. get_daily_briefing
 *  3. check_schedule_conflicts
 *  4. find_free_slots
 *  5. get_fitness_readiness
 *  6. get_health_connect_contract
 *  7. validate_skill_markdown
 *  8. get_automation_contract
 *
 * Usage:
 *   node personal-os-plugin/mcp-server/index.mjs
 *
 * Optional env:
 *   PERSONAL_OS_API_URL=https://my-personal-os.cloud.run
 */

import readline from 'node:readline';

const API_BASE = (process.env.PERSONAL_OS_API_URL || 'https://my-personal-os.cloud.run').replace(/\/$/, '');

const TOOLS = [
  {
    name: 'get_personal_os_status',
    description:
      'Return live Personal OS status, hosted endpoints, security posture, and connected pipeline readiness.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_daily_briefing',
    description:
      'Summarize today across connected Workspace accounts, reminders, health metrics, and active goals.',
    inputSchema: {
      type: 'object',
      properties: {
        focusArea: {
          type: 'string',
          description: 'Optional filter: work, personal, fitness, or goals',
        },
        eventsCount: { type: 'number' },
        unreadEmailsCount: { type: 'number' },
        openRemindersCount: { type: 'number' },
      },
    },
  },
  {
    name: 'check_schedule_conflicts',
    description:
      'Detect overlapping Calendar or Meet events across Accounts 1, 2, and 3.',
    inputSchema: {
      type: 'object',
      properties: {
        events: {
          type: 'array',
          description: 'Array of { title, accountLabel, startIso, endIso }',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              accountLabel: { type: 'string' },
              startIso: { type: 'string' },
              endIso: { type: 'string' },
            },
            required: ['title', 'accountLabel', 'startIso', 'endIso'],
          },
        },
      },
      required: ['events'],
    },
  },
  {
    name: 'find_free_slots',
    description:
      'Merge busy Calendar/Meet intervals across all 3 accounts and return conflict-free windows for deep work or workouts.',
    inputSchema: {
      type: 'object',
      properties: {
        events: {
          type: 'array',
          description: 'Array of busy events { startIso, endIso }',
          items: {
            type: 'object',
            properties: {
              startIso: { type: 'string' },
              endIso: { type: 'string' },
            },
            required: ['startIso', 'endIso'],
          },
        },
        minDurationMinutes: { type: 'number', description: 'Minimum slot length in minutes (default 30)' },
        rangeStartIso: { type: 'string', description: 'Window start ISO timestamp' },
        rangeEndIso: { type: 'string', description: 'Window end ISO timestamp' },
      },
      required: ['events'],
    },
  },
  {
    name: 'get_fitness_readiness',
    description:
      'Calculate a daily readiness score (0-100) and workout recommendation from sleep, resting HR, energy, and meeting load.',
    inputSchema: {
      type: 'object',
      properties: {
        sleepHours: { type: 'number' },
        restingHeartRate: { type: 'number' },
        energyLevel: { type: 'number', description: '1 to 5' },
        upcomingEventsCount: { type: 'number' },
      },
      required: ['sleepHours', 'restingHeartRate'],
    },
  },
  {
    name: 'get_health_connect_contract',
    description:
      'Return the official Nothing Smartwatch -> Android Health Connect -> Google Health API v4 Tink ECDSA webhook contract.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'validate_skill_markdown',
    description:
      'Validate portable SKILL.md YAML frontmatter (name, description) and instruction body quality.',
    inputSchema: {
      type: 'object',
      properties: {
        markdown: { type: 'string', description: 'Full SKILL.md text' },
      },
      required: ['markdown'],
    },
  },
  {
    name: 'get_automation_contract',
    description:
      'Return the Bearer-authenticated webhook contract for Google Workspace Studio and Personal Gmail Apps Script flows.',
    inputSchema: { type: 'object', properties: {} },
  },
];

function detectConflicts(events = []) {
  const normalized = events
    .map((e) => ({
      ...e,
      startMs: Date.parse(e.startIso),
      endMs: Date.parse(e.endIso),
    }))
    .filter((e) => Number.isFinite(e.startMs) && Number.isFinite(e.endMs) && e.endMs > e.startMs)
    .sort((a, b) => a.startMs - b.startMs);

  const conflicts = [];
  for (let i = 0; i < normalized.length; i++) {
    for (let j = i + 1; j < normalized.length; j++) {
      const a = normalized[i];
      const b = normalized[j];
      if (b.startMs >= a.endMs) break;
      conflicts.push({
        eventA: `${a.accountLabel}: ${a.title}`,
        eventB: `${b.accountLabel}: ${b.title}`,
        overlapStart: new Date(Math.max(a.startMs, b.startMs)).toISOString(),
        overlapEnd: new Date(Math.min(a.endMs, b.endMs)).toISOString(),
      });
    }
  }
  return conflicts;
}

function findFreeSlots({
  events = [],
  rangeStartIso,
  rangeEndIso,
  minDurationMinutes,
  dayStartIso,
  dayEndIso,
  minMinutes,
}) {
  const now = Date.now();
  const startArg = rangeStartIso || dayStartIso;
  const endArg = rangeEndIso || dayEndIso;
  const windowStart =
    startArg && Number.isFinite(Date.parse(startArg))
      ? Date.parse(startArg)
      : Math.ceil((now + 15 * 60_000) / (15 * 60_000)) * (15 * 60_000);
  const windowEnd =
    endArg && Number.isFinite(Date.parse(endArg))
      ? Date.parse(endArg)
      : windowStart + 12 * 60 * 60_000;
  if (!Number.isFinite(windowStart) || !Number.isFinite(windowEnd) || windowEnd <= windowStart) {
    return [];
  }
  const minMs = Math.max(15, Number(minDurationMinutes ?? minMinutes) || 30) * 60_000;
  const busy = events
    .map((e) => ({
      startMs: Math.max(windowStart, Date.parse(e.startIso)),
      endMs: Math.min(windowEnd, Date.parse(e.endIso)),
    }))
    .filter((e) => Number.isFinite(e.startMs) && Number.isFinite(e.endMs) && e.endMs > e.startMs)
    .sort((a, b) => a.startMs - b.startMs);

  const merged = [];
  for (const interval of busy) {
    if (!merged.length || interval.startMs > merged[merged.length - 1].endMs) {
      merged.push({ ...interval });
    } else {
      merged[merged.length - 1].endMs = Math.max(merged[merged.length - 1].endMs, interval.endMs);
    }
  }

  const free = [];
  let cursor = windowStart;
  for (const block of merged) {
    if (block.startMs - cursor >= minMs) {
      free.push({
        startIso: new Date(cursor).toISOString(),
        endIso: new Date(block.startMs).toISOString(),
        durationMinutes: Math.round((block.startMs - cursor) / 60_000),
      });
    }
    cursor = Math.max(cursor, block.endMs);
  }
  if (windowEnd - cursor >= minMs) {
    free.push({
      startIso: new Date(cursor).toISOString(),
      endIso: new Date(windowEnd).toISOString(),
      durationMinutes: Math.round((windowEnd - cursor) / 60_000),
    });
  }
  return free;
}

function computeReadiness({
  sleepHours = 7,
  restingHeartRate = 62,
  energyLevel = 3,
  upcomingEventsCount = 0,
}) {
  let score = 50;
  score += (sleepHours - 6.5) * 14;
  score += (65 - restingHeartRate) * 1.1;
  score += (energyLevel - 3) * 8;
  score -= Math.max(0, upcomingEventsCount - 4) * 3;
  const readinessScore = Math.round(Math.max(20, Math.min(98, score)));
  const band = readinessScore >= 75 ? 'peak' : readinessScore >= 52 ? 'steady' : 'recover';
  const workout =
    band === 'peak'
      ? 'Progressive Strength + Short Intervals (50 min, RPE 7-8)'
      : band === 'steady'
        ? 'Zone 2 Aerobic Base + Mobility (35-40 min, RPE 5-6)'
        : 'Recovery Walk + Breathwork & Stretching (25 min, RPE 2-3)';
  return { readinessScore, band, workout };
}

function validateSkillMarkdown(markdown = '') {
  const issues = [];
  const raw = String(markdown || '');
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) {
    return { valid: false, issues: ['Missing YAML frontmatter block delimited by ---'], name: null };
  }
  const frontmatter = match[1];
  const body = match[2].trim();
  const nameMatch = frontmatter.match(/^name:\s*([a-z0-9][a-z0-9-]{1,63})\s*$/m);
  const descMatch = frontmatter.match(/^description:\s*(.+)$/m);
  if (!nameMatch) issues.push('Missing or invalid kebab-case `name:` in frontmatter');
  if (!descMatch) issues.push('Missing `description:` in frontmatter');
  if (body.length < 40) issues.push('Skill instruction body is too short (< 40 characters)');
  return {
    valid: issues.length === 0,
    name: nameMatch ? nameMatch[1] : null,
    bodyLength: body.length,
    issues,
  };
}

async function fetchJsonOrFallback(path, fallback) {
  if (API_BASE && !API_BASE.includes('YOUR_CLOUD_RUN_URL')) {
    try {
      const resp = await fetch(`${API_BASE}${path}`);
      if (resp.ok) return await resp.json();
    } catch {
      // Fall through to embedded offline contract
    }
  }
  return fallback;
}

async function handleToolCall(name, args = {}) {
  switch (name) {
    case 'get_personal_os_status':
      return fetchJsonOrFallback('/api/health', {
        status: 'offline-fallback',
        mcpEndpoint: `${API_BASE}/mcp`,
        healthSignatureVerifier: 'tink_ecdsa_p256',
      });

    case 'get_daily_briefing':
      return {
        focusArea: args.focusArea || 'all',
        summary: {
          eventsCount: Number(args.eventsCount) || 0,
          unreadEmailsCount: Number(args.unreadEmailsCount) || 0,
          openRemindersCount: Number(args.openRemindersCount) || 0,
        },
        recommendedFlow: [
          '1. Check cross-account Calendar conflicts and free focus slots before accepting meetings.',
          '2. Protect the first 60-90 minutes for your highest-leverage Future Goal.',
          '3. Batch high-priority email triage and Gmail drafts across all 3 accounts midday.',
          '4. Match workout intensity to 7/30-day sleep, RHR baseline, and meeting load.',
        ],
        backendConfigured: Boolean(API_BASE && !API_BASE.includes('YOUR_CLOUD_RUN_URL')),
      };

    case 'check_schedule_conflicts': {
      const conflicts = detectConflicts(args.events || []);
      return { conflictCount: conflicts.length, conflicts };
    }

    case 'find_free_slots': {
      const freeSlots = findFreeSlots(args);
      return { freeSlotCount: freeSlots.length, freeSlots };
    }

    case 'get_fitness_readiness':
      return computeReadiness(args);

    case 'get_health_connect_contract':
      return fetchJsonOrFallback('/api/integrations/health-connect/contract', {
        pipeline: [
          'Nothing Smartwatch / CMF Watch',
          'Nothing X App (enable Health Connect)',
          'Android Health Connect (on-device hub)',
          'Google Health Mobile App (~15 min background sync)',
          'Google Health API v4 (health.googleapis.com/v4)',
          'Signed Webhook (Tink ECDSA P-256) -> Personal OS Backend -> Firestore healthLogs',
        ],
        signatureHeader: 'GOOGLE-HEALTH-API-SIGNATURE',
        signatureVerificationImplemented: true,
        tinkAlgorithm: 'ECDSA_P256_SHA256_DER',
        deprecationNotice:
          'Google Fit APIs are deprecated. Use Android Health Connect + Google Health API v4.',
        docs: [
          'https://developers.google.com/health',
          'https://developers.google.com/health/webhooks',
          'https://developers.google.com/health/notifications',
          'https://developer.android.com/health-and-fitness/health-connect',
        ],
      });

    case 'validate_skill_markdown':
      return validateSkillMarkdown(args.markdown);

    case 'get_automation_contract':
      return fetchJsonOrFallback('/api/integrations/events/contract', {
        webhookEndpoint: `${API_BASE}/api/integrations/events/webhook`,
        verificationHandshake:
          'Authorized POST {"type":"verification"} returns 200 OK; unauthorized returns 401 Unauthorized.',
        authHeader: 'Authorization: Bearer <PERSONAL_OS_WEBHOOK_SECRET>',
        webhookSecretConfigured: false,
        supportedSources: [
          'google_workspace_studio',
          'apps_script_gmail',
          'gemini_task',
          'android_tasker_or_nothing_os',
          'n8n_make_zapier',
          'smart_home_iot',
        ],
      });

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

function send(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });

rl.on('line', async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req;
  try {
    req = JSON.parse(trimmed);
  } catch {
    return;
  }

  const { id, method, params } = req;
  try {
    if (method === 'initialize') {
      send({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'personal-os-mcp', version: '1.4.0' },
        },
      });
    } else if (method === 'notifications/initialized') {
      // No response required for notifications
    } else if (method === 'tools/list') {
      send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    } else if (method === 'tools/call') {
      const data = await handleToolCall(params?.name, params?.arguments || {});
      send({
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] },
      });
    } else if (id !== undefined) {
      send({
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      });
    }
  } catch (err) {
    if (id !== undefined) {
      send({
        jsonrpc: '2.0',
        id,
        error: { code: -32000, message: err instanceof Error ? err.message : String(err) },
      });
    }
  }
});
