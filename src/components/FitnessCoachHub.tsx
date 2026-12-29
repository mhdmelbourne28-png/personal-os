import { useId, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileUp,
  Flame,
  HeartPulse,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Upload,
  Watch,
} from 'lucide-react';
import type { HealthConnectContract, HealthLog } from '../types';
import {
  buildBiometricSummary,
  buildSampleWatchCsv,
  buildSevenDayDemoWatchLogs,
  computeLogReadiness,
  parseHealthImportText,
  type BiometricMetricKey,
  type ImportedHealthRow,
} from '../services/healthAnalytics';

interface MetricConfig {
  key: BiometricMetricKey;
  label: string;
  unit: string;
  stroke: string;
  fill: string;
  target: number;
  targetLabel: string;
  minFloor: number;
  lowerIsBetter?: boolean;
}

const METRICS: MetricConfig[] = [
  {
    key: 'readiness',
    label: 'Readiness',
    unit: '/100',
    stroke: '#38bdf8',
    fill: 'rgba(56, 189, 248, 0.16)',
    target: 75,
    targetLabel: 'Peak (75)',
    minFloor: 0,
  },
  {
    key: 'sleepHours',
    label: 'Sleep',
    unit: 'h',
    stroke: '#818cf8',
    fill: 'rgba(129, 140, 248, 0.16)',
    target: 7.5,
    targetLabel: 'Target (7.5h)',
    minFloor: 0,
  },
  {
    key: 'restingHeartRate',
    label: 'Resting HR',
    unit: ' bpm',
    stroke: '#fb7185',
    fill: 'rgba(251, 113, 133, 0.15)',
    target: 60,
    targetLabel: 'Baseline (60 bpm)',
    minFloor: 40,
    lowerIsBetter: true,
  },
  {
    key: 'steps',
    label: 'Steps',
    unit: '',
    stroke: '#34d399',
    fill: 'rgba(52, 211, 153, 0.16)',
    target: 8000,
    targetLabel: 'Goal (8k)',
    minFloor: 0,
  },
  {
    key: 'workoutMinutes',
    label: 'Workout Min',
    unit: 'm',
    stroke: '#fbbf24',
    fill: 'rgba(251, 191, 36, 0.16)',
    target: 35,
    targetLabel: 'Goal (35m)',
    minFloor: 0,
  },
];

export interface CryptoSelfTestResult {
  passed: boolean;
  algorithm: string;
  validPayloadAccepted: boolean;
  tamperedPayloadRejected: boolean;
  keyId: number;
}

export function FitnessCoachHub({
  healthLogs,
  healthContract,
  healthDate,
  healthSteps,
  healthActiveMin,
  healthRhr,
  healthSleep,
  healthWorkoutType,
  healthWorkoutMin,
  healthEnergy,
  healthNotes,
  onChangeDate,
  onChangeSteps,
  onChangeActiveMin,
  onChangeRhr,
  onChangeSleep,
  onChangeWorkoutType,
  onChangeWorkoutMin,
  onChangeEnergy,
  onChangeNotes,
  onSaveHealthLog,
  onBulkImportHealthLogs,
  simulatingSync,
  lastSimulatedPayload,
  onSimulateWebhookSync,
  runningSelfTest,
  selfTestResult,
  onRunSignatureSelfTest,
  onCopyWithFeedback,
  copiedKey,
  onNotify,
}: {
  healthLogs: HealthLog[];
  healthContract: HealthConnectContract | null;
  healthDate: string;
  healthSteps: string;
  healthActiveMin: string;
  healthRhr: string;
  healthSleep: string;
  healthWorkoutType: string;
  healthWorkoutMin: string;
  healthEnergy: string;
  healthNotes: string;
  onChangeDate: (v: string) => void;
  onChangeSteps: (v: string) => void;
  onChangeActiveMin: (v: string) => void;
  onChangeRhr: (v: string) => void;
  onChangeSleep: (v: string) => void;
  onChangeWorkoutType: (v: string) => void;
  onChangeWorkoutMin: (v: string) => void;
  onChangeEnergy: (v: string) => void;
  onChangeNotes: (v: string) => void;
  onSaveHealthLog: (e: FormEvent) => Promise<void>;
  onBulkImportHealthLogs: (rows: ImportedHealthRow[]) => Promise<boolean>;
  simulatingSync: boolean;
  lastSimulatedPayload: string | null;
  onSimulateWebhookSync: () => Promise<void>;
  runningSelfTest: boolean;
  selfTestResult: CryptoSelfTestResult | null;
  onRunSignatureSelfTest: () => Promise<void>;
  onCopyWithFeedback: (key: string, value: string) => Promise<void>;
  copiedKey: string | null;
  onNotify: (msg: string, isError?: boolean) => void;
}) {
  const [rangeDays, setRangeDays] = useState<7 | 30>(7);
  const [selectedMetric, setSelectedMetric] = useState<BiometricMetricKey>('readiness');
  const [entryMode, setEntryMode] = useState<'manual' | 'import'>('manual');

  // Importer state
  const [importText, setImportText] = useState('');
  const [parsedRows, setParsedRows] = useState<ImportedHealthRow[]>([]);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const [committingImport, setCommittingImport] = useState(false);

  const fileInputId = useId();
  const importTextareaId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const summary = useMemo(
    () => buildBiometricSummary(healthLogs, rangeDays),
    [healthLogs, rangeDays]
  );

  const activeMetric = METRICS.find((m) => m.key === selectedMetric) || METRICS[0];

  // Build SVG coordinates for the selected metric
  const chartGeometry = useMemo(() => {
    const pts = summary.points;
    const width = 640;
    const height = 210;
    const padLeft = 42;
    const padRight = 18;
    const padTop = 18;
    const padBottom = 30;
    const innerW = width - padLeft - padRight;
    const innerH = height - padTop - padBottom;

    if (pts.length === 0) return null;

    const values = pts.map((p) => Number(p[activeMetric.key]) || 0);
    const rawMin = Math.min(activeMetric.minFloor, ...values, activeMetric.target * 0.85);
    const rawMax = Math.max(...values, activeMetric.target * 1.1, rawMin + 1);
    const minVal = activeMetric.key === 'readiness' ? 0 : Math.floor(rawMin);
    const maxVal = activeMetric.key === 'readiness' ? 100 : Math.ceil(rawMax);
    const span = Math.max(1, maxVal - minVal);

    const xFor = (idx: number) =>
      pts.length === 1
        ? padLeft + innerW / 2
        : padLeft + (idx / (pts.length - 1)) * innerW;
    const yFor = (val: number) => padTop + innerH - ((val - minVal) / span) * innerH;

    const coords = pts.map((p, idx) => {
      const value = Number(p[activeMetric.key]) || 0;
      return {
        date: p.date,
        shortDate: p.shortDate,
        value,
        x: xFor(idx),
        y: yFor(value),
      };
    });

    const linePath = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
    const baselineY = padTop + innerH;
    const areaPath =
      coords.length >= 2
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${baselineY} L ${coords[0].x.toFixed(1)} ${baselineY} Z`
        : '';
    const targetY = yFor(Math.max(minVal, Math.min(maxVal, activeMetric.target)));

    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      baselineY,
      minVal,
      maxVal,
      coords,
      linePath,
      areaPath,
      targetY,
    };
  }, [summary.points, activeMetric]);

  function downloadSampleCsv() {
    const csv = buildSampleWatchCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nothing-watch-sample-7d.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportFile(file: File | undefined) {
    if (!file) return;
    if (file.size > 256 * 1024) {
      onNotify('Health export file exceeds 256 KB. Trim to the most recent 30 days.', true);
      return;
    }
    const text = await file.text();
    setImportText(text);
    const res = parseHealthImportText(text, 'nothing_watch_health_connect');
    setParsedRows(res.rows);
    setImportWarnings(res.warnings);
    if (res.rows.length > 0) {
      onNotify(`Parsed ${res.rows.length} daily watch record(s) from "${file.name}". Review and save below.`);
    } else if (res.warnings.length > 0) {
      onNotify(res.warnings[0], true);
    }
  }

  function handleParseImportText(e: FormEvent) {
    e.preventDefault();
    const res = parseHealthImportText(importText, 'nothing_watch_health_connect');
    setParsedRows(res.rows);
    setImportWarnings(res.warnings);
    if (res.rows.length === 0) {
      onNotify(res.warnings[0] || 'No valid rows detected.', true);
    } else {
      onNotify(`Parsed ${res.rows.length} daily record(s). Click Save to persist them.`);
    }
  }

  function handleLoadDemoWatchData() {
    const demoRows = buildSevenDayDemoWatchLogs();
    setParsedRows(demoRows);
    setImportWarnings([]);
    onNotify('Loaded 7 days of realistic Nothing Watch preview data — click Save Imported Logs to add them.');
  }

  async function handleCommitImport() {
    if (!parsedRows.length || committingImport) return;
    setCommittingImport(true);
    try {
      const ok = await onBulkImportHealthLogs(parsedRows);
      if (ok) {
        setParsedRows([]);
        setImportText('');
        setImportWarnings([]);
      }
    } finally {
      setCommittingImport(false);
    }
  }

  function renderDeltaBadge(delta: number | null, unit: string, lowerIsBetter = false) {
    if (delta === null || delta === 0) return null;
    const isGood = lowerIsBetter ? delta < 0 : delta > 0;
    const sign = delta > 0 ? '+' : '';
    return (
      <span
        className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
          isGood ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'
        }`}
      >
        {sign}
        {delta}
        {unit}
      </span>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-white">
            Fitness Coach &amp; Nothing Smartwatch Analytics
          </h2>
          <p className="text-sm text-slate-400">
            Analyze 7- and 30-day recovery trends, import Health Connect exports today, and verify your cryptographically signed Google Health API v4 smartwatch pipeline.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900/80 p-1 text-xs">
          {([7, 30] as const).map((days) => (
            <button
              key={days}
              type="button"
              aria-pressed={rangeDays === days}
              onClick={() => setRangeDays(days)}
              className={`cursor-pointer rounded-lg px-3 py-1.5 font-semibold transition ${
                rangeDays === days
                  ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {days}-Day Window
            </button>
          ))}
        </div>
      </div>

      {/* KPI & Rolling Delta Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between gap-1">
            <p className="text-[11px] font-medium text-slate-400">Avg Readiness</p>
            {renderDeltaBadge(summary.deltas.readiness, '')}
          </div>
          <p className="mt-1.5 text-2xl font-bold text-white">
            {summary.points.length ? `${summary.avgReadiness}/100` : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {summary.points.length} logged day(s)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between gap-1">
            <p className="text-[11px] font-medium text-slate-400">Avg Sleep</p>
            {renderDeltaBadge(summary.deltas.sleepHours, 'h')}
          </div>
          <p className="mt-1.5 text-2xl font-bold text-white">
            {summary.points.length ? `${summary.avgSleep}h` : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Target: 7.5h / night</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between gap-1">
            <p className="text-[11px] font-medium text-slate-400">Avg Resting HR</p>
            {renderDeltaBadge(summary.deltas.restingHeartRate, ' bpm', true)}
          </div>
          <p className="mt-1.5 text-2xl font-bold text-white">
            {summary.points.length ? `${summary.avgRhr} bpm` : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Lower = stronger recovery</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between gap-1">
            <p className="text-[11px] font-medium text-slate-400">Avg Daily Steps</p>
            {renderDeltaBadge(summary.deltas.steps, '')}
          </div>
          <p className="mt-1.5 text-2xl font-bold text-white">
            {summary.points.length ? summary.avgSteps.toLocaleString() : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {summary.totalWorkoutMinutes}m total workouts
          </p>
        </div>

        <div className="col-span-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 lg:col-span-1">
          <p className="text-[11px] font-medium text-slate-400">Consistency Streak</p>
          <p className="mt-1.5 flex items-center gap-1.5 text-2xl font-bold text-emerald-300">
            <Flame className="h-5 w-5 text-amber-400" aria-hidden="true" />
            <span>{summary.streakDays}d</span>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">Consecutive days tracked</p>
        </div>
      </div>

      {/* Recovery Signals / Anomaly Alerts */}
      {summary.recoveryAlerts.length > 0 && (
        <div className="space-y-2">
          {summary.recoveryAlerts.map((alert) => (
            <div
              key={alert.title}
              className={`flex items-start gap-3 rounded-2xl border p-3.5 text-xs ${
                alert.severity === 'warning'
                  ? 'border-amber-500/35 bg-amber-500/10 text-amber-100'
                  : alert.severity === 'positive'
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-100'
                    : 'border-sky-500/30 bg-sky-500/10 text-sky-100'
              }`}
            >
              {alert.severity === 'warning' ? (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
              ) : alert.severity === 'positive' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
              ) : (
                <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
              )}
              <div>
                <p className="font-semibold">{alert.title}</p>
                <p className="mt-0.5 opacity-85">{alert.detail}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Interactive 7/30-Day Biometric Trend Chart */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <HeartPulse className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <span>Biometric Trend Explorer ({rangeDays}-Day)</span>
            </h3>
            <p className="text-xs text-slate-400">
              Switch metrics to spot sleep debt, resting heart-rate drift, and workout load balance.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {METRICS.map((m) => (
              <button
                key={m.key}
                type="button"
                aria-pressed={selectedMetric === m.key}
                onClick={() => setSelectedMetric(m.key)}
                className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                  selectedMetric === m.key
                    ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-500/40'
                    : 'border border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {chartGeometry ? (
          <figure className="mt-4 space-y-2">
            <div className="overflow-x-auto rounded-xl border border-slate-800/80 bg-slate-950/70 p-3">
              <svg
                role="img"
                aria-label={`${activeMetric.label} trend over ${summary.points.length} logged days in the ${rangeDays}-day window`}
                viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
                className="h-52 w-full min-w-[420px]"
              >
                {/* Horizontal grid lines */}
                {[0, 0.5, 1].map((ratio) => {
                  const y =
                    chartGeometry.padTop +
                    ratio * (chartGeometry.baselineY - chartGeometry.padTop);
                  const val = Math.round(
                    chartGeometry.maxVal - ratio * (chartGeometry.maxVal - chartGeometry.minVal)
                  );
                  return (
                    <g key={ratio}>
                      <line
                        x1={chartGeometry.padLeft}
                        x2={chartGeometry.width - chartGeometry.padRight}
                        y1={y}
                        y2={y}
                        stroke="rgba(148,163,184,0.14)"
                        strokeWidth="1"
                      />
                      <text
                        x={chartGeometry.padLeft - 6}
                        y={y + 4}
                        textAnchor="end"
                        fill="#64748b"
                        fontSize="10"
                      >
                        {val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val}
                      </text>
                    </g>
                  );
                })}

                {/* Target reference line */}
                <line
                  x1={chartGeometry.padLeft}
                  x2={chartGeometry.width - chartGeometry.padRight}
                  y1={chartGeometry.targetY}
                  y2={chartGeometry.targetY}
                  stroke={activeMetric.stroke}
                  strokeOpacity="0.45"
                  strokeDasharray="4 4"
                  strokeWidth="1.2"
                />
                <text
                  x={chartGeometry.width - chartGeometry.padRight}
                  y={Math.max(12, chartGeometry.targetY - 4)}
                  textAnchor="end"
                  fill={activeMetric.stroke}
                  fontSize="10"
                >
                  {activeMetric.targetLabel}
                </text>

                {/* Area fill */}
                {chartGeometry.areaPath && (
                  <path d={chartGeometry.areaPath} fill={activeMetric.fill} />
                )}

                {/* Trend line */}
                {chartGeometry.coords.length >= 2 && (
                  <path
                    d={chartGeometry.linePath}
                    fill="none"
                    stroke={activeMetric.stroke}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {/* Data points + X labels */}
                {chartGeometry.coords.map((pt, idx) => {
                  const showLabel =
                    chartGeometry.coords.length <= 10 ||
                    idx === 0 ||
                    idx === chartGeometry.coords.length - 1 ||
                    idx % Math.ceil(chartGeometry.coords.length / 7) === 0;
                  return (
                    <g key={pt.date}>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r="4.2"
                        fill="#020617"
                        stroke={activeMetric.stroke}
                        strokeWidth="2.2"
                      >
                        <title>
                          {pt.date}: {pt.value}
                          {activeMetric.unit}
                        </title>
                      </circle>
                      {showLabel && (
                        <text
                          x={pt.x}
                          y={chartGeometry.height - 8}
                          textAnchor="middle"
                          fill="#94a3b8"
                          fontSize="10"
                        >
                          {pt.shortDate}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
            <figcaption className="text-[11px] text-slate-400">
              Showing {activeMetric.label} ({activeMetric.targetLabel}) across {summary.points.length} logged day(s). Full tabular breakdown is available in the history table below.
            </figcaption>
          </figure>
        ) : (
          <div className="mt-4 rounded-xl border border-dashed border-slate-800 p-8 text-center text-xs text-slate-400">
            <p className="font-semibold text-white">No biometric logs yet</p>
            <p className="mt-1">
              Log today’s metrics below or switch to <strong className="text-sky-300">Import Watch CSV / JSON</strong> to load your 7-day baseline immediately.
            </p>
          </div>
        )}
      </section>

      {/* Middle 2-Column Section: Logger / Bulk Importer + Nothing Smartwatch Pipeline */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* LEFT: Manual Entry OR Bulk CSV / JSON Importer */}
        <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Activity className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <span>Daily Metrics &amp; Watch Import</span>
            </h3>
            <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-[11px]">
              <button
                type="button"
                aria-pressed={entryMode === 'manual'}
                onClick={() => setEntryMode('manual')}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition ${
                  entryMode === 'manual'
                    ? 'bg-emerald-500/20 text-emerald-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Log Day
              </button>
              <button
                type="button"
                aria-pressed={entryMode === 'import'}
                onClick={() => setEntryMode('import')}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition ${
                  entryMode === 'import'
                    ? 'bg-sky-500/20 text-sky-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Import CSV / JSON
              </button>
            </div>
          </div>

          {entryMode === 'manual' ? (
            <form onSubmit={onSaveHealthLog} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs text-slate-400">
                  Date
                  <input
                    type="date"
                    value={healthDate}
                    onChange={(e) => onChangeDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </label>
                <label className="text-xs text-slate-400">
                  Steps
                  <input
                    type="number"
                    min={0}
                    max={200000}
                    value={healthSteps}
                    onChange={(e) => onChangeSteps(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </label>
                <label className="text-xs text-slate-400">
                  Sleep (hours)
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    max={24}
                    value={healthSleep}
                    onChange={(e) => onChangeSleep(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </label>
                <label className="text-xs text-slate-400">
                  Resting HR (bpm)
                  <input
                    type="number"
                    min={30}
                    max={220}
                    value={healthRhr}
                    onChange={(e) => onChangeRhr(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </label>
                <label className="text-xs text-slate-400">
                  Active Minutes
                  <input
                    type="number"
                    min={0}
                    max={1440}
                    value={healthActiveMin}
                    onChange={(e) => onChangeActiveMin(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </label>
                <label className="text-xs text-slate-400">
                  Energy (1–5)
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={healthEnergy}
                    onChange={(e) => onChangeEnergy(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </label>
                <label className="text-xs text-slate-400">
                  Workout Type
                  <input
                    type="text"
                    value={healthWorkoutType}
                    onChange={(e) => onChangeWorkoutType(e.target.value)}
                    maxLength={80}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </label>
                <label className="text-xs text-slate-400">
                  Workout Minutes
                  <input
                    type="number"
                    min={0}
                    max={1440}
                    value={healthWorkoutMin}
                    onChange={(e) => onChangeWorkoutMin(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </label>
              </div>
              <input
                type="text"
                value={healthNotes}
                onChange={(e) => onChangeNotes(e.target.value)}
                placeholder="Notes (how you felt, soreness, hydration...)"
                maxLength={1000}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500"
              />
              <button
                type="submit"
                className="w-full cursor-pointer rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
              >
                Save Daily Health Log
              </button>
            </form>
          ) : (
            <div className="space-y-3.5 text-xs">
              <p className="text-slate-400">
                Upload a CSV or JSON export from Android Health Connect / Nothing X, paste rows below, or preview 7 days of watch data to test your trend charts right away.
              </p>

              <div className="flex flex-wrap gap-2">
                <input
                  ref={fileInputRef}
                  id={fileInputId}
                  type="file"
                  accept=".csv,.json,.txt,text/csv,application/json"
                  onChange={(e) => void handleImportFile(e.target.files?.[0])}
                  className="visually-hidden"
                />
                <label
                  htmlFor={fileInputId}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-2 font-semibold text-slate-950 hover:bg-sky-400"
                >
                  <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Upload CSV / JSON</span>
                </label>
                <button
                  type="button"
                  onClick={downloadSampleCsv}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-medium text-slate-200 hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sample CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handleLoadDemoWatchData}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-3 py-2 font-medium text-indigo-200 hover:bg-indigo-500/25"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Load 7-Day Demo</span>
                </button>
              </div>

              <form onSubmit={handleParseImportText} className="space-y-2">
                <label htmlFor={importTextareaId} className="block font-medium text-slate-300">
                  Or paste CSV / JSON rows directly
                </label>
                <textarea
                  id={importTextareaId}
                  rows={4}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder="date,steps,sleepHours,restingHeartRate,activeMinutes,workoutType,workoutMinutes,energyLevel&#10;2026-12-28,9500,7.6,57,48,Zone 2 Run,35,4"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 p-2.5 font-mono text-[11px] text-slate-100 placeholder-slate-500"
                />
                <button
                  type="submit"
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-medium text-slate-200 hover:bg-slate-800"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Parse Pasted Rows</span>
                </button>
              </form>

              {importWarnings.length > 0 && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
                  {importWarnings.map((w) => (
                    <p key={w}>• {w}</p>
                  ))}
                </div>
              )}

              {parsedRows.length > 0 && (
                <div className="space-y-2.5 rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-emerald-200">
                      Ready to import {parsedRows.length} daily watch log(s)
                    </p>
                    <button
                      type="button"
                      disabled={committingImport}
                      onClick={() => void handleCommitImport()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{committingImport ? 'Saving...' : 'Save Imported Logs'}</span>
                    </button>
                  </div>
                  <div className="max-h-36 overflow-y-auto text-[11px] text-slate-300">
                    {parsedRows.map((r) => (
                      <div key={r.date} className="flex justify-between border-t border-slate-800/70 py-1">
                        <span className="font-mono text-sky-300">{r.date}</span>
                        <span>
                          {r.steps.toLocaleString()} steps • {r.sleepHours}h • {r.restingHeartRate} bpm
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* RIGHT: Nothing Smartwatch Pipeline + Tink ECDSA P-256 Verification */}
        <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                <Watch className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Nothing Smartwatch &amp; Google Health API v4
                </h3>
                <p className="text-xs text-slate-400">
                  Cryptographically verified Tink ECDSA P-256 webhook receiver
                </p>
              </div>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                healthContract?.webhookAuthConfigured
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-sky-500/15 text-sky-300'
              }`}
            >
              {healthContract?.webhookAuthConfigured ? 'Live Secret Active' : 'ECDSA Verifier Ready'}
            </span>
          </div>

          <ol className="space-y-1.5 text-xs text-slate-300">
            {(
              healthContract?.pipeline || [
                'Nothing Smartwatch / CMF Watch',
                'Nothing X App (enable Health Connect sync)',
                'Android Health Connect (on-device hub)',
                'Google Health Mobile App (~15 min background sync)',
                'Google Health API v4 Cloud Datastore',
                'Signed Webhook (Tink ECDSA P-256) -> Personal OS',
              ]
            ).map((step, idx) => (
              <li
                key={step}
                className="flex items-start gap-2.5 rounded-lg border border-slate-800/80 bg-slate-950/60 px-3 py-1.5"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-[10px] font-bold text-emerald-300">
                  {idx + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>

          {healthContract?.webhookEndpoint && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <p className="text-slate-400">Signed Webhook Endpoint (2-step handshake + Tink P-256)</p>
                <span className="font-mono text-[10px] text-emerald-300">
                  {healthContract.tinkAlgorithm || 'ECDSA_P256_SHA256_DER'}
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <code className="truncate font-mono text-emerald-300">
                  {healthContract.webhookEndpoint}
                </code>
                <button
                  type="button"
                  onClick={() => void onCopyWithFeedback('webhook', healthContract.webhookEndpoint)}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-slate-700 px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-800"
                >
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  <span>{copiedKey === 'webhook' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
          )}

          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => void onSimulateWebhookSync()}
              disabled={simulatingSync}
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${simulatingSync ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{simulatingSync ? 'Simulating...' : 'Test Watch Sync'}</span>
            </button>

            <button
              type="button"
              onClick={() => void onRunSignatureSelfTest()}
              disabled={runningSelfTest}
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 py-2 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25 disabled:opacity-50"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{runningSelfTest ? 'Verifying...' : 'Run ECDSA Self-Test'}</span>
            </button>
          </div>

          {selfTestResult && (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-3 text-[11px] text-emerald-200">
              <p className="font-semibold">
                {selfTestResult.passed ? 'Cryptographic Self-Test Passed' : 'Self-Test Failed'} ({selfTestResult.algorithm})
              </p>
              <p className="mt-1 text-emerald-300/90">
                • Valid signed notification accepted: <strong>{String(selfTestResult.validPayloadAccepted)}</strong>
                <br />• Tampered payload rejected: <strong>{String(selfTestResult.tamperedPayloadRejected)}</strong>
              </p>
            </div>
          )}

          {lastSimulatedPayload && (
            <pre className="scrollbar-thin max-h-32 overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-[10px] text-emerald-200">
              {lastSimulatedPayload}
            </pre>
          )}

          <p className="text-[11px] leading-relaxed text-amber-300/90">
            Note: Legacy Google Fit APIs are deprecated. Use Android Health Connect and the Google Health API v4.
          </p>

          {healthContract?.docs && (
            <div className="flex flex-wrap gap-1.5">
              {healthContract.docs.map((d) => (
                <a
                  key={d.url}
                  href={d.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] text-sky-300 hover:bg-slate-800"
                >
                  <span>{d.title}</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Accessible Semantic Biometric History Table */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-white">Biometric History Table</h3>
          <span className="text-xs text-slate-400">
            Showing latest {Math.min(healthLogs.length, rangeDays)} of {healthLogs.length} day(s)
          </span>
        </div>

        {healthLogs.length > 0 ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <caption className="visually-hidden">
                Daily biometric metrics including readiness score, steps, sleep, resting heart rate, workouts, and data source
              </caption>
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th scope="col" className="py-2 pr-4">Date</th>
                  <th scope="col" className="py-2 pr-4">Readiness</th>
                  <th scope="col" className="py-2 pr-4">Steps</th>
                  <th scope="col" className="py-2 pr-4">Sleep</th>
                  <th scope="col" className="py-2 pr-4">RHR</th>
                  <th scope="col" className="py-2 pr-4">Workout</th>
                  <th scope="col" className="py-2 pr-4">Energy</th>
                  <th scope="col" className="py-2">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-slate-200">
                {healthLogs.slice(0, rangeDays).map((log) => {
                  const score = computeLogReadiness(log);
                  return (
                    <tr key={log.id}>
                      <td className="py-2.5 pr-4 font-mono font-medium text-sky-200">{log.date}</td>
                      <td className="py-2.5 pr-4">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            score >= 75
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : score >= 52
                                ? 'bg-sky-500/15 text-sky-300'
                                : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {score}/100
                        </span>
                      </td>
                      <td className="py-2.5 pr-4">{log.steps.toLocaleString()}</td>
                      <td className="py-2.5 pr-4">{log.sleepHours}h</td>
                      <td className="py-2.5 pr-4">{log.restingHeartRate} bpm</td>
                      <td className="py-2.5 pr-4">
                        {log.workoutType || '—'} ({log.workoutMinutes}m)
                      </td>
                      <td className="py-2.5 pr-4">{log.energyLevel}/5</td>
                      <td className="py-2.5 text-[11px] text-slate-400">
                        {log.source === 'nothing_watch_health_connect'
                          ? 'Watch / Health Connect'
                          : log.source === 'google_health_api'
                            ? 'Google Health API'
                            : 'Manual'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="py-8 text-center text-xs text-slate-500">
            Log your first day or import a Watch CSV above to unlock your readiness scores and trend charts.
          </p>
        )}
      </section>
    </div>
  );
}
