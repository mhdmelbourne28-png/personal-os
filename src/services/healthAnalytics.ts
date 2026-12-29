import type { HealthLog, HealthSource } from '../types';

export type BiometricMetricKey =
  | 'readiness'
  | 'sleepHours'
  | 'restingHeartRate'
  | 'steps'
  | 'workoutMinutes';

export interface BiometricPoint {
  date: string;
  shortDate: string;
  readiness: number;
  sleepHours: number;
  restingHeartRate: number;
  steps: number;
  activeMinutes: number;
  workoutMinutes: number;
  energyLevel: number;
  source: HealthSource;
}

export interface BiometricSummary {
  points: BiometricPoint[];
  avgReadiness: number;
  avgSleep: number;
  avgRhr: number;
  avgSteps: number;
  totalWorkoutMinutes: number;
  streakDays: number;
  deltas: {
    readiness: number | null;
    sleepHours: number | null;
    restingHeartRate: number | null;
    steps: number | null;
  };
  recoveryAlerts: Array<{
    severity: 'warning' | 'info' | 'positive';
    title: string;
    detail: string;
  }>;
}

export type ImportedHealthRow = Omit<HealthLog, 'id' | 'ownerId' | 'updatedAt'>;

export function computeLogReadiness(
  log: Pick<HealthLog, 'sleepHours' | 'restingHeartRate' | 'energyLevel'>
): number {
  let score = 50;
  score += (log.sleepHours - 6.5) * 14;
  score += (65 - log.restingHeartRate) * 1.1;
  score += (log.energyLevel - 3) * 8;
  return Math.round(Math.max(20, Math.min(98, score)));
}

function avg(nums: number[]): number {
  if (!nums.length) return 0;
  return nums.reduce((acc, n) => acc + n, 0) / nums.length;
}

function computeStreakDays(sortedDescDates: string[]): number {
  if (!sortedDescDates.length) return 0;
  const unique = Array.from(new Set(sortedDescDates)).sort((a, b) => b.localeCompare(a));
  let streak = 1;
  for (let i = 1; i < unique.length; i++) {
    const prevMs = Date.parse(`${unique[i - 1]}T00:00:00Z`);
    const curMs = Date.parse(`${unique[i]}T00:00:00Z`);
    const diffDays = Math.round((prevMs - curMs) / (24 * 60 * 60 * 1000));
    if (diffDays === 1) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}

export function buildBiometricSummary(
  logs: HealthLog[],
  rangeDays: 7 | 30
): BiometricSummary {
  const sortedAsc = [...logs]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-rangeDays);

  const points: BiometricPoint[] = sortedAsc.map((log) => ({
    date: log.date,
    shortDate: log.date.slice(5),
    readiness: computeLogReadiness(log),
    sleepHours: log.sleepHours,
    restingHeartRate: log.restingHeartRate,
    steps: log.steps,
    activeMinutes: log.activeMinutes,
    workoutMinutes: log.workoutMinutes,
    energyLevel: log.energyLevel,
    source: log.source,
  }));

  const avgReadiness = Math.round(avg(points.map((p) => p.readiness)));
  const avgSleep = Number(avg(points.map((p) => p.sleepHours)).toFixed(1));
  const avgRhr = Math.round(avg(points.map((p) => p.restingHeartRate)));
  const avgSteps = Math.round(avg(points.map((p) => p.steps)));
  const totalWorkoutMinutes = points.reduce((sum, p) => sum + p.workoutMinutes, 0);
  const streakDays = computeStreakDays(logs.map((l) => l.date));

  const splitIdx = Math.floor(points.length / 2);
  const earlier = points.slice(0, splitIdx);
  const recent = points.slice(splitIdx);

  const calcDelta = (fn: (p: BiometricPoint) => number, roundDecimals = 0): number | null => {
    if (earlier.length < 1 || recent.length < 1 || points.length < 4) return null;
    const diff = avg(recent.map(fn)) - avg(earlier.map(fn));
    const factor = 10 ** roundDecimals;
    return Math.round(diff * factor) / factor;
  };

  const deltas = {
    readiness: calcDelta((p) => p.readiness, 0),
    sleepHours: calcDelta((p) => p.sleepHours, 1),
    restingHeartRate: calcDelta((p) => p.restingHeartRate, 0),
    steps: calcDelta((p) => p.steps, 0),
  };

  const recoveryAlerts: BiometricSummary['recoveryAlerts'] = [];
  if (points.length >= 3) {
    const latest = points[points.length - 1];
    const baselineRhr = avg(points.slice(0, -1).map((p) => p.restingHeartRate));
    if (latest.restingHeartRate >= baselineRhr + 5) {
      recoveryAlerts.push({
        severity: 'warning',
        title: `Resting HR elevated (+${Math.round(latest.restingHeartRate - baselineRhr)} bpm)`,
        detail: `Latest RHR (${latest.restingHeartRate} bpm) is above your ${Math.round(baselineRhr)} bpm baseline — favor Zone 2 or recovery today.`,
      });
    }
    const lastTwo = points.slice(-2);
    if (lastTwo.every((p) => p.sleepHours < 6.5)) {
      recoveryAlerts.push({
        severity: 'warning',
        title: 'Consecutive short sleep nights (< 6.5h)',
        detail: 'Protect an earlier wind-down tonight and keep training moderate until sleep recovers above 7.0h.',
      });
    }
    if (avgReadiness >= 75 && recoveryAlerts.length === 0) {
      recoveryAlerts.push({
        severity: 'positive',
        title: `Strong recovery trend (${avgReadiness}/100 avg readiness)`,
        detail: `Consistent ${avgSleep}h sleep and ${avgRhr} bpm resting HR support progressive overload or interval sessions.`,
      });
    }
  } else if (points.length > 0) {
    recoveryAlerts.push({
      severity: 'info',
      title: 'Building your personal biometric baseline',
      detail: 'Log or import at least 4 days of watch metrics to unlock rolling trend deltas and RHR anomaly alerts.',
    });
  }

  return {
    points,
    avgReadiness,
    avgSleep,
    avgRhr,
    avgSteps,
    totalWorkoutMinutes,
    streakDays,
    deltas,
    recoveryAlerts,
  };
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function clampFloat(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n * 10) / 10));
}

function normalizeIsoDate(raw: unknown): string | null {
  const s = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const parsed = Date.parse(s);
  if (!Number.isFinite(parsed)) return null;
  return new Date(parsed).toISOString().slice(0, 10);
}

function normalizeSource(raw: unknown, fallback: HealthSource): HealthSource {
  const s = String(raw || '').trim();
  if (s === 'manual' || s === 'nothing_watch_health_connect' || s === 'google_health_api') {
    return s;
  }
  return fallback;
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

function rowFromRecord(
  obj: Record<string, unknown>,
  defaultSource: HealthSource
): ImportedHealthRow | null {
  const date = normalizeIsoDate(obj.date ?? obj.day ?? obj.timestamp ?? obj.startTime);
  if (!date) return null;

  const steps = clampInt(obj.steps ?? obj.stepCount ?? obj.step_count, 0, 200000, 0);
  const sleepHours = clampFloat(
    obj.sleepHours ?? obj.sleep_hours ?? obj.sleep ?? obj.sleepDurationHours,
    0,
    24,
    7.2
  );
  const restingHeartRate = clampInt(
    obj.restingHeartRate ?? obj.resting_heart_rate ?? obj.resting_hr ?? obj.rhr,
    30,
    220,
    60
  );
  const activeMinutes = clampInt(
    obj.activeMinutes ?? obj.active_minutes ?? obj.activeZoneMinutes ?? obj.active_zone_minutes,
    0,
    1440,
    35
  );
  const workoutMinutes = clampInt(
    obj.workoutMinutes ?? obj.workout_minutes ?? obj.exerciseMinutes ?? obj.exercise_minutes,
    0,
    1440,
    0
  );
  const energyLevel = clampInt(obj.energyLevel ?? obj.energy_level ?? obj.energy, 1, 5, 4);
  const workoutType = String(
    obj.workoutType ?? obj.workout_type ?? obj.exercise ?? (workoutMinutes > 0 ? 'Watch Workout' : '')
  )
    .trim()
    .slice(0, 80);
  const notes = String(obj.notes ?? '').trim().slice(0, 1000);

  return {
    date,
    steps,
    activeMinutes,
    restingHeartRate,
    sleepHours,
    workoutType,
    workoutMinutes,
    energyLevel,
    source: normalizeSource(obj.source, defaultSource),
    notes,
  };
}

/**
 * Parses CSV or JSON biometric exports (Nothing X / Android Health Connect / Google Health v4)
 * into strictly validated HealthLog rows ready for batch persistence (max 30 rows per import).
 */
export function parseHealthImportText(
  rawText: string,
  defaultSource: HealthSource = 'nothing_watch_health_connect'
): { rows: ImportedHealthRow[]; warnings: string[] } {
  const text = rawText.replace(/\r\n/g, '\n').trim();
  const warnings: string[] = [];
  if (!text) return { rows: [], warnings: ['Input is empty.'] };

  const dedupedByDate = new Map<string, ImportedHealthRow>();

  // Try JSON first if it begins with [ or {
  if (text.startsWith('[') || text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.logs)
          ? parsed.logs
          : Array.isArray(parsed?.records)
            ? parsed.records
            : [parsed];
      for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        const row = rowFromRecord(item as Record<string, unknown>, defaultSource);
        if (row) dedupedByDate.set(row.date, row);
      }
      if (dedupedByDate.size === 0) {
        warnings.push('JSON parsed cleanly, but no rows contained a valid `date` (YYYY-MM-DD).');
      }
    } catch (err) {
      warnings.push(
        `Could not parse JSON (${err instanceof Error ? err.message : 'syntax error'}).`
      );
      return { rows: [], warnings };
    }
  } else {
    // Parse CSV
    const lines = text.split('\n').filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      warnings.push('CSV needs a header row plus at least 1 data row.');
      return { rows: [], warnings };
    }
    const headers = splitCsvLine(lines[0]).map((h) => h.trim());
    for (let i = 1; i < lines.length; i++) {
      const cells = splitCsvLine(lines[i]);
      const obj: Record<string, unknown> = {};
      headers.forEach((h, idx) => {
        obj[h] = cells[idx] ?? '';
      });
      const row = rowFromRecord(obj, defaultSource);
      if (row) {
        dedupedByDate.set(row.date, row);
      } else {
        warnings.push(`Skipped row ${i + 1}: missing or invalid date.`);
      }
    }
  }

  const rows = Array.from(dedupedByDate.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-30);

  if (dedupedByDate.size > 30) {
    warnings.push('Kept the 30 most recent dates from your import.');
  }
  return { rows, warnings };
}

export function buildSevenDayDemoWatchLogs(): ImportedHealthRow[] {
  const templates = [
    { steps: 7820, activeMinutes: 38, restingHeartRate: 60, sleepHours: 6.9, workoutType: 'Zone 2 Run', workoutMinutes: 32, energyLevel: 3, notes: 'Nothing Watch sync — steady midweek pace' },
    { steps: 10450, activeMinutes: 56, restingHeartRate: 58, sleepHours: 7.6, workoutType: 'Strength Training', workoutMinutes: 48, energyLevel: 4, notes: 'Nothing Watch sync — strong upper body session' },
    { steps: 6210, activeMinutes: 25, restingHeartRate: 62, sleepHours: 6.3, workoutType: 'Mobility & Walk', workoutMinutes: 22, energyLevel: 3, notes: 'Late evening work sprint — kept training light' },
    { steps: 9340, activeMinutes: 46, restingHeartRate: 58, sleepHours: 7.4, workoutType: 'Zone 2 Cycling', workoutMinutes: 40, energyLevel: 4, notes: 'Good rebound sleep, heart rate settled nicely' },
    { steps: 11890, activeMinutes: 64, restingHeartRate: 56, sleepHours: 8.0, workoutType: 'Tempo Intervals', workoutMinutes: 45, energyLevel: 5, notes: 'Peak readiness day — hit target splits' },
    { steps: 8650, activeMinutes: 42, restingHeartRate: 57, sleepHours: 7.5, workoutType: 'Core + Brisk Walk', workoutMinutes: 35, energyLevel: 4, notes: 'Consistent weekend movement' },
    { steps: 9840, activeMinutes: 52, restingHeartRate: 56, sleepHours: 7.8, workoutType: 'Nothing Watch — Zone 2 Run', workoutMinutes: 40, energyLevel: 5, notes: 'Synced via Android Health Connect pipeline' },
  ];

  const today = new Date();
  return templates.map((tpl, idx) => {
    const d = new Date(today);
    d.setDate(today.getDate() - (templates.length - 1 - idx));
    return {
      date: d.toISOString().slice(0, 10),
      ...tpl,
      source: 'nothing_watch_health_connect',
    };
  });
}

export function buildSampleWatchCsv(): string {
  const header = 'date,steps,sleepHours,restingHeartRate,activeMinutes,workoutType,workoutMinutes,energyLevel,notes';
  const rows = buildSevenDayDemoWatchLogs().map((r) =>
    [
      r.date,
      r.steps,
      r.sleepHours,
      r.restingHeartRate,
      r.activeMinutes,
      `"${r.workoutType || ''}"`,
      r.workoutMinutes,
      r.energyLevel,
      `"${r.notes || ''}"`,
    ].join(',')
  );
  return `${header}\n${rows.join('\n')}\n`;
}
