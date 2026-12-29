import { useId, useMemo, useState, type FormEvent } from 'react';
import {
  BellPlus,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Webhook,
  Workflow,
} from 'lucide-react';
import type {
  AccountSlot,
  AutomationContract,
  AutomationEventLog,
  Goal,
  PortableSkill,
  PriorityLevel,
  WorkspaceAccount,
} from '../types';
import {
  buildAutomationBlueprints,
  buildPersonalGmailAppsScript,
  buildWebhookCurlSnippet,
  UNIVERSAL_WEBHOOK_URL,
} from '../services/automationBlueprints';

type AutomationTab = 'flows' | 'apps_script' | 'webhooks';

const SIM_PRESETS = [
  {
    id: 'workspace_studio',
    label: 'Google Workspace Studio Flow',
    source: 'google_workspace_studio',
    eventType: 'email_alert',
    title: 'Urgent client proposal review requested',
    priority: 'high' as PriorityLevel,
    slot: 2 as AccountSlot,
    notes: 'Workspace Studio applied "Action Today" and created a safe Gmail draft.',
  },
  {
    id: 'apps_script',
    label: 'Personal Gmail Apps Script',
    source: 'apps_script_gmail',
    eventType: 'email_alert',
    title: 'Interview invitation received on Personal Gmail',
    priority: 'high' as PriorityLevel,
    slot: 1 as AccountSlot,
    notes: 'Detected by free Apps Script trigger (Slot 1). Safe draft queued.',
  },
  {
    id: 'phone_routine',
    label: 'Android Tasker / Nothing OS Routine',
    source: 'android_tasker_or_nothing_os',
    eventType: 'device_signal',
    title: 'Morning Focus Mode triggered on phone',
    priority: 'medium' as PriorityLevel,
    slot: 1 as AccountSlot,
    notes: 'Silence distractions and anchor first 60 min to top Future Goal.',
  },
  {
    id: 'external_n8n',
    label: 'n8n / Zapier / Smart Home',
    source: 'n8n_make_zapier',
    eventType: 'reminder_trigger',
    title: 'Weekly backup & career portfolio check',
    priority: 'medium' as PriorityLevel,
    slot: 3 as AccountSlot,
    notes: 'Triggered by external automation connector.',
  },
];

export function AutomationsHub({
  accounts,
  slotLabels,
  activeGoals,
  skills,
  wakeTime,
  workWindow,
  automationContract,
  automationEvents,
  simulatingEvent,
  loadingEvents,
  onSimulateEvent,
  onRefreshEvents,
  onConvertEventToReminder,
  onCopyWithFeedback,
  copiedKey,
}: {
  accounts: WorkspaceAccount[];
  slotLabels: Record<AccountSlot, string>;
  activeGoals: Goal[];
  skills: PortableSkill[];
  wakeTime: string;
  workWindow: string;
  automationContract: AutomationContract | null;
  automationEvents: AutomationEventLog[];
  simulatingEvent: boolean;
  loadingEvents: boolean;
  onSimulateEvent: (payload: {
    source: string;
    eventType: string;
    title: string;
    priority: PriorityLevel;
    accountSlot: AccountSlot;
    notes: string;
  }) => Promise<void>;
  onRefreshEvents: () => Promise<void>;
  onConvertEventToReminder: (ev: AutomationEventLog) => void;
  onCopyWithFeedback: (key: string, value: string) => Promise<void>;
  copiedKey: string | null;
}) {
  const [subTab, setSubTab] = useState<AutomationTab>('flows');

  // Apps Script generator controls
  const [scriptSlot, setScriptSlot] = useState<AccountSlot>(1);
  const [scriptKeywords, setScriptKeywords] = useState(
    'urgent, deadline, interview, invoice, action required'
  );
  const [scriptInterval, setScriptInterval] = useState(15);
  const [scriptCreateDrafts, setScriptCreateDrafts] = useState(true);

  // Webhook simulator controls
  const [simSource, setSimSource] = useState(SIM_PRESETS[0].source);
  const [simType, setSimType] = useState(SIM_PRESETS[0].eventType);
  const [simTitle, setSimTitle] = useState(SIM_PRESETS[0].title);
  const [simPriority, setSimPriority] = useState<PriorityLevel>(SIM_PRESETS[0].priority);
  const [simSlot, setSimSlot] = useState<AccountSlot>(SIM_PRESETS[0].slot);
  const [simNotes, setSimNotes] = useState(SIM_PRESETS[0].notes);

  const scriptSlotId = useId();
  const scriptKeywordsId = useId();
  const scriptIntervalId = useId();
  const simSourceId = useId();
  const simTypeId = useId();
  const simSlotId = useId();
  const simPriorityId = useId();
  const simTitleId = useId();
  const simNotesId = useId();

  const blueprints = useMemo(
    () =>
      buildAutomationBlueprints({
        accounts,
        slotLabels,
        activeGoals,
        skills,
        wakeTime,
        workWindow,
      }),
    [accounts, slotLabels, activeGoals, skills, wakeTime, workWindow]
  );

  const generatedAppsScript = useMemo(() => {
    const acc = accounts.find((a) => a.slot === scriptSlot);
    return buildPersonalGmailAppsScript({
      slot: scriptSlot,
      slotLabel: slotLabels[scriptSlot],
      slotEmail: acc?.email || '',
      keywords: scriptKeywords,
      intervalMinutes: scriptInterval,
      createDrafts: scriptCreateDrafts,
    });
  }, [accounts, scriptSlot, slotLabels, scriptKeywords, scriptInterval, scriptCreateDrafts]);

  const liveWebhookUrl = automationContract?.webhookEndpoint || UNIVERSAL_WEBHOOK_URL;

  const currentSamplePayload = useMemo(
    () => ({
      source: simSource,
      eventType: simType,
      title: simTitle.trim() || 'External Automation Signal',
      priority: simPriority,
      accountSlot: simSlot,
      notes: simNotes.trim(),
    }),
    [simSource, simType, simTitle, simPriority, simSlot, simNotes]
  );

  const curlSnippet = useMemo(
    () => buildWebhookCurlSnippet(currentSamplePayload),
    [currentSamplePayload]
  );

  function downloadScript(filename: string, content: string) {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function applyPreset(preset: (typeof SIM_PRESETS)[number]) {
    setSimSource(preset.source);
    setSimType(preset.eventType);
    setSimTitle(preset.title);
    setSimPriority(preset.priority);
    setSimSlot(preset.slot);
    setSimNotes(preset.notes);
  }

  async function handleSimulateSubmit(e: FormEvent) {
    e.preventDefault();
    if (!simTitle.trim() || simulatingEvent) return;
    await onSimulateEvent({
      source: simSource,
      eventType: simType,
      title: simTitle.trim(),
      priority: simPriority,
      accountSlot: simSlot,
      notes: simNotes.trim(),
    });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">
            Automations &amp; Workspace Studio Flows
          </h2>
          <p className="text-sm text-slate-400">
            Automate your 3 accounts in the background with Google Workspace Studio (formerly Google Workspace Flows), free Personal Gmail Apps Script, Gemini Tasks, and universal webhooks for future devices.
          </p>
        </div>

        <a
          href="https://workspace.google.com/studio/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-4 py-2 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/25"
        >
          <Workflow className="h-4 w-4" aria-hidden="true" />
          <span>Open Google Workspace Studio</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>

      {/* Mode Switcher */}
      <div
        role="tablist"
        aria-label="Automation Studio views"
        className="inline-flex flex-wrap gap-1 rounded-2xl border border-slate-800 bg-slate-900/80 p-1.5"
      >
        {(
          [
            { id: 'flows', label: 'Workspace Studio & Gemini Tasks', icon: Workflow },
            { id: 'apps_script', label: 'Personal Gmail Script ($0)', icon: Code2 },
            {
              id: 'webhooks',
              label: `Universal Webhooks (${automationEvents.length})`,
              icon: Webhook,
            },
          ] as Array<{ id: AutomationTab; label: string; icon: typeof Workflow }>
        ).map(({ id, label, icon: Icon }) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(id)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                active
                  ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-500/40'
                  : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* ================================================================= */}
      {/* VIEW 1: GOOGLE WORKSPACE STUDIO & GEMINI TASKS BLUEPRINTS         */}
      {/* ================================================================= */}
      {subTab === 'flows' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-sky-500/25 bg-sky-950/20 p-4 text-xs leading-relaxed text-slate-300">
            <p className="font-semibold text-sky-200">
              Which automation runner fits each of your 3 accounts?
            </p>
            <p className="mt-1 text-slate-400">
              • <strong className="text-slate-200">Work / Business Google Workspace accounts:</strong> Use{' '}
              <strong className="text-slate-200">Google Workspace Studio</strong> (no-code Starters, nested Check If logic, Gmail Skip Replies, Gemini AI steps, and Send a Webhook).<br />
              • <strong className="text-slate-200">Personal @gmail.com accounts:</strong> Use{' '}
              <strong className="text-slate-200">Tasks in Gemini</strong> for scheduled AI briefings plus the free{' '}
              <strong className="text-sky-300">Personal Gmail Script ($0)</strong> tab for background inbox triage and webhook alerts.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {blueprints.map((flow) => {
              const payloadJson = JSON.stringify(flow.webhookPayloadSample, null, 2);
              return (
                <article
                  key={flow.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span
                          className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            flow.platform === 'workspace_studio'
                              ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-200'
                              : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                          }`}
                        >
                          {flow.platform === 'workspace_studio'
                            ? 'Workspace Studio Flow'
                            : 'Gemini Scheduled Task'}
                        </span>
                        <h3 className="mt-1.5 text-base font-semibold text-white">{flow.title}</h3>
                        <p className="text-xs text-slate-400">{flow.subtitle}</p>
                      </div>
                      <span className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] text-sky-300">
                        {flow.cadenceOrTrigger}
                      </span>
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs">
                      <p className="font-semibold text-slate-200">Starter</p>
                      <p className="mt-0.5 text-slate-400">{flow.starter}</p>
                    </div>

                    {/* Non-exclusive native disclosure panel (Modern Web Guidance) */}
                    <details className="flow-disclosure rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs">
                      <summary className="cursor-pointer font-semibold text-sky-300 hover:text-sky-200">
                        View {flow.steps.length} Flow Steps &amp; Webhook Payload
                      </summary>
                      <div className="mt-3 space-y-3">
                        <ol className="space-y-1.5 text-slate-300">
                          {flow.steps.map((step, idx) => (
                            <li key={step}>
                              <span className="font-semibold text-sky-400">{idx + 1}.</span> {step}
                            </li>
                          ))}
                        </ol>
                        <div className="space-y-1">
                          <p className="text-[11px] font-semibold text-slate-400">
                            Optional &ldquo;Send a webhook&rdquo; JSON body:
                          </p>
                          <pre className="scrollbar-thin overflow-x-auto rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-[11px] text-sky-100">
                            {payloadJson}
                          </pre>
                        </div>
                      </div>
                    </details>

                    <div className="flex items-start gap-2 rounded-xl border border-emerald-500/20 bg-emerald-950/20 p-2.5 text-[11px] text-emerald-200">
                      <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                      <span>{flow.guardrail}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-800 pt-3">
                    <button
                      type="button"
                      onClick={() =>
                        void onCopyWithFeedback(`flow_prompt_${flow.id}`, flow.studioPrompt)
                      }
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {copiedKey === `flow_prompt_${flow.id}`
                          ? 'Copied Prompt!'
                          : flow.platform === 'workspace_studio'
                            ? 'Copy Studio Prompt'
                            : 'Copy Gemini Task Prompt'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onCopyWithFeedback(`flow_json_${flow.id}`, payloadJson)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {copiedKey === `flow_json_${flow.id}` ? 'Copied JSON' : 'Webhook JSON'}
                      </span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 2: FREE PERSONAL GMAIL APPS SCRIPT GENERATOR ($0)            */}
      {/* ================================================================= */}
      {subTab === 'apps_script' && (
        <div className="grid gap-6 lg:grid-cols-5">
          <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 lg:col-span-2">
            <div>
              <h3 className="text-base font-semibold text-white">
                Personal Gmail Background Trigger ($0)
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Personal <code className="text-sky-300">@gmail.com</code> accounts don’t require a paid Workspace plan to run background automations. Generate a ready-to-paste Apps Script for each slot that scans urgent mail, creates safe drafts, and notifies Personal OS.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor={scriptSlotId} className="block text-xs font-medium text-slate-200">
                  Target Account Slot
                </label>
                <select
                  id={scriptSlotId}
                  value={scriptSlot}
                  onChange={(e) => setScriptSlot(Number(e.target.value) as AccountSlot)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                >
                  {([1, 2, 3] as AccountSlot[]).map((s) => {
                    const acc = accounts.find((a) => a.slot === s);
                    return (
                      <option key={s} value={s}>
                        Slot {s} ({slotLabels[s]}{acc?.email ? ` • ${acc.email}` : ''})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label
                  htmlFor={scriptKeywordsId}
                  className="block text-xs font-medium text-slate-200"
                >
                  Urgent Trigger Keywords (comma-separated)
                </label>
                <input
                  id={scriptKeywordsId}
                  type="text"
                  value={scriptKeywords}
                  onChange={(e) => setScriptKeywords(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label
                  htmlFor={scriptIntervalId}
                  className="block text-xs font-medium text-slate-200"
                >
                  Background Check Interval
                </label>
                <select
                  id={scriptIntervalId}
                  value={scriptInterval}
                  onChange={(e) => setScriptInterval(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                >
                  <option value={5}>Every 5 minutes</option>
                  <option value={15}>Every 15 minutes (Recommended)</option>
                  <option value={30}>Every 30 minutes</option>
                  <option value={60}>Every hour</option>
                </select>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={scriptCreateDrafts}
                  onChange={(e) => setScriptCreateDrafts(e.target.checked)}
                  className="h-4 w-4 accent-sky-500"
                />
                <span>Auto-create safe Gmail reply drafts (never sends automatically)</span>
              </label>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-xs text-slate-400">
              <p className="font-semibold text-white">3-Step Deploy (2 Minutes)</p>
              <ol className="mt-1.5 space-y-1">
                <li>
                  1. Open{' '}
                  <a
                    href="https://script.google.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sky-300 hover:underline"
                  >
                    script.google.com
                  </a>{' '}
                  signed into Slot {scriptSlot}.
                </li>
                <li>2. Paste the generated script into <code className="text-sky-300">Code.gs</code> and save.</li>
                <li>3. Open <strong className="text-slate-200">Triggers → Add Trigger</strong> → <code className="text-sky-300">runPersonalOsTriage</code> → Time-driven (every {scriptInterval} min).</li>
              </ol>
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 lg:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Generated <code className="text-sky-300">Code.gs</code> (Slot {scriptSlot})
                </h3>
                <p className="text-[11px] text-slate-400">
                  Idempotent: labels processed threads <code className="text-sky-300">PersonalOS/Triaged</code> so they never loop.
                </p>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => void onCopyWithFeedback('apps_script', generatedAppsScript)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{copiedKey === 'apps_script' ? 'Copied Script!' : 'Copy Code.gs'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadScript(`personal-os-slot-${scriptSlot}.gs`, generatedAppsScript)
                  }
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download</span>
                </button>
              </div>
            </div>

            <pre className="scrollbar-thin max-h-[460px] flex-1 overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-4 text-[11px] leading-relaxed text-sky-100">
              {generatedAppsScript}
            </pre>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 3: UNIVERSAL WEBHOOK HUB & LIVE PIPELINE TESTER              */}
      {/* ================================================================= */}
      {subTab === 'webhooks' && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* LEFT: Endpoint Contract & Simulator */}
          <div className="space-y-5 lg:col-span-6">
            <section className="rounded-2xl border border-indigo-500/30 bg-indigo-950/20 p-5 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Universal Incoming Webhook Endpoint
                  </h3>
                  <p className="mt-1 text-slate-400">
                    Plug Google Workspace Studio, Apps Script, Android Tasker / Nothing OS routines, n8n, Zapier, or smart-home sensors into one secure endpoint.
                  </p>
                </div>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                    automationContract?.webhookSecretConfigured
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                  }`}
                >
                  {automationContract?.webhookSecretConfigured
                    ? 'Live Secret Active'
                    : 'Fail-Closed (Simulator Ready)'}
                </span>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2">
                <code className="truncate font-mono text-sky-300">{liveWebhookUrl}</code>
                <button
                  type="button"
                  onClick={() => void onCopyWithFeedback('webhook_url', liveWebhookUrl)}
                  className="shrink-0 cursor-pointer rounded-md border border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-800"
                >
                  {copiedKey === 'webhook_url' ? 'Copied' : 'Copy URL'}
                </button>
              </div>

              <details className="flow-disclosure mt-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <summary className="cursor-pointer font-semibold text-sky-300">
                  Copy cURL Test &amp; Verification Handshake Contract
                </summary>
                <div className="mt-2.5 space-y-2">
                  <p className="text-[11px] text-slate-400">
                    {automationContract?.verificationHandshake ||
                      'Authorized POST {"type":"verification"} returns 200 OK; unauthorized requests fail closed with 401.'}
                  </p>
                  <pre className="scrollbar-thin overflow-x-auto rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-[11px] text-sky-100">
                    {curlSnippet}
                  </pre>
                  <button
                    type="button"
                    onClick={() => void onCopyWithFeedback('webhook_curl', curlSnippet)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-800"
                  >
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    <span>{copiedKey === 'webhook_curl' ? 'Copied cURL' : 'Copy cURL'}</span>
                  </button>
                </div>
              </details>
            </section>

            {/* Live Pipeline Simulator */}
            <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <h3 className="text-sm font-semibold text-white">
                Test Any External Trigger Right Now
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Pick a preset or customize a payload to verify end-to-end ingestion into your live feed and turn incoming signals into Reminders.
              </p>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {SIM_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="cursor-pointer rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-sky-500/40 hover:text-white"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSimulateSubmit} className="mt-4 space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor={simSourceId} className="block text-[11px] font-medium text-slate-300">
                      Source Connector
                    </label>
                    <input
                      id={simSourceId}
                      type="text"
                      value={simSource}
                      onChange={(e) => setSimSource(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor={simTypeId} className="block text-[11px] font-medium text-slate-300">
                      Event Type
                    </label>
                    <select
                      id={simTypeId}
                      value={simType}
                      onChange={(e) => setSimType(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
                    >
                      <option value="email_alert">email_alert</option>
                      <option value="meeting_prep">meeting_prep</option>
                      <option value="reminder_trigger">reminder_trigger</option>
                      <option value="goal_checkin">goal_checkin</option>
                      <option value="device_signal">device_signal</option>
                      <option value="workspace_studio_flow">workspace_studio_flow</option>
                    </select>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor={simSlotId} className="block text-[11px] font-medium text-slate-300">
                      Account Slot
                    </label>
                    <select
                      id={simSlotId}
                      value={simSlot}
                      onChange={(e) => setSimSlot(Number(e.target.value) as AccountSlot)}
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
                    >
                      {([1, 2, 3] as AccountSlot[]).map((s) => (
                        <option key={s} value={s}>
                          Slot {s} ({slotLabels[s]})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor={simPriorityId} className="block text-[11px] font-medium text-slate-300">
                      Priority
                    </label>
                    <select
                      id={simPriorityId}
                      value={simPriority}
                      onChange={(e) => setSimPriority(e.target.value as PriorityLevel)}
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
                    >
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor={simTitleId} className="block text-[11px] font-medium text-slate-300">
                    Event Title
                  </label>
                  <input
                    id={simTitleId}
                    type="text"
                    required
                    maxLength={200}
                    value={simTitle}
                    onChange={(e) => setSimTitle(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                </div>

                <div>
                  <label htmlFor={simNotesId} className="block text-[11px] font-medium text-slate-300">
                    Context / Notes
                  </label>
                  <textarea
                    id={simNotesId}
                    rows={2}
                    maxLength={600}
                    value={simNotes}
                    onChange={(e) => setSimNotes(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={simulatingEvent}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{simulatingEvent ? 'Sending Signal...' : 'Fire Test Webhook Event'}</span>
                </button>
              </form>
            </section>
          </div>

          {/* RIGHT: Live Incoming Automation Event Feed */}
          <section className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 lg:col-span-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Radio className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-white">Live Incoming Event Log</h3>
              </div>
              <button
                type="button"
                disabled={loadingEvents}
                onClick={() => void onRefreshEvents()}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loadingEvents ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Refresh</span>
              </button>
            </div>

            {automationEvents.length > 0 ? (
              <ul className="space-y-2.5">
                {automationEvents.map((ev) => (
                  <li
                    key={ev.id}
                    className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/75 p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md border border-sky-500/35 bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] text-sky-200">
                          {ev.source}
                        </span>
                        <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                          {ev.eventType}
                        </span>
                        {ev.accountSlot && (
                          <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                            Slot {ev.accountSlot} ({slotLabels[ev.accountSlot]})
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-500">
                        {new Date(ev.receivedAt).toLocaleTimeString()}
                      </span>
                    </div>

                    <p className="font-semibold text-white">{ev.title}</p>
                    {ev.notes && <p className="text-[11px] text-slate-400">{ev.notes}</p>}

                    <div className="flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2">
                      <span className="text-[10px] uppercase text-slate-500">
                        {ev.kind} • {ev.priority} priority
                      </span>
                      <button
                        type="button"
                        onClick={() => onConvertEventToReminder(ev)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                      >
                        <BellPlus className="h-3 w-3" aria-hidden="true" />
                        <span>Turn into Reminder</span>
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 p-8 text-center">
                <Webhook className="h-8 w-8 text-slate-600" aria-hidden="true" />
                <p className="mt-3 text-sm font-semibold text-white">No webhook signals yet</p>
                <p className="mt-1 max-w-sm text-xs text-slate-400">
                  Click <strong className="text-slate-200">Fire Test Webhook Event</strong> on the left to watch an external automation signal flow into your Personal OS in real time.
                </p>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
