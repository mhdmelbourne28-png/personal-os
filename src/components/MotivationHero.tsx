import { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  ChevronRight,
  Clock,
  Download,
  Heart,
  RefreshCw,
  Scale,
  Sparkles,
  TrendingUp,
  Volume2,
} from 'lucide-react';
import { DEFAULT_MORNING_AFFIRMATIONS } from '../services/morningRitual';

export type AutoSyncIntervalMinutes = 0 | 10 | 12 | 15;

interface MotivationHeroProps {
  userName?: string | null;
  affirmationsDone: number;
  affirmationsTotal: number;
  todosDone: number;
  todosTotal: number;
  readinessScore?: number;
  liveAccountsCount: number;
  savedAccountsCount: number;
  autoSyncMinutes: AutoSyncIntervalMinutes;
  onChangeAutoSyncMinutes: (mins: AutoSyncIntervalMinutes) => void;
  nextAutoSyncAt: number | null;
  lastAutoSyncAt: string | null;
  syncingAll: boolean;
  onSyncAllLive: () => void;
  onOpenAccounts: () => void;
  onOpenInstallApp: () => void;
  affirmationsList?: string[];
}

function daysUntil(isoDate: string): number {
  const target = new Date(`${isoDate}T00:00:00`).getTime();
  const diff = Math.ceil((target - Date.now()) / (24 * 60 * 60 * 1000));
  return Math.max(0, diff);
}

function formatCountdown(targetMs: number | null, nowMs: number): string {
  if (!targetMs) return 'Paused';
  const remainingSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const m = Math.floor(remainingSec / 60);
  const s = remainingSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good Morning';
  if (h < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export function MotivationHero({
  userName,
  affirmationsDone,
  affirmationsTotal,
  todosDone,
  todosTotal,
  readinessScore,
  liveAccountsCount,
  savedAccountsCount,
  autoSyncMinutes,
  onChangeAutoSyncMinutes,
  nextAutoSyncAt,
  lastAutoSyncAt,
  syncingAll,
  onSyncAllLive,
  onOpenAccounts,
  onOpenInstallApp,
  affirmationsList,
}: MotivationHeroProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [lineIndex, setLineIndex] = useState(() => new Date().getDate() % 10);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const lines =
    affirmationsList && affirmationsList.length > 0
      ? affirmationsList
      : DEFAULT_MORNING_AFFIRMATIONS;
  const activeLine = lines[lineIndex % lines.length] || DEFAULT_MORNING_AFFIRMATIONS[0];

  // Daily Momentum Score (0-100): Affirmations (35%) + Today's To-Dos (35%) + Readiness (15%) + Sync (15%)
  const momentumScore = useMemo(() => {
    const affPct = affirmationsTotal > 0 ? Math.min(1, affirmationsDone / affirmationsTotal) : 0;
    const todoPct = todosTotal > 0 ? Math.min(1, todosDone / todosTotal) : 0.4;
    const bodyPct = readinessScore ? Math.min(1, readinessScore / 100) : 0.78;
    const syncPct = liveAccountsCount > 0 ? Math.min(1, liveAccountsCount / 3) : savedAccountsCount > 0 ? 0.5 : 0.25;
    return Math.round(affPct * 35 + todoPct * 35 + bodyPct * 15 + syncPct * 15);
  }, [affirmationsDone, affirmationsTotal, todosDone, todosTotal, readinessScore, liveAccountsCount, savedAccountsCount]);

  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (momentumScore / 100) * ringCircumference;

  const firstName = userName?.split(' ')[0] || 'Commander';

  const pillars = useMemo(
    () => [
      {
        area: 'Health',
        target: '75 kgs Ideal Body',
        countdown: `${daysUntil('2027-05-19').toLocaleString()} days`,
        dateLabel: '19 May 2027 • Surya Namskar',
        icon: Scale,
        accent: 'text-emerald-300 border-emerald-500/25',
      },
      {
        area: 'Relationships',
        target: 'Kinjal, Teertha & Jianshi',
        countdown: 'Daily Anchor',
        dateLabel: 'Warmth, Romance & Presence',
        icon: Heart,
        accent: 'text-rose-200 border-rose-400/25',
      },
      {
        area: 'Career',
        target: 'AI Consultant & YouTube',
        countdown: `${daysUntil('2028-12-31').toLocaleString()} days`,
        dateLabel: '31 Dec 2028 • 10X Value',
        icon: Briefcase,
        accent: 'text-[#e5c178] border-[#d8a84e]/30',
      },
      {
        area: 'Money',
        target: '200,000 AUD / month',
        countdown: `${daysUntil('2032-03-28').toLocaleString()} days`,
        dateLabel: '28 Mar 2032 • Freedom',
        icon: TrendingUp,
        accent: 'text-teal-200 border-teal-400/25',
      },
    ],
    []
  );

  function handleSpeakLine() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(activeLine);
    utter.rate = 0.96;
    window.speechSynthesis.speak(utter);
  }

  return (
    <section
      aria-label="Daily Motivation and Auto-Sync Command Banner"
      className="atelier-surface relative overflow-hidden rounded-3xl p-5 sm:p-7"
    >
      {/* Subtle warm editorial corner glow — no neon */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#d8a84e]/[0.07] blur-3xl"
      />

      {/* Top Row: Greeting + Daily Momentum Ring */}
      <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-2xl space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d8a84e]/35 bg-[#d8a84e]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#f4dfb4]">
              <Sparkles className="h-3 w-3 text-[#d8a84e]" aria-hidden="true" />
              <span>HRCM™ Mastery Command</span>
            </span>
            <span className="atelier-mono text-xs text-slate-400">
              {new Date().toLocaleDateString(undefined, {
                weekday: 'long',
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}
            </span>
          </div>

          <h2 className="atelier-display-title text-2xl sm:text-3xl">
            {getGreeting()}, {firstName}. Build Your 10X Day.
          </h2>

          {/* Rotating HRCM Power Line */}
          <div className="atelier-well flex flex-col gap-2.5 rounded-2xl p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs italic leading-relaxed text-[#ece6da]">
              &ldquo;{activeLine}&rdquo;
            </p>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={handleSpeakLine}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/[0.1] bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/[0.08]"
              >
                <Volume2 className="h-3 w-3 text-[#d8a84e]" aria-hidden="true" />
                <span>Speak</span>
              </button>
              <button
                type="button"
                onClick={() => setLineIndex((i) => (i + 1) % lines.length)}
                className="inline-flex cursor-pointer items-center gap-0.5 rounded-lg border border-white/[0.1] bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:bg-white/[0.08]"
              >
                <span>Next</span>
                <ChevronRight className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* SVG Daily Momentum Ring */}
        <div className="flex shrink-0 items-center gap-4 self-start rounded-2xl border border-white/[0.08] bg-[#0d0e11]/90 px-4 py-3.5 lg:self-center">
          <div className="relative h-24 w-24 shrink-0">
            <svg viewBox="0 0 100 100" className="h-24 w-24 -rotate-90" role="img" aria-label={`Daily Momentum ${momentumScore} percent`}>
              <circle
                cx="50"
                cy="50"
                r={ringRadius}
                fill="none"
                stroke="rgba(245,242,235,0.08)"
                strokeWidth="7"
              />
              <circle
                cx="50"
                cy="50"
                r={ringRadius}
                fill="none"
                stroke="#d8a84e"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                className="transition-[stroke-dashoffset] duration-700"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="atelier-mono text-xl font-bold text-slate-100">{momentumScore}%</span>
              <span className="text-[9px] font-semibold uppercase tracking-widest text-[#d8a84e]">
                Momentum
              </span>
            </div>
          </div>

          <div className="space-y-1 text-xs">
            <p className="font-semibold text-slate-100">Daily Frequency</p>
            <p className="text-slate-400">
              Affirmations: <strong className="text-slate-200">{affirmationsDone}/{affirmationsTotal}</strong>
            </p>
            <p className="text-slate-400">
              To-Dos: <strong className="text-slate-200">{todosDone}/{todosTotal}</strong>
            </p>
            <p className="text-slate-400">
              Live Accounts: <strong className="text-emerald-300">{liveAccountsCount}/3</strong>
            </p>
          </div>
        </div>
      </div>

      {/* 4 HRCM™ North-Star Destiny Countdowns */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {pillars.map((p) => {
          const Icon = p.icon;
          return (
            <div
              key={p.area}
              className={`atelier-well flex flex-col justify-between gap-2 rounded-2xl border p-3.5 ${p.accent}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em]">
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{p.area}</span>
                </span>
                <span className="atelier-mono rounded-md bg-white/[0.05] px-2 py-0.5 text-[11px] font-semibold text-slate-100">
                  {p.countdown}
                </span>
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-100">{p.target}</p>
                <p className="text-[11px] text-slate-400">{p.dateLabel}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Live 3-Account Auto-Sync Heartbeat & App Install Bar */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-[#0e0e11] px-3 py-1.5">
            <span
              className={`h-2 w-2 rounded-full ${
                liveAccountsCount > 0 && autoSyncMinutes > 0
                  ? 'bg-emerald-400'
                  : savedAccountsCount > 0
                    ? 'bg-[#d8a84e]'
                    : 'bg-slate-600'
              }`}
              aria-hidden="true"
            />
            <span className="font-medium text-slate-200">3-Account Auto-Sync</span>
            <select
              aria-label="Automatic 3-account re-sync interval"
              value={autoSyncMinutes}
              onChange={(e) =>
                onChangeAutoSyncMinutes(Number(e.target.value) as AutoSyncIntervalMinutes)
              }
              className="rounded-md border border-white/[0.1] bg-[#16171d] px-2 py-0.5 text-xs font-semibold text-[#f4dfb4] focus:border-[#d8a84e] focus:outline-none"
            >
              <option value={10}>Every 10 min</option>
              <option value={12}>Every 12 min</option>
              <option value={15}>Every 15 min</option>
              <option value={0}>Manual Only</option>
            </select>
          </div>

          <span className="atelier-mono inline-flex items-center gap-1.5 text-[11px] text-slate-400">
            <Clock className="h-3.5 w-3.5 text-[#d8a84e]" aria-hidden="true" />
            {autoSyncMinutes === 0 ? (
              <span>Auto-sync paused</span>
            ) : liveAccountsCount > 0 ? (
              <span>Next auto-sync in {formatCountdown(nextAutoSyncAt, nowMs)}</span>
            ) : (
              <span>Connect accounts once to start {autoSyncMinutes}m auto-sync</span>
            )}
          </span>

          {lastAutoSyncAt && (
            <span className="text-[11px] text-slate-500">
              Last synced {new Date(lastAutoSyncAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {liveAccountsCount > 0 ? (
            <button
              type="button"
              disabled={syncingAll}
              onClick={onSyncAllLive}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/[0.09] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[#d8a84e] ${syncingAll ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{syncingAll ? 'Syncing All...' : `Sync All Live (${liveAccountsCount})`}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAccounts}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#d8a84e]/40 bg-[#d8a84e]/10 px-3 py-1.5 text-xs font-medium text-[#f4dfb4] transition hover:bg-[#d8a84e]/20"
            >
              <RefreshCw className="h-3.5 w-3.5 text-[#d8a84e]" aria-hidden="true" />
              <span>Reconnect 3 Accounts</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenInstallApp}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#d8a84e] px-3.5 py-1.5 text-xs font-semibold text-[#0a0a0c] transition hover:bg-[#e5bc6c]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Install App (Android &amp; PC)</span>
          </button>
        </div>
      </div>
    </section>
  );
}
