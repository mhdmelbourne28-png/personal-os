import type { PortableSkill, SkillCategory, SkillSource, SkillStatus } from '../types';

export interface SkillDraft {
  id?: string;
  slug: string;
  title: string;
  description: string;
  category: SkillCategory;
  instructions: string;
  guardrails: string;
  tagsText: string;
  source: SkillSource;
  sourceOrigin: string;
  status: SkillStatus;
}

export interface ParsedSkillResult {
  draft: SkillDraft;
  warnings: string[];
  hadFrontmatter: boolean;
}

export interface SkillValidationResult {
  valid: boolean;
  errors: string[];
  tips: string[];
}

export const SKILL_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;

const VALID_CATEGORIES: SkillCategory[] = [
  'orchestration',
  'workspace',
  'fitness',
  'career',
  'coding',
  'custom',
];

export function slugifySkillName(raw: string): string {
  const cleaned = raw
    .replace(/\.(md|markdown|txt)$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || 'custom-skill';
}

function titleFromSlug(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(' ')
    .slice(0, 120);
}

function unquoteYaml(val: string): string {
  const trimmed = val.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function inferCategory(text: string): SkillCategory {
  const lower = text.toLowerCase();
  if (/(workout|fitness|health|sleep|heart rate|smartwatch|steps|coach)/.test(lower)) {
    return 'fitness';
  }
  if (/(gmail|calendar|drive|meet|inbox|email|workspace|tasks)/.test(lower)) {
    return 'workspace';
  }
  if (/(career|interview|portfolio|resume|goal|mentor|strategy)/.test(lower)) {
    return 'career';
  }
  if (/(code|typescript|python|git|debug|deploy|api|test|refactor)/.test(lower)) {
    return 'coding';
  }
  if (/(orchestrat|briefing|schedule|routine|assistant|daily)/.test(lower)) {
    return 'orchestration';
  }
  return 'custom';
}

/**
 * Parses a standard open SKILL.md document (YAML frontmatter + Markdown body),
 * or wraps plain-text / prompt instructions cleanly into a valid SkillDraft.
 */
export function parseSkillMarkdown(
  rawInput: string,
  options: { source: SkillSource; sourceOrigin?: string; fallbackName?: string } = {
    source: 'imported_paste',
  }
): ParsedSkillResult {
  const warnings: string[] = [];
  const normalized = rawInput.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return {
      hadFrontmatter: false,
      warnings: ['Input was empty.'],
      draft: {
        slug: slugifySkillName(options.fallbackName || 'imported-skill'),
        title: titleFromSlug(slugifySkillName(options.fallbackName || 'imported-skill')),
        description: '',
        category: 'custom',
        instructions: '',
        guardrails: '',
        tagsText: '',
        source: options.source,
        sourceOrigin: (options.sourceOrigin || '').slice(0, 500),
        status: 'active',
      },
    };
  }

  let frontmatterBlock = '';
  let body = normalized;
  let hadFrontmatter = false;

  const fmMatch = normalized.match(/^---\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/);
  if (fmMatch) {
    hadFrontmatter = true;
    frontmatterBlock = fmMatch[1];
    body = fmMatch[2].trim();
  } else {
    warnings.push(
      'No YAML frontmatter (---) detected. Auto-generated name and trigger description — review before saving.'
    );
  }

  const fields: Record<string, string> = {};
  const listFields: Record<string, string[]> = {};
  if (frontmatterBlock) {
    const lines = frontmatterBlock.split('\n');
    let currentKey: string | null = null;
    let blockMode: 'folded' | 'literal' | 'list' | null = null;

    for (const line of lines) {
      if (currentKey && (line.startsWith('  ') || line.startsWith('\t') || line.trim() === '')) {
        const trimmed = line.trim();
        if (blockMode === 'list' && trimmed.startsWith('- ')) {
          listFields[currentKey] = listFields[currentKey] || [];
          listFields[currentKey].push(unquoteYaml(trimmed.slice(2)));
        } else if (blockMode === 'folded') {
          fields[currentKey] = fields[currentKey]
            ? `${fields[currentKey]} ${trimmed}`.trim()
            : trimmed;
        } else if (blockMode === 'literal') {
          fields[currentKey] = fields[currentKey]
            ? `${fields[currentKey]}\n${trimmed}`
            : trimmed;
        }
        continue;
      }

      currentKey = null;
      blockMode = null;

      const kv = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
      if (!kv) continue;
      const key = kv[1].toLowerCase();
      const value = kv[2].trim();

      if (value === '>' || value === '>-' || value === '>+') {
        currentKey = key;
        blockMode = 'folded';
        fields[key] = '';
      } else if (value === '|' || value === '|-' || value === '|+') {
        currentKey = key;
        blockMode = 'literal';
        fields[key] = '';
      } else if (value === '') {
        currentKey = key;
        blockMode = 'list';
        listFields[key] = [];
      } else if (value.startsWith('[') && value.endsWith(']')) {
        listFields[key] = value
          .slice(1, -1)
          .split(',')
          .map((s) => unquoteYaml(s))
          .filter(Boolean);
      } else {
        fields[key] = unquoteYaml(value);
      }
    }
  }

  // Extract first Markdown H1 heading as fallback title
  const h1Match = body.match(/^#\s+(.+)$/m);
  const rawHeading = h1Match ? h1Match[1].trim() : '';

  const rawName = fields.name || options.fallbackName || rawHeading || 'imported-skill';
  const slug = slugifySkillName(rawName);
  if (fields.name && slug !== fields.name) {
    warnings.push(`Normalized skill slug from "${fields.name}" to "${slug}".`);
  }

  const title = (fields.title || rawHeading || titleFromSlug(slug)).slice(0, 120);

  // Separate optional ## Guardrails or ## Safety Guardrails section if present
  let instructions = body;
  let guardrails = '';
  const guardrailMatch = body.match(/\n##\s+(?:Safety\s+)?Guardrails\s*\n([\s\S]*)$/i);
  if (guardrailMatch && guardrailMatch.index !== undefined) {
    instructions = body.slice(0, guardrailMatch.index).trim();
    guardrails = guardrailMatch[1].trim();
  }

  let description = (fields.description || '').trim();
  if (!description) {
    const firstParagraph = instructions
      .replace(/^#.*$/gm, '')
      .split(/\n\n+/)
      .map((p) => p.replace(/\s+/g, ' ').trim())
      .find((p) => p.length > 15);
    description = firstParagraph
      ? firstParagraph.slice(0, 260)
      : `Use when the user asks to run the ${title} workflow.`;
  }

  const rawCat = (fields.category || '').toLowerCase() as SkillCategory;
  const category: SkillCategory = VALID_CATEGORIES.includes(rawCat)
    ? rawCat
    : inferCategory(`${title} ${description} ${instructions.slice(0, 400)}`);

  const tagsFromYaml = listFields.tags?.length
    ? listFields.tags.join(', ')
    : fields.tags || '';

  return {
    hadFrontmatter,
    warnings,
    draft: {
      slug,
      title,
      description: description.slice(0, 600),
      category,
      instructions: instructions.slice(0, 16000),
      guardrails: guardrails.slice(0, 4000),
      tagsText: tagsFromYaml.slice(0, 200),
      source: options.source,
      sourceOrigin: (options.sourceOrigin || '').slice(0, 500),
      status: 'active',
    },
  };
}

/**
 * Serializes a SkillDraft or PortableSkill into open-standard portable SKILL.md format.
 */
export function buildSkillMarkdown(
  skill: Pick<
    PortableSkill | SkillDraft,
    'slug' | 'title' | 'description' | 'category' | 'instructions' | 'guardrails' | 'tagsText'
  >
): string {
  const safeSlug = slugifySkillName(skill.slug || skill.title || 'custom-skill');
  const descLines = (skill.description || `Use when running the ${skill.title || safeSlug} workflow.`)
    .replace(/\r\n/g, '\n')
    .trim()
    .split('\n')
    .map((line) => `  ${line.trim()}`)
    .join('\n');

  const tags = (skill.tagsText || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 10);

  const frontmatterLines = [
    '---',
    `name: ${safeSlug}`,
    'description: >-',
    descLines,
    'metadata:',
    `  category: ${skill.category}`,
  ];
  if (tags.length > 0) {
    frontmatterLines.push(`  tags: [${tags.map((t) => `"${t.replace(/"/g, '')}"`).join(', ')}]`);
  }
  frontmatterLines.push('---');

  const body = (skill.instructions || '').trim();
  const hasTopHeading = /^#\s+/.test(body);
  const sections: string[] = [frontmatterLines.join('\n'), ''];
  if (!hasTopHeading) {
    sections.push(`# ${skill.title.trim() || titleFromSlug(safeSlug)}`, '');
  }
  sections.push(body || 'Define step-by-step instructions for your assistant here.');

  if (skill.guardrails && skill.guardrails.trim()) {
    sections.push('', '## Guardrails', '', skill.guardrails.trim());
  }

  return `${sections.join('\n').trim()}\n`;
}

/**
 * Formats a skill into clean, frontmatter-free instructions ready to paste into
 * a Gemini Gem (and share across all 3 Google accounts via Google Drive) or
 * Gemini Tasks / Skills.
 */
export function buildGeminiGemInstructions(
  skill: Pick<
    PortableSkill | SkillDraft,
    'slug' | 'title' | 'description' | 'category' | 'instructions' | 'guardrails'
  >,
  accountLines?: string
): string {
  const safeTitle = skill.title.trim() || titleFromSlug(slugifySkillName(skill.slug || 'custom-skill'));
  const cleanBody = (skill.instructions || '')
    .replace(/^#\s+.*\n+/, '')
    .trim();

  const workspaceLine =
    skill.category === 'workspace' || skill.category === 'orchestration'
      ? 'Use connected Google Workspace apps (@Gmail, @Google Calendar, @Google Drive, @Google Tasks) whenever available in the active Google account, and clearly label which email account you are summarizing.'
      : 'When relevant, cross-reference the active Google account (@Gmail, @Google Calendar, @Google Drive, @Google Tasks) before recommending next actions.';

  const sections: string[] = [
    `You are my "${safeTitle}" specialist inside my Personal OS.`,
    '',
    '## When to Activate & Mission',
    skill.description.trim() || `Run the ${safeTitle} workflow clearly and concisely.`,
    '',
    '## Active Google Account & Workspace Tools',
    workspaceLine,
    'Note: If this Gem is shared across multiple Google accounts, focus on the currently signed-in account and remind me if cross-account conflict checking needs my 3-Account Hub.',
  ];

  if (accountLines && accountLines.trim() && (skill.category === 'orchestration' || skill.category === 'workspace')) {
    sections.push('', '## Reference Account Slots', accountLines.trim());
  }

  sections.push(
    '',
    '## Step-by-Step Instructions',
    cleanBody || 'Follow the user prompt step by step and return a structured action plan.'
  );

  const guardrails = (skill.guardrails || '').trim();
  sections.push(
    '',
    '## Safety & Confirmation Rules',
    guardrails ||
      '- Never send emails, modify calendar events, or delete files without explicit confirmation of account, title/recipient, and scope.\n- Keep answers concise, structured, and action-oriented.'
  );

  return `${sections.join('\n').trim()}\n`;
}

/**
 * Generates a portable Antigravity plugin/MCP config snippet for carrying a skill
 * together with the hosted Personal OS endpoint across Desktop, Mobile, and CLI.
 */
export function buildAntigravityMcpSnippet(mcpUrl = 'https://my-personal-os.cloud.run/mcp'): string {
  return JSON.stringify(
    {
      mcpServers: {
        'personal-os': {
          serverUrl: mcpUrl,
        },
      },
    },
    null,
    2
  );
}

export function validateSkillDraft(draft: SkillDraft): SkillValidationResult {
  const errors: string[] = [];
  const tips: string[] = [];

  if (!draft.title.trim()) errors.push('Add a clear skill title.');
  if (!SKILL_SLUG_PATTERN.test(draft.slug.trim())) {
    errors.push('Slug must use lowercase letters, numbers, and hyphens only (e.g. inbox-triage).');
  }
  if (draft.description.trim().length < 12) {
    errors.push('Trigger description should be at least 12 characters so the assistant knows when to load this skill.');
  }
  if (draft.instructions.trim().length < 20) {
    errors.push('Add at least 20 characters of step-by-step instructions.');
  }
  if (draft.instructions.length > 16000) {
    errors.push('Instructions exceed the 16,000-character limit.');
  }

  if (draft.description.trim() && !/use when|when the user|trigger|for /i.test(draft.description)) {
    tips.push('Tip: Include "Use when..." in your trigger description so agents activate this skill accurately.');
  }
  if (draft.instructions.length > 8000) {
    tips.push('Tip: Keep SKILL.md concise (progressive disclosure) and move long reference notes into separate files.');
  }
  if (!draft.guardrails.trim()) {
    tips.push('Tip: Add at least one guardrail (e.g., confirm before sending emails or deleting data).');
  }

  return { valid: errors.length === 0, errors, tips };
}

export interface SkillTemplate {
  id: string;
  label: string;
  tagline: string;
  build: (context: {
    accountLines: string;
    goalLines: string;
    wakeTime: string;
    workWindow: string;
    coachTone: string;
  }) => SkillDraft;
}

export const SKILL_TEMPLATES: SkillTemplate[] = [
  {
    id: 'personal-os-orchestrator',
    label: 'Personal OS Orchestrator',
    tagline: 'Hydrated with your 3 accounts & active goals',
    build: ({ accountLines, goalLines, wakeTime, workWindow, coachTone }) => ({
      slug: 'personal-os-orchestrator',
      title: 'Personal OS Orchestrator',
      description:
        'Use when the user asks for a daily briefing, 3-account Google Workspace triage, cross-account conflict check, fitness-adjusted schedule, or goal alignment plan.',
      category: 'orchestration',
      tagsText: 'daily, workspace, fitness, goals',
      instructions: `# Personal OS Orchestrator

## Connected Accounts
${accountLines}

## Daily Rhythm & Coaching Style
- **Wake time**: ${wakeTime}
- **Core work window**: ${workWindow}
- **Coaching tone**: ${coachTone}
- **Wearable pipeline**: Nothing Smartwatch -> Nothing X -> Android Health Connect -> Google Health App -> Google Health API v4

## Active Long-Term Goals
${goalLines}

## Daily Orchestration Loop
1. **Conflict Guard**: Compare Calendar & Google Meet times across all 3 accounts and surface overlaps first.
2. **Goal-First Morning**: Protect the first 60–90 minutes for the top active goal's next concrete action.
3. **Midday Inbox Sweep**: Group priority emails across Personal, Work, and Projects in one focused batch.
4. **Recovery-Adjusted Training**: Match workout intensity to sleep hours, resting heart rate, and meeting load.`,
      guardrails: `- Always confirm target account, title/recipient, and affected item count before sending emails or modifying events/tasks.
- Never persist OAuth tokens or API secrets in plain files or chat logs.
- Use Android Health Connect + Google Health API v4 (never deprecated Google Fit APIs).`,
      source: 'template',
      sourceOrigin: 'template:personal-os-orchestrator',
      status: 'active',
    }),
  },
  {
    id: 'inbox-triage-specialist',
    label: '3-Account Inbox Triage',
    tagline: 'Sort urgent mail across Personal, Work & Projects',
    build: () => ({
      slug: 'inbox-triage-specialist',
      title: '3-Account Inbox Triage Specialist',
      description:
        'Use when triaging unread emails across multiple Gmail accounts, classifying urgency, extracting deadlines, or preparing draft replies.',
      category: 'workspace',
      tagsText: 'gmail, triage, drafts, productivity',
      instructions: `# 3-Account Inbox Triage Specialist

## Workflow
1. Scan unread threads grouped by account slot (Personal, Work, Projects).
2. Classify each message into:
   - **Action Today** (deadline, decision, invoice, interview, blocking teammate)
   - **Waiting / Follow-Up** (delegated or pending external reply)
   - **Read Later / Archive** (newsletters, automated receipts)
3. Extract any meeting times or due dates and cross-check against all 3 calendars.
4. Prepare concise, bulleted draft replies for Action Today threads only.`,
      guardrails: `- Create drafts only — NEVER send or trash emails without explicit user confirmation of recipient, subject, and body.
- Do not expose private email content across unrelated accounts.`,
      source: 'template',
      sourceOrigin: 'template:inbox-triage-specialist',
      status: 'active',
    }),
  },
  {
    id: 'fitness-recovery-coach',
    label: 'Fitness & Recovery Coach',
    tagline: 'Nothing Smartwatch biometrics + daily load coaching',
    build: ({ coachTone }) => ({
      slug: 'fitness-recovery-coach',
      title: 'Personal Fitness & Recovery Coach',
      description:
        'Use when recommending daily workouts, analyzing sleep, resting heart rate, and step trends, or adapting training volume to work stress.',
      category: 'fitness',
      tagsText: 'fitness, recovery, health-connect, watch',
      instructions: `# Personal Fitness & Recovery Coach

## Coaching Style
- Tone: ${coachTone}

## Assessment Steps
1. Read the latest biometric snapshot (sleep hours, resting heart rate, daily steps, energy 1–5) and calendar meeting density.
2. Score readiness:
   - **Peak (75–100)**: Recommend progressive strength or short intervals (45–55 min, RPE 7–8).
   - **Steady (52–74)**: Recommend Zone 2 aerobic base + mobility (30–40 min, RPE 5–6).
   - **Recover (<52)**: Recommend recovery walk, stretching, and breathwork (20–30 min, RPE 2–3).
3. Recommend an exact workout window that fits cleanly between meetings.`,
      guardrails: `- Provide evidence-based general fitness coaching, never medical diagnosis or prescription advice.
- Flag persistent elevated resting heart rate or poor sleep trends as recovery signals.`,
      source: 'template',
      sourceOrigin: 'template:fitness-recovery-coach',
      status: 'active',
    }),
  },
  {
    id: 'career-architect-mentor',
    label: 'AI Systems Career Mentor',
    tagline: 'Learn orchestration architecture & ship weekly milestones',
    build: () => ({
      slug: 'career-architect-mentor',
      title: 'AI Systems & Orchestration Career Mentor',
      description:
        'Use when reviewing system architecture, explaining code patterns, designing MCP servers or agent skills, or planning weekly portfolio milestones.',
      category: 'career',
      tagsText: 'career, architecture, mcp, learning',
      instructions: `# AI Systems & Orchestration Career Mentor

## Mentoring Protocol
1. Explain *why* each architecture decision exists (security boundaries, least privilege, separation of identity vs. OAuth delegation, progressive disclosure).
2. Break complex upgrades into 1 small shippable milestone per week with concrete verification criteria.
3. End every technical walkthrough with 1 hands-on drill the user can run themselves to build muscle memory.`,
      guardrails: `- Teach first-principles engineering rather than hiding complexity behind magic abstractions.
- Always cite official documentation and current API patterns.`,
      source: 'template',
      sourceOrigin: 'template:career-architect-mentor',
      status: 'active',
    }),
  },
];
