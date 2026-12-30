import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const EXPECTED_MCP_TOOLS = [
  'get_personal_os_status',
  'get_daily_briefing',
  'check_schedule_conflicts',
  'find_free_slots',
  'get_fitness_readiness',
  'get_health_connect_contract',
  'validate_skill_markdown',
  'get_automation_contract',
];

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

async function startServerProcess(envOverrides = {}) {
  const port = await getFreePort();
  const child = spawn(process.execPath, [path.join(ROOT, 'server.js')], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      ...envOverrides,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const baseUrl = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 8000;
  let lastError = null;

  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`server.js exited prematurely with code ${child.exitCode}`);
    }
    try {
      const resp = await fetch(`${baseUrl}/api/health`);
      if (resp.ok) {
        return {
          baseUrl,
          stop: () =>
            new Promise((resolve) => {
              if (child.exitCode !== null) return resolve();
              child.once('exit', () => resolve());
              child.kill('SIGTERM');
              setTimeout(() => {
                if (child.exitCode === null) child.kill('SIGKILL');
                resolve();
              }, 2000).unref();
            }),
        };
      }
    } catch (err) {
      lastError = err;
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  child.kill('SIGKILL');
  throw new Error(`Timed out waiting for server.js: ${lastError}`);
}

test('HTTP server: health, contracts, fail-closed auth, webhook handshakes, and 8-tool /mcp parity', async () => {
  const healthSecret = 'unit-test-health-secret-32chars!!';
  const automationSecret = 'unit-test-auto-secret-32chars!!';
  const srv = await startServerProcess({
    HEALTH_WEBHOOK_BEARER_SECRET: healthSecret,
    PERSONAL_OS_WEBHOOK_SECRET: automationSecret,
  });

  try {
    // 1. Health endpoint
    const healthRes = await fetch(`${srv.baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.status, 'ok');
    assert.equal(health.healthSignatureVerifier, 'tink_ecdsa_p256');
    assert.equal(health.webhookConfigured, true);

    // 2. Google Health API v4 contract & deprecation notice
    const contractRes = await fetch(`${srv.baseUrl}/api/integrations/health-connect/contract`);
    assert.equal(contractRes.status, 200);
    const contract = await contractRes.json();
    assert.equal(contract.signatureVerificationImplemented, true);
    assert.equal(contract.tinkAlgorithm, 'ECDSA_P256_SHA256_DER');
    assert.match(contract.deprecationNotice, /Google Fit.*deprecated/i);

    // 3. Health webhook fail-closed & handshake
    const unauthHealth = await fetch(`${srv.baseUrl}/api/integrations/health-connect/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'verification' }),
    });
    assert.equal(unauthHealth.status, 401);

    const handshakeHealth = await fetch(`${srv.baseUrl}/api/integrations/health-connect/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${healthSecret}`,
      },
      body: JSON.stringify({ type: 'verification' }),
    });
    assert.equal(handshakeHealth.status, 200);
    assert.deepEqual(await handshakeHealth.json(), { status: 'verified' });

    const missingSigHealth = await fetch(`${srv.baseUrl}/api/integrations/health-connect/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${healthSecret}`,
      },
      body: JSON.stringify([{ data: { dataType: 'steps', operation: 'UPSERT', intervals: [] } }]),
    });
    assert.equal(missingSigHealth.status, 401);

    const badSigHealth = await fetch(`${srv.baseUrl}/api/integrations/health-connect/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${healthSecret}`,
        'GOOGLE-HEALTH-API-SIGNATURE': Buffer.from('invalid-short-sig').toString('base64'),
      },
      body: JSON.stringify([{ data: { dataType: 'steps', operation: 'UPSERT', intervals: [] } }]),
    });
    assert.equal(badSigHealth.status, 401);

    // 4. Universal Automation webhook fail-closed, handshake & accepted event
    const unauthAuto = await fetch(`${srv.baseUrl}/api/integrations/events/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Blocked event' }),
    });
    assert.equal(unauthAuto.status, 401);

    const handshakeAuto = await fetch(`${srv.baseUrl}/api/integrations/events/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${automationSecret}`,
      },
      body: JSON.stringify({ type: 'verification', source: 'ci_test' }),
    });
    assert.equal(handshakeAuto.status, 200);
    assert.deepEqual(await handshakeAuto.json(), { status: 'verified' });

    const liveAuto = await fetch(`${srv.baseUrl}/api/integrations/events/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${automationSecret}`,
      },
      body: JSON.stringify({
        source: 'apps_script_gmail',
        eventType: 'email_alert',
        title: 'VIP client reply needed',
        priority: 'high',
        accountSlot: 2,
      }),
    });
    assert.equal(liveAuto.status, 200);
    const liveAutoJson = await liveAuto.json();
    assert.equal(liveAutoJson.status, 'accepted');
    assert.equal(liveAutoJson.event.accountSlot, 2);

    // 5. Protected Firebase endpoints reject unauthenticated calls
    for (const [method, protectedPath] of [
      ['POST', '/api/assistant/run'],
      ['POST', '/api/integrations/health-connect/verify-selftest'],
      ['POST', '/api/integrations/health-connect/phone-sync'],
      ['POST', '/api/integrations/events/simulate'],
      ['GET', '/api/mobile/widget-snapshot'],
      ['POST', '/api/studio/video/storyboard'],
      ['POST', '/api/studio/video/generate'],
      ['POST', '/api/studio/video/evaluate'],
      ['POST', '/api/studio/video/enhance-loop'],
      ['POST', '/api/studio/film/blueprint'],
      ['POST', '/api/studio/film/tts'],
      ['POST', '/api/studio/film/score'],
    ]) {
      const r = await fetch(`${srv.baseUrl}${protectedPath}`, {
        method,
        headers: method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
        body: method === 'POST' ? '{}' : undefined,
      });
      assert.equal(r.status, 401, `${method} ${protectedPath} must reject missing Bearer Firebase token`);
    }

    // 5b. Public Video Studio capabilities contract
    const studioCapRes = await fetch(`${srv.baseUrl}/api/studio/video/capabilities`);
    assert.equal(studioCapRes.status, 200);
    const studioCaps = await studioCapRes.json();
    assert.equal(studioCaps.nativeVideoModel, 'gemini-omni-1.2-flash');
    assert.equal(studioCaps.qualityGateAvailable, true);
    assert.equal(studioCaps.autoEnhanceLoopAvailable, true);
    assert.equal(studioCaps.googleFlowPublicApiAvailable, false);
    assert.equal(studioCaps.featuredVideoUrl, '/media/lord_shiva_teaser_30s.mp4');

    // 6. Hosted Streamable HTTP /mcp tool list + tool calls
    const listRes = await fetch(`${srv.baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
    });
    assert.equal(listRes.status, 200);
    const listJson = await listRes.json();
    const httpToolNames = listJson.result.tools.map((t) => t.name);
    assert.deepEqual(httpToolNames, EXPECTED_MCP_TOOLS);

    const conflictCall = await fetch(`${srv.baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: {
          name: 'check_schedule_conflicts',
          arguments: {
            events: [
              {
                title: 'Standup',
                accountLabel: 'Work',
                startIso: '2026-12-29T09:00:00Z',
                endIso: '2026-12-29T10:00:00Z',
              },
              {
                title: 'Dentist',
                accountLabel: 'Personal',
                startIso: '2026-12-29T09:30:00Z',
                endIso: '2026-12-29T10:30:00Z',
              },
            ],
          },
        },
      }),
    });
    const conflictData = JSON.parse((await conflictCall.json()).result.content[0].text);
    assert.equal(conflictData.conflictCount, 1);

    const freeCall = await fetch(`${srv.baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: {
          name: 'find_free_slots',
          arguments: {
            rangeStartIso: '2026-12-29T08:00:00Z',
            rangeEndIso: '2026-12-29T12:00:00Z',
            minDurationMinutes: 45,
            events: [
              { startIso: '2026-12-29T09:00:00Z', endIso: '2026-12-29T10:00:00Z' },
            ],
          },
        },
      }),
    });
    const freeData = JSON.parse((await freeCall.json()).result.content[0].text);
    assert.equal(freeData.freeSlots.length, 2);
  } finally {
    await srv.stop();
  }
});

test('Local stdio MCP server maintains exact 8-tool parity with hosted /mcp', async () => {
  const child = spawn(process.execPath, [path.join(ROOT, 'personal-os-plugin/mcp-server/index.mjs')], {
    cwd: ROOT,
    env: { ...process.env, PERSONAL_OS_API_URL: 'http://127.0.0.1:1' },
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  const responses = [];
  let buffer = '';
  child.stdout.on('data', (chunk) => {
    buffer += chunk.toString('utf8');
    let idx;
    while ((idx = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (line) responses.push(JSON.parse(line));
    }
  });

  const requests = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} },
    { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
    {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'validate_skill_markdown',
        arguments: {
          markdown:
            '---\nname: daily-briefing\ndescription: Cross-account briefing workflow\n---\n\n# Daily Briefing\nReview all three accounts, detect overlaps, and align to active goals.',
        },
      },
    },
    {
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: {
        name: 'find_free_slots',
        arguments: {
          rangeStartIso: '2026-12-29T08:00:00Z',
          rangeEndIso: '2026-12-29T12:00:00Z',
          minDurationMinutes: 45,
          events: [{ startIso: '2026-12-29T09:00:00Z', endIso: '2026-12-29T10:00:00Z' }],
        },
      },
    },
  ];
  for (const r of requests) {
    child.stdin.write(`${JSON.stringify(r)}\n`);
  }
  child.stdin.end();

  await new Promise((resolve) => child.once('exit', resolve));
  assert.equal(responses.length, 4);
  assert.equal(responses[0].result.serverInfo.name, 'personal-os-mcp');
  const stdioToolNames = responses[1].result.tools.map((t) => t.name);
  assert.deepEqual(stdioToolNames, EXPECTED_MCP_TOOLS);
  const validationPayload = JSON.parse(responses[2].result.content[0].text);
  assert.equal(validationPayload.valid, true);
  assert.equal(validationPayload.name, 'daily-briefing');
  const stdioFreePayload = JSON.parse(responses[3].result.content[0].text);
  assert.equal(stdioFreePayload.freeSlots.length, 2);
});

test('Tink ECDSA P-256 wire envelope signs valid raw payload and rejects tampered bytes', () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const rawPayload = JSON.stringify([{ data: { version: '1', dataType: 'steps', operation: 'UPSERT' } }]);
  const derSig = crypto.sign('sha256', Buffer.from(rawPayload, 'utf8'), privateKey);

  // Build Tink wire envelope: [0x01][4-byte uint32BE keyId][DER ECDSA signature]
  const keyId = 0x12345678;
  const header = Buffer.alloc(5);
  header[0] = 0x01;
  header.writeUInt32BE(keyId, 1);
  const wireSigB64 = Buffer.concat([header, derSig]).toString('base64');

  const decoded = Buffer.from(wireSigB64, 'base64');
  assert.equal(decoded[0], 0x01);
  assert.equal(decoded.readUInt32BE(1), keyId);
  const extractedDer = decoded.subarray(5);

  assert.equal(crypto.verify('sha256', Buffer.from(rawPayload, 'utf8'), publicKey, extractedDer), true);
  assert.equal(
    crypto.verify('sha256', Buffer.from(`${rawPayload} `, 'utf8'), publicKey, extractedDer),
    false,
    '1-byte whitespace tamper must fail cryptographic verification'
  );
});

test('Antigravity plugin bundle, skills, rules budget, and secret hygiene', () => {
  // Plugin manifest
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'personal-os-plugin/plugin.json'), 'utf8'));
  assert.equal(manifest.name, 'personal-os');
  assert.match(manifest.homepage, /^https:\/\//);

  // Hosted MCP config
  const mcpConfig = JSON.parse(fs.readFileSync(path.join(ROOT, 'personal-os-plugin/mcp_config.json'), 'utf8'));
  assert.match(mcpConfig.mcpServers['personal-os'].url, /^https:\/\/.+\/mcp$/);

  // Consolidated rules/AGENTS.md under 24,000-byte per-file Antigravity cap
  const agentsRulePath = path.join(ROOT, 'personal-os-plugin/rules/AGENTS.md');
  assert.equal(fs.existsSync(agentsRulePath), true);
  const agentsRuleBytes = fs.statSync(agentsRulePath).size;
  assert.ok(agentsRuleBytes > 200 && agentsRuleBytes < 24_000, `AGENTS.md size=${agentsRuleBytes}B`);

  // Both SKILL.md files have valid YAML frontmatter
  for (const rel of [
    'personal-os-plugin/skills/personal-os/SKILL.md',
    '.agents/skills/personal-os-orchestrator/SKILL.md',
  ]) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.match(content, /^---\r?\n[\s\S]*name:\s*[a-z0-9-]+[\s\S]*description:[\s\S]*\r?\n---/);
  }

  // .env.example contains zero real secrets or Google API keys
  const envExample = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8');
  assert.doesNotMatch(envExample, /AIza[0-9A-Za-z_-]{20,}/);
  assert.doesNotMatch(envExample, /GOCSPX-[0-9A-Za-z_-]+/);
  assert.match(envExample, /PERSONAL_OS_WEBHOOK_SECRET/);

  // Firestore rules enforce deny-by-default and ownerId
  const rulesText = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{[\s\S]*allow read, write: if false;/);
  assert.match(rulesText, /ownerId/);
});

test('Phase 5A PWA assets and Phase 5B Android Companion Health Connect & Glance integrity', () => {
  // Valid W3C PWA manifest & real PNG headers
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);
  for (const pngFile of ['public/icons/icon-192.png', 'public/icons/icon-512.png']) {
    const bytes = fs.readFileSync(path.join(ROOT, pngFile));
    assert.deepEqual(Array.from(bytes.subarray(0, 4)), [0x89, 0x50, 0x4e, 0x47], `${pngFile} must be PNG`);
  }
  const swText = fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf8');
  assert.match(swText, /\/api\//);
  assert.match(swText, /\/mcp/);

  // Android Companion Manifest enforces official Health Connect (zero deprecated Google Fit)
  const androidManifest = fs.readFileSync(
    path.join(ROOT, 'android-companion/app/src/main/AndroidManifest.xml'),
    'utf8'
  );
  assert.match(androidManifest, /android\.permission\.health\.READ_SLEEP/);
  assert.match(androidManifest, /android\.permission\.health\.READ_RESTING_HEART_RATE/);
  assert.match(androidManifest, /android\.permission\.health\.READ_STEPS/);
  assert.match(androidManifest, /android\.permission\.health\.READ_HEALTH_DATA_IN_BACKGROUND/);
  assert.match(androidManifest, /androidx\.health\.ACTION_SHOW_PERMISSIONS_RATIONALE/);
  assert.match(androidManifest, /android\.intent\.action\.VIEW_PERMISSION_USAGE/);
  assert.match(androidManifest, /com\.google\.android\.apps\.healthdata/);
  assert.match(androidManifest, /PersonalOsWidgetReceiver/);
  assert.doesNotMatch(androidManifest, /fitness\.googleapis\.com|com\.google\.android\.gms\.fitness/);

  // Video Studio media assets & PWA shortcuts
  const shortcutUrls = (manifest.shortcuts || []).map((s) => s.url);
  assert.ok(shortcutUrls.includes('/?tab=reminders'), 'PWA manifest must include Tasks shortcut');
  assert.ok(shortcutUrls.includes('/?tab=studio'), 'PWA manifest must include Video Studio shortcut');

  const mp4Bytes = fs.readFileSync(path.join(ROOT, 'public/media/lord_shiva_teaser_30s.mp4'));
  assert.equal(mp4Bytes.subarray(4, 8).toString('ascii'), 'ftyp', 'Teaser MP4 must have valid ISO BMFF ftyp box');
  assert.ok(mp4Bytes.length > 500_000, 'Teaser MP4 must be non-trivial video file');

  const posterBytes = fs.readFileSync(path.join(ROOT, 'public/media/lord_shiva_poster.jpg'));
  assert.deepEqual(Array.from(posterBytes.subarray(0, 2)), [0xff, 0xd8], 'Poster must be valid JPEG');
});

test('All 10 HRCM affirmations + Quick Rule 4 Tip are stored verbatim with 360-char non-truncation cap', () => {
  const clientSrc = fs.readFileSync(path.join(ROOT, 'src/services/morningRitual.ts'), 'utf8');
  const serverSrc = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');

  const expectedLines = [
    'Thank you, Universe! I am deeply grateful, happy, and energized for my strong, capable body, my steady breath, and my natural ability to move freely every single day.',
    'Thank you, Universe! I am overjoyed, proud, and deeply satisfied now that I have happily and easily achieved and effortlessly maintain my ideal body weight of 75 kgs by today, 19th May, 2027.',
    'I genuinely love exercising and moving my body through Surya Namskar & Core Strength every single day; every workout fills me with exhilaration, pride, and unstoppable momentum!',
    'Thank you, Universe! I am truly grateful and comforted by the loving, respectful bond I share with my parents, my family members, and my loyal, trustworthy friends who fill my life with joy and support.',
    'Thank you, Universe! I am deeply thrilled and fulfilled in an extraordinary, passionate, and harmonious marriage with Kinjal—we are true best friends overflowing with love, mutual respect, playful romance, and deep emotional intimacy every day.',
    'I deeply love creating dedicated, joyful quality time with Kinjal, Teertha and Jianshi every week; showing up fully present with warmth, affection, and appreciation brings me immense happiness.',
    'Thank you, Universe! I am exhilarated, proud, and deeply fulfilled now that I have happily and easily achieved my AI Automation Consultant & fully monetized YouTube Influencer by today, 31st Dec, 2028, thriving in a position that rewards my leadership and strengths.',
    'I deeply love my work and joyfully deliver 10X value in every project, conversation, and deliverable; excellence is my natural standard because I truly love what I do!',
    'Thank you, Universe! I am deeply grateful, peaceful, and joyful for all the money flowing into my life right now, for every bill I pay with ease, and for the savings, assets, and comfort I already enjoy.',
    'Thank you, Universe! I am overjoyed and celebrating complete financial and time freedom—I now happily and easily receive 200,000 AUD every month in consistent passive income from my multiple thriving income streams and investments by today, 28th March, 2032.',
  ];

  const rule4Phrase =
    'stand up in a powerful, open posture, take a couple of energizing breaths, feel genuine gratitude first, and speak all 10 aloud with high vocal energy';

  for (const line of expectedLines) {
    assert.ok(clientSrc.includes(line), `morningRitual.ts missing verbatim HRCM line: ${line.slice(0, 48)}`);
    assert.ok(serverSrc.includes(line), `server.js missing verbatim HRCM line: ${line.slice(0, 48)}`);
    assert.ok(line.length <= 360, `HRCM line exceeds 360-char cap: ${line.length}`);
  }
  assert.ok(clientSrc.includes(rule4Phrase), 'morningRitual.ts missing Quick Rule 4 Tip');
  assert.ok(serverSrc.includes(rule4Phrase), 'server.js missing Quick Rule 4 Tip');
  assert.match(clientSrc, /MAX_AFFIRMATION_LENGTH = 360/);
  assert.match(serverSrc, /MAX_SERVER_AFFIRMATION_LENGTH = 360/);
});

test('Multi-language 100% lip-sync, zero-stretch duration auto-fit, and pinned MP4 download deck', () => {
  const cinemaSrc = fs.readFileSync(path.join(ROOT, 'src/services/cinemaPipeline.ts'), 'utf8');
  const studioSrc = fs.readFileSync(path.join(ROOT, 'src/components/VideoStudioHub.tsx'), 'utf8');
  const pySrc = fs.readFileSync(path.join(ROOT, 'scripts/cinema_pipeline/produce_film.py'), 'utf8');

  // 24+ languages + Custom support
  assert.match(cinemaSrc, /hi-IN.*Hindi/);
  assert.match(cinemaSrc, /gu-IN.*Gujarati/);
  assert.match(cinemaSrc, /sa-IN.*Sanskrit/);
  assert.match(cinemaSrc, /ja-JP.*Japanese/);
  assert.match(cinemaSrc, /es-ES.*Spanish/);
  assert.match(cinemaSrc, /export function autoFitShotsTiming/);
  assert.match(cinemaSrc, /export function computeOmniSegmentsForDuration/);

  // Pinned Download Generated MP4 deck visible above stage tabs
  assert.match(studioSrc, /Download Generated MP4/);
  assert.match(studioSrc, /Download Lord Shiva HD MP4/);
  assert.match(studioSrc, /Auto-Fit All Shots \(0% Stretch\)/);
  assert.match(studioSrc, /Spoken Language \(24\+ &amp; Custom\)/);
  assert.match(studioSrc, /100% Lip-Sync Engine/);

  // Python production orchestrator supports --language, --lipsync-mode, and seamless chaining (no 15s clamp!)
  assert.match(pySrc, /--language/);
  assert.match(pySrc, /--lipsync-mode/);
  assert.match(pySrc, /def compute_omni_segments/);
});

test('Aurelia OS brand parity, Smart Daily To-Do carry-over, Android scroll-lock fix, Desktop PC app, and Android v2.1.0', () => {
  const todoSrc = fs.readFileSync(path.join(ROOT, 'src/services/dailyTodos.ts'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'src/index.css'), 'utf8');
  const swSrc = fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf8');
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/manifest.webmanifest'), 'utf8'));
  const winBat = fs.readFileSync(path.join(ROOT, 'public/downloads/Install-Aurelia-OS-Windows.bat'), 'utf8');
  const macCmd = fs.readFileSync(path.join(ROOT, 'public/downloads/Install-Aurelia-OS-Mac.command'), 'utf8');
  const electronMain = fs.readFileSync(path.join(ROOT, 'desktop-app/main.js'), 'utf8');
  const androidStrings = fs.readFileSync(
    path.join(ROOT, 'android-companion/app/src/main/res/values/strings.xml'),
    'utf8'
  );
  const androidModels = fs.readFileSync(
    path.join(ROOT, 'android-companion/app/src/main/java/run/cloud/personalos/companion/model/PersonalOsModels.kt'),
    'utf8'
  );
  const androidMain = fs.readFileSync(
    path.join(ROOT, 'android-companion/app/src/main/java/run/cloud/personalos/companion/MainActivity.kt'),
    'utf8'
  );

  // Aurelia OS brand parity across Web, PWA, Desktop & Android
  assert.equal(manifest.short_name, 'Aurelia OS');
  assert.match(indexHtml, /<title>Aurelia OS/);
  assert.match(androidStrings, /<string name="app_name">Aurelia OS<\/string>/);
  assert.match(electronMain, /Aurelia OS/);

  // Daily To-Do service
  assert.match(todoSrc, /export function partitionDailyTodos/);
  assert.match(todoSrc, /MAX_FIRESTORE_NOTES_LEN = 1000/);

  // Android scroll-lock fixes + Modern Web Guidance <dialog> overscroll containment
  assert.match(cssSrc, /background-attachment:\s*scroll;/);
  assert.match(cssSrc, /dialog:modal\s*\{\s*overscroll-behavior:\s*contain;/);
  assert.match(cssSrc, /dialog::backdrop\s*\{[\s\S]*overscroll-behavior:\s*contain;/);
  assert.match(swSrc, /aurelia-os-shell-v5/);
  assert.equal(manifest.orientation, 'any');

  // Desktop PC standalone app & 1-click launchers
  assert.match(winBat, /--app=%APP_URL%/);
  assert.match(winBat, /Aurelia OS\.lnk/);
  assert.match(macCmd, /--app="\$APP_URL"/);
  assert.match(electronMain, /CommandOrControl\+Shift\+Space/);
  assert.match(electronMain, /new Tray\(/);

  // Android parity (edge-to-edge scrollable 4-tab + 10 HRCM affirmations)
  assert.match(androidMain, /enableEdgeToEdge\(\)/);
  assert.match(androidMain, /NavigationBar\(/);
  assert.match(androidMain, /TextToSpeech/);
  assert.match(androidMain, /"Aurelia OS"/);
  assert.match(androidModels, /200,000 AUD/);
  assert.match(androidModels, /75 kgs/);
  assert.match(androidModels, /MAX_AFFIRMATION_CHARS = 360/);
});

test('Gmail true unread sync, Nothing Watch 36h stitching + Cloud Bridge (v2.2.0), and aurelia-3d-cinema-studio skill backup', () => {
  // 1. Gmail true unread count (labels/INBOX) + prioritized is:unread query + multi-account ?authuser= URL
  const syncSrc = fs.readFileSync(path.join(ROOT, 'src/services/workspaceSync.ts'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
  assert.match(syncSrc, /\/labels\/INBOX/);
  assert.match(syncSrc, /is%3Aunread/);
  assert.match(syncSrc, /authuser=\$\{encodeURIComponent\(email\)\}/);
  assert.match(syncSrc, /messagesUnread/);
  assert.match(appSrc, /Live 3-Account Gmail Inbox/);
  assert.match(appSrc, /1-Tap Reconnect/);

  // 2. Android v2.2.0 Watch 36h sleep stitching, zero fake 7.2h fallback, guaranteed fallback alert & Web Watch Cloud Bridge
  const hcSrc = fs.readFileSync(
    path.join(ROOT, 'android-companion/app/src/main/java/run/cloud/personalos/companion/health/HealthConnectManager.kt'),
    'utf8'
  );
  const modelsSrc = fs.readFileSync(
    path.join(ROOT, 'android-companion/app/src/main/java/run/cloud/personalos/companion/model/PersonalOsModels.kt'),
    'utf8'
  );
  const gradleSrc = fs.readFileSync(path.join(ROOT, 'android-companion/app/build.gradle.kts'), 'utf8');
  assert.match(hcSrc, /Duration\.ofHours\(36\)/);
  assert.match(hcSrc, /SleepSessionStitcher\.stitchLatestNight/);
  assert.doesNotMatch(hcSrc, /else \{\s*7\.2\s*\}/);
  assert.match(modelsSrc, /object WatchCloudBridge/);
  assert.match(modelsSrc, /shouldTriggerFallbackMorningRitual/);
  assert.match(gradleSrc, /versionName = "2\.2\.0"/);
  assert.match(appSrc, /function parseWatchSyncFromSearch/);
  assert.match(appSrc, /source: 'nothing_watch_health_connect'/);

  // 3. Transferable aurelia-3d-cinema-studio skill + portable backup ZIP + Cinema Studio UI download link
  const skillMd = fs.readFileSync(path.join(ROOT, 'aurelia-3d-cinema-studio/SKILL.md'), 'utf8');
  assert.match(skillMd, /^---\r?\nname:\s*aurelia-3d-cinema-studio\r?\n/);
  assert.ok(fs.existsSync(path.join(ROOT, 'aurelia-3d-cinema-studio/scripts/produce_film.py')));
  assert.ok(fs.existsSync(path.join(ROOT, 'aurelia-3d-cinema-studio/references/studio-qc-rubric.md')));
  assert.ok(fs.existsSync(path.join(ROOT, 'aurelia-3d-cinema-studio/references/lipsync-and-audio-engineering.md')));
  assert.ok(fs.existsSync(path.join(ROOT, 'aurelia-3d-cinema-studio/references/continuity-ledger-schema.json')));

  const zipPath = path.join(ROOT, 'public/downloads/aurelia-3d-cinema-studio-skill.zip');
  assert.equal(fs.existsSync(zipPath), true, 'Portable skill ZIP must exist');
  const zipBytes = fs.readFileSync(zipPath);
  assert.deepEqual(Array.from(zipBytes.subarray(0, 2)), [0x50, 0x4b], 'Skill backup must be a valid PK ZIP archive');
  assert.ok(zipBytes.length > 10_000, 'Skill backup ZIP must contain full SKILL.md, references, and script');

  const studioSrc = fs.readFileSync(path.join(ROOT, 'src/components/VideoStudioHub.tsx'), 'utf8');
  assert.match(studioSrc, /\/downloads\/aurelia-3d-cinema-studio-skill\.zip/);
});



test('Cinema Studio v1.1: styles, 30s runtime, 95 all-dimension gate, movie master download, no key UI', () => {
  const pipe = fs.readFileSync(path.join(ROOT, 'src/services/cinemaPipeline.ts'), 'utf8');
  const hub = fs.readFileSync(path.join(ROOT, 'src/components/VideoStudioHub.tsx'), 'utf8');
  const srv = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
  for (const id of ['pixar_3d', 'imax_70mm', 'ultra_dolby_8k', 'arcane_stylized', 'shinkai_anime', 'natgeo_8k_doc']) {
    assert.ok(pipe.includes(id), id);
    assert.ok(srv.includes(id), id);
  }
  assert.match(pipe, /0\.5 \| 1 \| 5 \| 15 \| 30/);
  assert.match(srv, /minDimensionScore >= passThreshold/);
  assert.match(hub, /renderBlueprintMovieMaster/);
  assert.match(hub, /Render & Download Full Movie/);
  assert.ok(!hub.includes('Optional session Gemini API Key'));
});
