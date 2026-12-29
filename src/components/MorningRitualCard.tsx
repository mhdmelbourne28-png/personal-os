import { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Circle,
  Dumbbell,
  Plus,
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
  formatWakeTimeShort,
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
}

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
}: MorningRitualCardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<MorningRitualConfig>(config);
  const [newAffirmation, setNewAffirmation] = useState('');
  const [checkedIndices, setCheckedIndices] = useState<Record<number, boolean>>({});
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  const wakeIso = lastSyncResult?.wakeUpTimeIso || config.lastWakeUpIso;
  const completedCount = Object.values(checkedIndices).filter(Boolean).length;
  const totalCount = config.affirmations.length;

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
      `Good morning. Today's workout focus is ${activeWorkoutTitle}.`,
      ...config.affirmations,
    ].join(' ');
    const utterance = new SpeechSynthesisUtterance(spokenText);
    utterance.rate = 0.96;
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
      affirmations: [...prev.affirmations, clean.slice(0, 180)].slice(0, 10),
    }));
    setNewAffirmation('');
  }

  function handleRemoveAffirmation(index: number) {
    setDraft((prev) => ({
      ...prev,
      affirmations: prev.affirmations.filter((_, i) => i !== index),
    }));
  }

  async function handleSave() {
    await onSaveConfig({
      ...draft,
      affirmations:
        draft.affirmations.length > 0 ? draft.affirmations : [...DEFAULT_MORNING_AFFIRMATIONS],
    });
    setEditing(false);
  }

  return (
    <section
      aria-labelledby="morning-ritual-heading"
      className="rounded-2xl border border-amber-500/25 bg-gradient-to-br from-amber-500/10 via-slate-900/90 to-sky-500/10 p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/30">
            <Sun className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 id="morning-ritual-heading" className="text-base font-semibold text-white">
                Morning Wake-Up &amp; Affirmations Ritual
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                <Watch className="h-3 w-3" aria-hidden="true" />
                <span>Wake: {formatWakeTimeShort(wakeIso)}</span>
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-300">
              Triggered automatically from your Nothing Smartwatch sleep end time ({config.windowStart}–{config.windowEnd}) via the Android Companion App &amp; Home-Screen Widget.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSpeakAffirmations}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-amber-400/50 hover:text-white"
          >
            <Volume2 className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span>{speaking ? 'Stop Audio' : 'Read Aloud'}</span>
          </button>
          <button
            type="button"
            onClick={() => void onTriggerWakeUpSync()}
            disabled={triggeringWake}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-200 ring-1 ring-amber-400/40 transition hover:bg-amber-500/30 disabled:opacity-60"
          >
            <Bell className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{triggeringWake ? 'Syncing Wake-Up...' : 'Simulate Watch Wake-Up'}</span>
          </button>
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{editing ? 'Close Editor' : 'Customize'}</span>
          </button>
        </div>
      </div>

      {/* Live Watch Notification Preview Banner */}
      {lastSyncResult && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-xs text-sky-100"
        >
          <div className="flex items-center gap-2 font-semibold text-sky-200">
            <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{lastSyncResult.notificationTitle}</span>
          </div>
          <p className="mt-1 text-slate-200">{lastSyncResult.notificationBody}</p>
        </div>
      )}

      {/* Two-Column Daily Ritual Grid */}
      {!editing ? (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {/* Left: Affirmations Checklist */}
          <div className="rounded-xl border border-slate-800/90 bg-slate-950/60 p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-amber-300">
                Daily Affirmations ({completedCount}/{totalCount})
              </p>
              <Sparkles className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            </div>
            <ul className="mt-3 space-y-2">
              {config.affirmations.map((line, idx) => {
                const done = Boolean(checkedIndices[idx]);
                return (
                  <li key={`${idx}-${line.slice(0, 16)}`}>
                    <button
                      type="button"
                      onClick={() => toggleChecked(idx)}
                      className={`flex w-full cursor-pointer items-start gap-2.5 rounded-lg px-2 py-1.5 text-left text-xs transition ${
                        done
                          ? 'bg-emerald-500/10 text-emerald-200 line-through'
                          : 'text-slate-200 hover:bg-slate-900'
                      }`}
                    >
                      {done ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                      ) : (
                        <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                      )}
                      <span>{line}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Right: Wake-Up Exercise Action + Phone Widget Status */}
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-800/90 bg-slate-950/60 p-4">
            <div>
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-sky-300">
                  Wake-Up Exercise Plan
                </p>
                <Dumbbell className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              </div>
              <p className="mt-2 text-sm font-semibold text-white">{activeWorkoutTitle}</p>
              <p className="mt-1 text-xs text-slate-400">{activeWorkoutMeta}</p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3 text-xs text-slate-300">
              <p className="font-medium text-slate-200">Android Phone &amp; Watch Bridge</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                When your Android Companion App detects a finished sleep session in Health Connect, it sends your wake time here, fires a watch-mirrored reminder, and updates your Home-Screen Widget automatically.
              </p>
              <button
                type="button"
                onClick={onOpenFitness}
                className="mt-2 inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-sky-400 hover:text-sky-300"
              >
                <span>Open Fitness Coach &amp; Watch Sync</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Editor Mode */
        <div className="mt-4 space-y-4 rounded-xl border border-slate-800 bg-slate-950/80 p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-xs">
              <span className="text-slate-400">Wake Window Start</span>
              <input
                type="time"
                value={draft.windowStart}
                onChange={(e) => setDraft((p) => ({ ...p, windowStart: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              />
            </label>
            <label className="block text-xs">
              <span className="text-slate-400">Wake Window End</span>
              <input
                type="time"
                value={draft.windowEnd}
                onChange={(e) => setDraft((p) => ({ ...p, windowEnd: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              />
            </label>
            <label className="block text-xs">
              <span className="text-slate-400">Default Morning Workout</span>
              <input
                type="text"
                maxLength={80}
                value={draft.preferredExercise}
                onChange={(e) => setDraft((p) => ({ ...p, preferredExercise: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              />
            </label>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-300">
              Your Morning Affirmations ({draft.affirmations.length}/10)
            </p>
            {draft.affirmations.map((line, i) => (
              <div key={i} className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={180}
                  value={line}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDraft((p) => ({
                      ...p,
                      affirmations: p.affirmations.map((item, idx) => (idx === i ? val : item)),
                    }));
                  }}
                  aria-label={`Affirmation ${i + 1}`}
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveAffirmation(i)}
                  aria-label={`Remove affirmation ${i + 1}`}
                  className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-slate-800 bg-slate-900 p-2 text-slate-400 hover:border-rose-500/40 hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}

            {draft.affirmations.length < 10 && (
              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  maxLength={180}
                  placeholder="Add a custom morning affirmation..."
                  value={newAffirmation}
                  onChange={(e) => setNewAffirmation(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddAffirmation();
                    }
                  }}
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white placeholder:text-slate-500"
                />
                <button
                  type="button"
                  onClick={handleAddAffirmation}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-2 text-xs font-medium text-sky-200 hover:bg-sky-500/25"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add</span>
                </button>
              </div>
            )}
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={draft.autoCreateReminder}
              onChange={(e) => setDraft((p) => ({ ...p, autoCreateReminder: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-700 bg-slate-900 text-sky-500"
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
              className="cursor-pointer rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-sky-500 px-4 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{saving ? 'Saving...' : 'Save Ritual'}</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
