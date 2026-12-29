package run.cloud.personalos.companion.model

import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

enum class ReadinessBand(val label: String) {
    PEAK("PEAK"),
    STEADY("STEADY"),
    RECOVER("RECOVER"),
}

data class WatchBiometricSnapshot(
    val dateIso: String,
    val wakeUpTimeIso: String?,
    val sleepHours: Double,
    val restingHeartRate: Int,
    val steps: Int,
    val sourceLabel: String = "Nothing Watch -> Health Connect",
)

data class ReadinessResult(
    val score: Int,
    val band: ReadinessBand,
    val workoutTitle: String,
    val workoutDurationMin: Int,
    val intensityLabel: String,
    val rationale: String,
)

data class MorningRitualPrefs(
    val windowStartHour: Int = 5,
    val windowStartMinute: Int = 0,
    val windowEndHour: Int = 10,
    val windowEndMinute: Int = 30,
    val affirmations: List<String> = DEFAULT_AFFIRMATIONS,
    val lastTriggeredDate: String? = null,
    val backendBaseUrl: String = "https://my-personal-os.cloud.run",
) {
    val windowLabel: String
        get() = "%02d:%02d – %02d:%02d".format(
            windowStartHour,
            windowStartMinute,
            windowEndHour,
            windowEndMinute,
        )

    companion object {
        val DEFAULT_AFFIRMATIONS: List<String> = listOf(
            "I wake up focused, energized, and in full command of my day.",
            "My body grows stronger and more resilient with every workout I complete.",
            "I architect high-leverage AI systems with clarity, discipline, and curiosity.",
            "I protect my deep-work hours and move my long-term goals forward today.",
            "I show up calm, decisive, and grateful across every role I hold.",
        )
    }
}

data class WidgetDashboardState(
    val wakeUpClockLabel: String = "Waiting for watch",
    val readinessScore: Int = 78,
    val readinessBand: ReadinessBand = ReadinessBand.PEAK,
    val sleepHours: Double = 7.4,
    val restingHeartRate: Int = 58,
    val steps: Int = 0,
    val workoutTitle: String = "Progressive Strength + Intervals (50m)",
    val morningAffirmation: String = MorningRitualPrefs.DEFAULT_AFFIRMATIONS.first(),
    val nextMeetingSummary: String = "Open Personal OS to sync 3 accounts",
    val openRemindersCount: Int = 0,
    val lastUpdatedLabel: String = "Tap Sync",
)

/**
 * Deterministic readiness engine mirroring server.js & healthAnalytics.ts so
 * web, phone, and home-screen widget always agree even completely offline.
 */
object ReadinessEngine {
    fun evaluate(
        sleepHours: Double,
        restingHeartRate: Int,
        energyLevel: Int = 4,
        upcomingEventsCount: Int = 0,
        conflictCount: Int = 0,
    ): ReadinessResult {
        val clampedSleep = sleepHours.coerceIn(0.0, 14.0)
        val clampedRhr = restingHeartRate.coerceIn(35, 140)
        val clampedEnergy = energyLevel.coerceIn(1, 5)

        var score = 50.0
        score += (clampedSleep - 6.5) * 14.0
        score += (65 - clampedRhr) * 1.1
        score += (clampedEnergy - 3) * 8.0
        score -= max(0, upcomingEventsCount - 4) * 3.0
        score -= max(0, conflictCount) * 6.0

        val finalScore = min(98, max(20, score.roundToInt()))
        val band = when {
            finalScore >= 75 -> ReadinessBand.PEAK
            finalScore >= 52 -> ReadinessBand.STEADY
            else -> ReadinessBand.RECOVER
        }

        return when (band) {
            ReadinessBand.PEAK -> ReadinessResult(
                score = finalScore,
                band = band,
                workoutTitle = "Progressive Strength + Short Intervals",
                workoutDurationMin = 50,
                intensityLabel = "High (RPE 7–8)",
                rationale = "Strong recovery (${"%.1f".format(clampedSleep)}h sleep, $clampedRhr bpm RHR).",
            )
            ReadinessBand.STEADY -> ReadinessResult(
                score = finalScore,
                band = band,
                workoutTitle = "Zone 2 Aerobic Base + Mobility",
                workoutDurationMin = 40,
                intensityLabel = "Moderate (RPE 5–6)",
                rationale = "Steady readiness ($finalScore/100) — build aerobic volume without burnout.",
            )
            ReadinessBand.RECOVER -> ReadinessResult(
                score = finalScore,
                band = band,
                workoutTitle = "Recovery Walk + Breathwork & Stretching",
                workoutDurationMin = 25,
                intensityLabel = "Low (RPE 2–3)",
                rationale = "Recovery signal (${"%.1f".format(clampedSleep)}h sleep, $clampedRhr bpm RHR). Protect nervous system today.",
            )
        }
    }
}

/**
 * Evaluates whether a SleepSessionRecord's endTime qualifies as today's
 * first detected morning wake-up trigger.
 */
object WakeUpDetector {
    fun shouldTriggerMorningRitual(
        sleepEndInstant: Instant,
        prefs: MorningRitualPrefs,
        zoneId: ZoneId = ZoneId.systemDefault(),
        today: LocalDate = LocalDate.now(zoneId),
    ): Boolean {
        val wakeZoned = sleepEndInstant.atZone(zoneId)
        val wakeDate = wakeZoned.toLocalDate()
        if (wakeDate != today) return false

        val todayStr = today.toString()
        if (prefs.lastTriggeredDate == todayStr) return false

        val wakeTime = wakeZoned.toLocalTime()
        val windowStart = LocalTime.of(
            prefs.windowStartHour.coerceIn(0, 23),
            prefs.windowStartMinute.coerceIn(0, 59),
        )
        val windowEnd = LocalTime.of(
            prefs.windowEndHour.coerceIn(0, 23),
            prefs.windowEndMinute.coerceIn(0, 59),
        )
        return !wakeTime.isBefore(windowStart) && !wakeTime.isAfter(windowEnd)
    }
}
