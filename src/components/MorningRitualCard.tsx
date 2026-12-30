import { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Circle,
  Dumbbell,
  Flame,
  Plus,
  RotateCcw,
  Save,
  Settings2,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Volume2,
  Watch,
} from 'lucide-react';
import type { CoachingPlan, HealthLog } from '../types';
import {
  DEFAULT_MORNING_AFFIRMATIONS,
  DEFAULT_MORNING_RITUAL,
  formatWakeTimeShort,
  getHrcmSlotMetadata,
  HRCM_RULE_4_TIP,
  HRCM_RULE_4_TIP_TITLE,
  MAX_AFFIRMATION_LENGTH,
  type HrcmArea,
  type HrcmFrequencyType,
  type MorningRitualConfig,
} from '../services/morningRitual';

export interface PhoneSyncResult {
  date: string;
  wakeUpTimeIso: string;
  readinessScore: number;
  band: 'peak' | 'steady' | 'recover';
  workoutRecommendation: {
    title: string;
    intensity: string;
    durationMinutes: number;
    reason: string;
  };
  affirmations: string[];
  notificationTitle: string;
  notificationBody: string;
  firestoreSynced: boolean;
}

interface MorningRitualCardProps {
  config: MorningRitualConfig;
  latestHealth: HealthLog | undefined;
  coachingPlan: CoachingPlan | null;
  saving: boolean;
  triggeringWake: boolean;
  lastSyncResult: PhoneSyncResult | null;
  onSaveConfig: (next: MorningRitualConfig) => Promise<void>;
  onTriggerWakeUpSync: () => Promise<void>;
  onOpenFitness: () => void;
  onCompletedCountChange?: (completed: number, total: number) => void;
}

const AREA_ACCENT_STYLES: Record<HrcmArea, string> = {
  Health: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  Relationships: 'border-rose-400/30 bg-rose-400/10 text-rose-200',
  Career: 'border-[#D8A84E]/35 bg-[#D8A84E]/10 text-[#E5C178]',
  Money: 'border-teal-400/30 bg-teal-400/10 text-teal-200',
};

const FREQ_STYLES: Record<HrcmFrequencyType, string> = {
  Maintenance: 'border-[#2E303A] bg-[#16171C] text-[#A4A7B2]',
  'Goal-Achieving': 'border-[#D8A84E]/30 bg-[#1B1914] text-[#D8A84E]',
  Action: 'border-emerald-500/25 bg-[#121A17] text-emerald-300',
};

export function MorningRitualCard({
  config,
  latestHealth,
  coachingPlan,
  saving,
  triggeringWake,
  lastSyncResult,
  onSaveConfig,
  onTriggerWakeUpSync,
  onOpenFitness,
  onCompletedCountChange,
}: MorningRitualCardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<MorningRitualConfig>(config);
  const [newAffirmation, setNewAffirmation] = useState('');
  const [checkedIndices, setCheckedIndices] = useState<Record<number, boolean>>({});
  const [speaking, setSpeaking] = useState(false);
  const [areaFilter, setAreaFilter] = useState<'ALL' | HrcmArea>('ALL');

  useEffect(() => {
    setDraft(config);
  }, [config]);

  const wakeIso = lastSyncResult?.wakeUpTimeIso || config.lastWakeUpIso;
  const completedCount = Object.values(checkedIndices).filter(Boolean).length;
  const totalCount = config.affirmations.length;
  const activeRule4Tip = config.rule4Tip?.trim() || HRCM_RULE_4_TIP;

  useEffect(() => {
    onCompletedCountChange?.(completedCount, totalCount);
  }, [completedCount, totalCount, onCompletedCountChange]);

  const activeWorkoutTitle =
    lastSyncResult?.workoutRecommendation.title ||
    coachingPlan?.workoutRecommendation.title ||
    config.preferredExercise;
  const activeWorkoutMeta = lastSyncResult
    ? `${lastSyncResult.workoutRecommendation.intensity} • ${lastSyncResult.workoutRecommendation.durationMinutes} min • Readiness ${lastSyncResult.readinessScore}`
    : coachingPlan
      ? `${coachingPlan.workoutRecommendation.intensity} • ${coachingPlan.workoutRecommendation.durationMinutes} min • Readiness ${coachingPlan.readinessScore}`
      : latestHealth
        ? `Sleep ${latestHealth.sleepHours}h • RHR ${latestHealth.restingHeartRate} bpm`
        : 'Scales automatically to your sleep & resting HR';

  const hasExactHrcmPlaybook =
    config.affirmations.length === DEFAULT_MORNING_AFFIRMATIONS.length &&
    config.affirmations.every((line, i) => line.trim() === DEFAULT_MORNING_AFFIRMATIONS[i]);

  function toggleChecked(idx: number) {
    setCheckedIndices((prev) => ({ ...prev, [idx]: !prev[idx] }));
  }

  function handleSpeakAffirmations() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const spokenText = [
      'Good morning. Quick Rule 4 Frequency Tip: Stand up in a powerful, open posture, take a couple of energizing breaths, feel genuine gratitude first, and speak all 10 affirmations aloud with high vocal energy.',
      `Today's workout focus is ${activeWorkoutTitle}.`,
      ...config.affirmations,
    ].join(' ... ');
    const utterance = new SpeechSynthesisUtterance(spokenText);
    utterance.rate = 0.94;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  }

  function handleAddAffirmation() {
    const clean = newAffirmation.trim();
    if (!clean) return;
    setDraft((prev) => ({
      ...prev,
      affirmations: [...prev.affirmations, clean.slice(0, MAX_AFFIRMATION_LENGTH)].slice(0, 10),
    }));
    setNewAffirmation('');
  }

  function handleRemoveAffirmation(index: number) {
    setDraft((prev) => ({
      ...prev,
      affirmations: prev.affirmations.filter((_, i) => i !== index),
    }));
  }

  function handleLoadHrcmPlaybookIntoDraft() {
    setDraft((prev) => ({
      ...prev,
      preferredExercise: DEFAULT_MORNING_RITUAL.preferredExercise,
      affirmations: [...DEFAULT_MORNING_AFFIRMATIONS],
      rule4Tip: HRCM_RULE_4_TIP,
    }));
  }

  async function handleSave() {
    await onSaveConfig({
      ...draft,
      affirmations:
        draft.affirmations.length > 0 ? draft.affirmations : [...DEFAULT_MORNING_AFFIRMATIONS],
      rule4Tip: draft.rule4Tip?.trim() || HRCM_RULE_4_TIP,
    });
    setEditing(false);
  }

  return (
    <section
      aria-labelledby="morning-ritual-heading"
      className="atelier-surface rounded-2xl p-5 sm:p-6"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#25262E] pb-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#D8A84E]/35 bg-[#D8A84E]/10 text-[#D8A84E]">
            <Sun className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3
                id="morning-ritual-heading"
                className="font-display text-lg font-medium tracking-tight text-[#F6F5F0]"
              >
                Morning Wake-Up &amp; 10 HRCM™ Affirmations
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-300">
                <Watch className="h-3 w-3" aria-hidden="true" />
                <span>Wake: {formatWakeTimeShort(wakeIso)}</span>
              </span>
            </div>
            <p className="mt-1 text-xs text-[#9C9FA9]">
              Auto-triggered from your Nothing Smartwatch sleep end time ({config.windowStart}–{config.windowEnd}) • Balanced across Health, Relationships, Career &amp; Money (3 Maintenance · 4 Goal-Achieving · 3 Action).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSpeakAffirmations}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#2C2D37] bg-[#16171C] px-3 py-1.5 text-xs font-medium text-[#E8E6DF] transition hover:border-[#D8A84E]/50 hover:text-white"
          >
            <Volume2 className="h-3.5 w-3.5 text-[#D8A84E]" aria-hidden="true" />
            <span>{speaking ? 'Stop Audio' : 'Read All 10 Aloud'}</span>
          </button>
          <button
            type="button"
            onClick={() => void onTriggerWakeUpSync()}
            disabled={triggeringWake}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#D8A84E]/40 bg-[#D8A84E]/15 px-3 py-1.5 text-xs font-semibold text-[#F0D395] transition hover:bg-[#D8A84E]/25 disabled:opacity-60"
          >
            <Bell className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{triggeringWake ? 'Syncing Wake-Up...' : 'Simulate Watch Wake-Up'}</span>
          </button>
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#2C2D37] bg-[#16171C] px-3 py-1.5 text-xs font-medium text-[#B8BBC6] transition hover:border-[#3D3F4D] hover:text-white"
          >
            <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{editing ? 'Close Editor' : 'Customize (10 Slots)'}</span>
          </button>
        </div>
      </div>

      {/* Live Watch Notification Preview Banner */}
      {lastSyncResult && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-100"
        >
          <div className="flex items-center gap-2 font-semibold text-emerald-300">
            <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{lastSyncResult.notificationTitle}</span>
          </div>
          <p className="mt-1 text-[#DCE2DF]">{lastSyncResult.notificationBody}</p>
        </div>
      )}

      {/* Quick Rule 4 Frequency Tip Banner — Positioned right before starting affirmations */}
      {!editing && (
        <div className="mt-4 rounded-xl border border-[#D8A84E]/35 bg-[#171510] px-4 py-3.5">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#D8A84E]/35 bg-[#D8A84E]/15 text-[#D8A84E]">
              <Flame className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#D8A84E]">
                  {HRCM_RULE_4_TIP_TITLE}
                </p>
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#9C9FA9]">
                  Before Line 1
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#F1EFE8]">{activeRule4Tip}</p>
            </div>
          </div>
        </div>
      )}

      {/* Main Ritual Grid */}
      {!editing ? (
        <div className="mt-4 grid gap-4 lg:grid-cols-12">
          {/* Left (8 cols): 10 HRCM Affirmations Checklist */}
          <div className="atelier-well rounded-xl p-4 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 text-[#D8A84E]" aria-hidden="true" />
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#E5C178]">
                  HRCM™ Daily Affirmations ({completedCount}/{totalCount})
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filter affirmations by HRCM area">
                {(['ALL', 'Health', 'Relationships', 'Career', 'Money'] as const).map((area) => (
                  <button
                    key={area}
                    type="button"
                    onClick={() => setAreaFilter(area)}
                    className={`cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                      areaFilter === area
                        ? 'bg-[#D8A84E] text-[#0A0A0C]'
                        : 'border border-[#262730] bg-[#131418] text-[#9C9FA9] hover:text-white'
                    }`}
                  >
                    {area === 'ALL' ? 'All 10' : area}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-2.5">
              <progress
                className="os-progress"
                value={completedCount}
                max={Math.max(1, totalCount)}
                aria-label="Daily affirmations completion progress"
              />
            </div>

            {!hasExactHrcmPlaybook && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#D8A84E]/30 bg-[#1B1914] px-3 py-2 text-[11px] text-[#E5C178]">
                <span>Want to sync your official 10 HRCM™ Playbook affirmations to Firestore?</span>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    void onSaveConfig({
                      ...config,
                      preferredExercise: DEFAULT_MORNING_RITUAL.preferredExercise,
                      affirmations: [...DEFAULT_MORNING_AFFIRMATIONS],
                      rule4Tip: HRCM_RULE_4_TIP,
                    })
                  }
                  className="cursor-pointer rounded-md bg-[#D8A84E] px-2.5 py-1 text-[11px] font-semibold text-[#0A0A0C] hover:bg-[#E5C178] disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Sync 10 HRCM™ Slots Now'}
                </button>
              </div>
            )}

            <ul className="mt-3 space-y-2">
              {config.affirmations.map((line, idx) => {
                const meta = getHrcmSlotMetadata(line, idx);
                if (areaFilter !== 'ALL' && meta?.area !== areaFilter) {
                  return null;
                }
                const done = Boolean(checkedIndices[idx]);
                return (
                  <li key={`${idx}-${line.slice(0, 18)}`}>
                    <button
                      type="button"
                      onClick={() => toggleChecked(idx)}
                      className={`flex w-full cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
                        done
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100'
                          : 'border-[#23242C] bg-[#121317] text-[#EEEDE7] hover:border-[#343642] hover:bg-[#17181E]'
                      }`}
                    >
                      {done ? (
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400"
                          aria-hidden="true"
                        />
                      ) : (
                        <Circle
                          className="mt-0.5 h-4 w-4 shrink-0 text-[#5D606E]"
                          aria-hidden="true"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[10px] text-[#7D808D]">
                            #{String(idx + 1).padStart(2, '0')}
                          </span>
                          {meta && (
                            <>
                              <span
                                className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${AREA_ACCENT_STYLES[meta.area]}`}
                              >
                                {meta.area}
                              </span>
                              <span
                                className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${FREQ_STYLES[meta.frequencyType]}`}
                              >
                                {meta.frequencyType}
                              </span>
                              <span className="text-[10px] text-[#8E929E]">{meta.focus}</span>
                            </>
                          )}
                        </div>
                        <p className={`text-xs leading-relaxed ${done ? 'line-through opacity-80' : ''}`}>
                          {line}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Right (4 cols): Wake-Up Exercise Plan + HRCM Playbook Balance + Watch Bridge */}
          <div className="flex flex-col justify-between gap-4 lg:col-span-4">
            <div className="atelier-well rounded-xl p-4">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D8A84E]">
                  Wake-Up Exercise Plan
                </p>
                <Dumbbell className="h-4 w-4 text-[#D8A84E]" aria-hidden="true" />
              </div>
              <p className="mt-2 font-display text-base font-medium text-[#F6F5F0]">
                {activeWorkoutTitle}
              </p>
              <p className="mt-1 text-xs text-[#9C9FA9]">{activeWorkoutMeta}</p>

              <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[#23242C] pt-3 text-[11px]">
                <div className="rounded-lg border border-[#23242C] bg-[#111216] px-2.5 py-2">
                  <p className="font-mono text-[10px] uppercase text-[#7D808D]">Health Target</p>
                  <p className="mt-0.5 font-medium text-[#F6F5F0]">75 kgs · May 2027</p>
                </div>
                <div className="rounded-lg border border-[#23242C] bg-[#111216] px-2.5 py-2">
                  <p className="font-mono text-[10px] uppercase text-[#7D808D]">Career Target</p>
                  <p className="mt-0.5 font-medium text-[#F6F5F0]">AI + YT · Dec 2028</p>
                </div>
                <div className="col-span-2 rounded-lg border border-[#23242C] bg-[#111216] px-2.5 py-2">
                  <p className="font-mono text-[10px] uppercase text-[#7D808D]">Freedom Horizon</p>
                  <p className="mt-0.5 font-medium text-[#E5C178]">
                    200,000 AUD / mo Passive · Mar 2032
                  </p>
                </div>
              </div>
            </div>

            <div className="atelier-well rounded-xl p-4 text-xs">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#B8BBC6]">
                Android Phone &amp; Watch Bridge
              </p>
              <p className="mt-1.5 text-[11px] leading-relaxed text-[#9C9FA9]">
                When your Nothing Smartwatch finishes a sleep session via Android Health Connect, your Companion App posts wake time here, fires a watch-mirrored Rule 4 + Surya Namskar alert, and updates your Home-Screen Widget automatically.
              </p>
              <button
                type="button"
                onClick={onOpenFitness}
                className="mt-3 inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#D8A84E] hover:text-[#E5C178]"
              >
                <span>Open Fitness Coach &amp; Watch Sync →</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Editor Mode */
        <div className="atelier-well mt-4 space-y-4 rounded-xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#25262E] pb-3">
            <div>
              <p className="text-xs font-semibold text-[#F6F5F0]">
                Customize Wake Window, Quick Rule 4 Tip &amp; 10 Affirmation Slots
              </p>
              <p className="text-[11px] text-[#9C9FA9]">
                Each slot supports up to {MAX_AFFIRMATION_LENGTH} characters and syncs directly to Firestore + your Android Watch Companion.
              </p>
            </div>
            <button
              type="button"
              onClick={handleLoadHrcmPlaybookIntoDraft}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#D8A84E]/40 bg-[#D8A84E]/15 px-3 py-1.5 text-xs font-semibold text-[#F0D395] transition hover:bg-[#D8A84E]/25"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Load 10 HRCM™ Playbook Affirmations</span>
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-xs">
              <span className="text-[#9C9FA9]">Wake Window Start</span>
              <input
                type="time"
                value={draft.windowStart}
                onChange={(e) => setDraft((p) => ({ ...p, windowStart: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-[#2C2D37] bg-[#111216] px-3 py-2 text-xs text-white"
              />
            </label>
            <label className="block text-xs">
              <span className="text-[#9C9FA9]">Wake Window End</span>
              <input
                type="time"
                value={draft.windowEnd}
                onChange={(e) => setDraft((p) => ({ ...p, windowEnd: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-[#2C2D37] bg-[#111216] px-3 py-2 text-xs text-white"
              />
            </label>
            <label className="block text-xs">
              <span className="text-[#9C9FA9]">Default Morning Workout</span>
              <input
                type="text"
                maxLength={80}
                value={draft.preferredExercise}
                onChange={(e) => setDraft((p) => ({ ...p, preferredExercise: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-[#2C2D37] bg-[#111216] px-3 py-2 text-xs text-white"
              />
            </label>
          </div>

          <label className="block text-xs">
            <span className="font-medium text-[#E5C178]">{HRCM_RULE_4_TIP_TITLE}</span>
            <textarea
              rows={2}
              maxLength={500}
              value={draft.rule4Tip ?? HRCM_RULE_4_TIP}
              onChange={(e) => setDraft((p) => ({ ...p, rule4Tip: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-[#D8A84E]/35 bg-[#171510] px-3 py-2 text-xs leading-relaxed text-[#F6F5F0]"
            />
          </label>

          <div className="space-y-2.5">
            <p className="text-xs font-medium text-[#E8E6DF]">
              Your 10 Customizable Affirmation Slots ({draft.affirmations.length}/10)
            </p>
            {draft.affirmations.map((line, i) => {
              const meta = getHrcmSlotMetadata(line, i);
              return (
                <div
                  key={i}
                  className="rounded-xl border border-[#25262E] bg-[#111216] p-2.5"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[10px] font-semibold text-[#D8A84E]">
                        SLOT {String(i + 1).padStart(2, '0')}
                      </span>
                      {meta && (
                        <span className="text-[10px] text-[#9C9FA9]">
                          {meta.area} • {meta.frequencyType} ({meta.focus})
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-[#7D808D]">
                        {line.length}/{MAX_AFFIRMATION_LENGTH}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveAffirmation(i)}
                        aria-label={`Remove affirmation ${i + 1}`}
                        className="inline-flex cursor-pointer items-center justify-center rounded-md border border-[#2C2D37] bg-[#16171C] p-1 text-[#9C9FA9] hover:border-rose-500/40 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    maxLength={MAX_AFFIRMATION_LENGTH}
                    value={line}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraft((p) => ({
                        ...p,
                        affirmations: p.affirmations.map((item, idx) => (idx === i ? val : item)),
                      }));
                    }}
                    aria-label={`Affirmation ${i + 1}`}
                    className="w-full rounded-lg border border-[#2C2D37] bg-[#0D0E12] px-3 py-1.5 text-xs leading-relaxed text-white focus:border-[#D8A84E]/60 focus:outline-none"
                  />
                </div>
              );
            })}

            {draft.affirmations.length < 10 && (
              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  maxLength={MAX_AFFIRMATION_LENGTH}
                  placeholder="Add a custom morning affirmation (up to 360 chars)..."
                  value={newAffirmation}
                  onChange={(e) => setNewAffirmation(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddAffirmation();
                    }
                  }}
                  className="flex-1 rounded-lg border border-[#2C2D37] bg-[#0D0E12] px-3 py-2 text-xs text-white placeholder:text-[#6B6E7A]"
                />
                <button
                  type="button"
                  onClick={handleAddAffirmation}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#D8A84E]/40 bg-[#D8A84E]/15 px-3 py-2 text-xs font-medium text-[#F0D395] hover:bg-[#D8A84E]/25"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add</span>
                </button>
              </div>
            )}
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-[#C6C9D2]">
            <input
              type="checkbox"
              checked={draft.autoCreateReminder}
              onChange={(e) => setDraft((p) => ({ ...p, autoCreateReminder: e.target.checked }))}
              className="h-4 w-4 rounded border-[#2C2D37] bg-[#111216] accent-[#D8A84E]"
            />
            <span>Automatically save a daily high-priority exercise &amp; affirmations reminder when wake-up is detected</span>
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setDraft(config);
                setEditing(false);
              }}
              className="cursor-pointer rounded-lg border border-[#2C2D37] px-3 py-1.5 text-xs font-medium text-[#B8BBC6] hover:bg-[#191A21]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#D8A84E] px-4 py-1.5 text-xs font-semibold text-[#0A0A0C] transition hover:bg-[#E5C178] disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{saving ? 'Saving...' : 'Save Ritual to Cloud'}</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
