import type { AccountSlot, Goal, PortableSkill, WorkspaceAccount } from '../types';

export const UNIVERSAL_WEBHOOK_URL =
  'https://my-personal-os.cloud.run/api/integrations/events/webhook';

export interface FlowBlueprint {
  id: string;
  title: string;
  subtitle: string;
  platform: 'workspace_studio' | 'gemini_tasks';
  cadenceOrTrigger: string;
  starter: string;
  steps: string[];
  guardrail: string;
  studioPrompt: string;
  webhookPayloadSample: Record<string, unknown>;
}

export interface BlueprintContext {
  accounts: WorkspaceAccount[];
  slotLabels: Record<AccountSlot, string>;
  activeGoals: Goal[];
  skills: PortableSkill[];
  wakeTime: string;
  workWindow: string;
}

export function buildAutomationBlueprints(ctx: BlueprintContext): FlowBlueprint[] {
  const topGoal = ctx.activeGoals[0];
  const topGoalLine = topGoal
    ? `"${topGoal.title}" (${topGoal.progress}%${topGoal.nextAction ? ` — Next: ${topGoal.nextAction}` : ''})`
    : 'my top active Future Goal';
  const accountSummary = ([1, 2, 3] as AccountSlot[])
    .map((slot) => {
      const acc = ctx.accounts.find((a) => a.slot === slot);
      return `Slot ${slot} (${ctx.slotLabels[slot]}): ${acc?.email || 'not synced yet'}`;
    })
    .join('; ');
  const primarySkill = ctx.skills.find((s) => s.status === 'active');

  return [
    {
      id: 'studio-morning-briefing',
      title: 'Morning Executive Briefing & Goal Anchor',
      subtitle: 'Google Workspace Studio (formerly Google Workspace Flows)',
      platform: 'workspace_studio',
      cadenceOrTrigger: `Daily at ${ctx.wakeTime}`,
      starter: `On a schedule — Every weekday at ${ctx.wakeTime}`,
      steps: [
        'Gmail: Gather unread high-priority messages from the last 16 hours.',
        'Google Calendar: List today’s meetings, times, and Google Meet links.',
        'Google Drive (Search for a Doc): Find recently modified agenda or notes docs for today’s meetings.',
        `Gemini AI Step: Summarize top 3 actions, anchor the first 60–90 min focus block to ${topGoalLine}, and draft a concise morning briefing.`,
        'Notify: Send the summary to Google Chat (or save as a Gmail Draft) + optionally Send a webhook to Personal OS.',
      ],
      guardrail: 'Read-only summary and drafts; never sends external replies automatically.',
      studioPrompt: `Every weekday at ${ctx.wakeTime}, review my unread Gmail messages from the last 16 hours, today's Google Calendar events with Meet links, and recently edited Drive docs. Use Gemini to generate a concise 5-bullet morning briefing that prioritizes my top goal (${topGoalLine}), highlights deadlines, and sends the summary to me in Google Chat without replying to any external senders.`,
      webhookPayloadSample: {
        source: 'google_workspace_studio',
        eventType: 'meeting_prep',
        title: `Morning Briefing Ready (${ctx.wakeTime})`,
        priority: 'medium',
        accountSlot: 2,
        notes: `Anchored to ${topGoalLine}. Check Workspace Studio Chat summary.`,
      },
    },
    {
      id: 'studio-urgent-email-triage',
      title: 'Urgent Email Triage & Safe Reply Drafter',
      subtitle: 'Uses Gmail Skip Replies + Nested Check If + Webhook Step',
      platform: 'workspace_studio',
      cadenceOrTrigger: 'On new incoming Gmail thread',
      starter: 'Gmail: When a new email arrives (enable "Skip Replies" so follow-up replies do not re-trigger loops)',
      steps: [
        'Check if (nested conditions): Subject or body mentions deadline, urgent, invoice, interview, or approval AND sender is not an automated newsletter.',
        'Gemini AI Step: Extract the requested action, exact due date, and draft a concise, polite reply.',
        'Gmail Action: Save the suggested reply as a Gmail Draft (never auto-send) and apply label "Action Today".',
        `Send a webhook (optional, admin-enabled): POST alert JSON to ${UNIVERSAL_WEBHOOK_URL} so Personal OS flags it in real time.`,
      ],
      guardrail: 'Uses "Skip Replies" to avoid infinite loops and creates Gmail Drafts only—human approves before sending.',
      studioPrompt: `When a new email arrives in Gmail (skip follow-up replies on the same thread), check if it contains an urgent request, deadline, invoice, or interview invite from a real person. If yes, have Gemini extract the deadline and save a short draft reply in Gmail without sending it, apply the label "Action Today", and send a webhook alert to my Personal OS.`,
      webhookPayloadSample: {
        source: 'google_workspace_studio',
        eventType: 'email_alert',
        title: 'Urgent Email Triaged — Draft Ready',
        priority: 'high',
        accountSlot: 2,
        notes: 'Workspace Studio labeled thread "Action Today" and saved a safe Gmail draft.',
      },
    },
    {
      id: 'studio-post-meet-followup',
      title: 'Post-Meet Action Extractor & Drive Recap',
      subtitle: 'Uses Meet Calendar Outputs + Invitee List + Draft Template',
      platform: 'workspace_studio',
      cadenceOrTrigger: 'After a Google Meet session ends',
      starter: 'Google Meet: When meeting notes/transcript are ready (includes Calendar metadata & full invitee list)',
      steps: [
        'Gemini AI Step: Extract decisions made, my personal action items, owners, and due dates.',
        'Google Docs / Sheets: Append action items to my "Personal OS Weekly Tracker" doc or sheet.',
        'Gmail Draft: Pre-populate a post-meeting follow-up draft addressed to the Calendar invitee list for manual review.',
        `Send a webhook: Push my top follow-up task to ${UNIVERSAL_WEBHOOK_URL}.`,
      ],
      guardrail: 'Review follow-up draft before clicking Send; never auto-email external attendees.',
      studioPrompt: `When a Google Meet session finishes and notes are available, use Gemini to extract decisions, action items, owners, and due dates. Append my action items to my "Personal OS Tracker" Google Sheet, and create a Gmail follow-up draft addressed to the meeting invitees for my review without sending it.`,
      webhookPayloadSample: {
        source: 'google_workspace_studio',
        eventType: 'reminder_trigger',
        title: 'Follow up on Google Meet action items',
        priority: 'high',
        accountSlot: 2,
        notes: 'Post-meeting recap saved to Drive and follow-up draft queued in Gmail.',
      },
    },
    {
      id: 'gemini-task-daily-coach',
      title: 'Gemini Scheduled Task — Morning & Evening OS Check-In',
      subtitle: 'Works on Personal @gmail.com & Workspace Gemini accounts',
      platform: 'gemini_tasks',
      cadenceOrTrigger: `Daily at ${ctx.wakeTime} & 8:30 PM`,
      starter: 'Tasks in Gemini: Create a recurring scheduled prompt linked to your shared Personal OS Gem',
      steps: [
        `Open Gemini (Account 1, 2, or 3) -> Tasks / Scheduled Actions -> New Recurring Task at ${ctx.wakeTime}.`,
        'Reference @Gmail, @Google Calendar, and @Google Tasks so Gemini reads your active account fresh each morning.',
        `Attach your shared Personal OS Gem${primarySkill ? ` ("${primarySkill.title}")` : ''} so the exact same rules run across every email ID.`,
        'Add a second 8:30 PM reflection task that logs progress toward your Future Goals and preps tomorrow’s #1 deep-work block.',
      ],
      guardrail: 'Gemini Tasks only access the signed-in Google account; open Personal OS 3-Account Hub whenever checking cross-account overlaps.',
      studioPrompt: `Every morning at ${ctx.wakeTime}, check @Gmail for urgent unread emails, @Google Calendar for today's meetings, and @Google Tasks for overdue items. Build a 3-block plan (${ctx.workWindow}) that protects the first 60 minutes for my top goal (${topGoalLine}), flags any prep needed before meetings, and lists 1 recovery-friendly workout option. Reference slots: ${accountSummary}.`,
      webhookPayloadSample: {
        source: 'gemini_task',
        eventType: 'goal_checkin',
        title: 'Daily Gemini OS Check-In Completed',
        priority: 'medium',
        accountSlot: 1,
        notes: `Morning routine aligned to ${topGoalLine}.`,
      },
    },
  ];
}

/**
 * Generates a free, zero-dependency Google Apps Script for personal @gmail.com accounts
 * (which do not include paid Workspace Studio plans). Runs on a time-driven trigger,
 * scans urgent unread threads, saves safe Gmail drafts (never sends), and optionally
 * sends a Bearer-authenticated webhook ping to Personal OS.
 */
export function buildPersonalGmailAppsScript(options: {
  slot: AccountSlot;
  slotLabel: string;
  slotEmail: string;
  keywords: string;
  intervalMinutes: number;
  createDrafts: boolean;
}): string {
  const safeKeywords = (options.keywords || 'urgent, deadline, interview, invoice')
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean)
    .map((k) => k.replace(/["'\\]/g, ''))
    .join(' OR ');

  return `/**
 * Personal OS — Free Background Automation for Personal Gmail
 * Target Slot: Slot ${options.slot} (${options.slotLabel}${options.slotEmail ? ` • ${options.slotEmail}` : ''})
 *
 * Setup (2 minutes at https://script.google.com):
 * 1. Create a new Apps Script project while signed into ${options.slotEmail || `Account ${options.slot}`}.
 * 2. Paste this script and save.
 * 3. Optional webhook sync: Project Settings -> Script Properties -> add
 *    PERSONAL_OS_WEBHOOK_SECRET (matches your Cloud Run secret once configured).
 * 4. Triggers (clock icon) -> Add Trigger -> runPersonalOsTriage -> Time-driven -> Every ${options.intervalMinutes} minutes.
 */

const PERSONAL_OS_WEBHOOK = '${UNIVERSAL_WEBHOOK_URL}';
const ACCOUNT_SLOT = ${options.slot};
const TRIAGE_LABEL_NAME = 'PersonalOS/Triaged';
const SEARCH_QUERY = 'in:inbox is:unread newer_than:1d (${safeKeywords || 'urgent OR deadline'}) -label:PersonalOS-Triaged';

function runPersonalOsTriage() {
  const label = GmailApp.getUserLabelByName(TRIAGE_LABEL_NAME) || GmailApp.createLabel(TRIAGE_LABEL_NAME);
  const threads = GmailApp.search(SEARCH_QUERY, 0, 5);
  if (!threads.length) return;

  const secret = PropertiesService.getScriptProperties().getProperty('PERSONAL_OS_WEBHOOK_SECRET');

  threads.forEach(function(thread) {
    const msg = thread.getMessages().pop();
    const subject = msg.getSubject() || '(No subject)';
    const sender = msg.getFrom();
    const snippet = msg.getPlainBody().slice(0, 240).replace(/\\s+/g, ' ').trim();
${
  options.createDrafts
    ? `
    // Safe draft only — NEVER auto-sends without human review
    const draftBody = 'Hi,\\n\\nThanks for your note regarding "' + subject + '". I have logged this in my Personal OS and will follow up shortly.\\n\\nBest,';
    thread.createDraftReply(draftBody);
`
    : ''
}
    if (secret) {
      UrlFetchApp.fetch(PERSONAL_OS_WEBHOOK, {
        method: 'post',
        contentType: 'application/json',
        headers: { Authorization: 'Bearer ' + secret },
        payload: JSON.stringify({
          source: 'apps_script_gmail',
          eventType: 'email_alert',
          title: subject.slice(0, 180),
          priority: 'high',
          accountSlot: ACCOUNT_SLOT,
          notes: 'From: ' + sender + ' — ' + snippet,
        }),
        muteHttpExceptions: true,
      });
    }

    thread.addLabel(label);
  });
}
`;
}

export function buildWebhookCurlSnippet(payload: Record<string, unknown>): string {
  return `curl -sS -X POST "${UNIVERSAL_WEBHOOK_URL}" \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer YOUR_PERSONAL_OS_WEBHOOK_SECRET" \\
  -d '${JSON.stringify(payload)}'`;
}
