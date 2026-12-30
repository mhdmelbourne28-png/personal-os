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

data class HrcmSlotMeta(
    val area: String,
    val frequency: String,
    val focus: String,
)

data class WatchBiometricSnapshot(
    val dateIso: String,
    val wakeUpTimeIso: String?,
    val sleepHours: Double,
    val restingHeartRate: Int,
    val steps: Int,
    val sourceLabel: String = "Nothing Watch -> Health Connect",
    val hasRealSleepData: Boolean = false,
    val hasRealRhrData: Boolean = false,
    val hasRealStepsData: Boolean = false,
    val sleepSessionsFound: Int = 0,
    val sleepOriginPackage: String? = null,
    val hasBackgroundPermission: Boolean = false,
    val readErrorMessage: String? = null,
)

data class SleepWindow(
    val startTime: Instant,
    val endTime: Instant,
    val originPackage: String? = null,
)

data class StitchedSleepSummary(
    val totalSleepHours: Double,
    val wakeUpInstant: Instant,
    val segmentCount: Int,
    val originPackage: String?,
)

/**
 * Stitches multi-segment overnight sleep records (common on Nothing X / CMF watches when a brief
 * awake interruption splits a night into 2+ Health Connect SleepSessionRecords) within a 3-hour gap.
 */
object SleepSessionStitcher {
    private const val MAX_NIGHT_GAP_MINUTES = 180L

    fun stitchLatestNight(sessions: List<SleepWindow>): StitchedSleepSummary? {
        val valid = sessions
            .filter { it.endTime.isAfter(it.startTime) }
            .sortedByDescending { it.endTime }
        if (valid.isEmpty()) return null

        val latest = valid.first()
        var totalMinutes = java.time.Duration.between(latest.startTime, latest.endTime).toMinutes().coerceAtLeast(0L)
        var earliestStart = latest.startTime
        var count = 1

        for (i in 1 until valid.size) {
            val candidate = valid[i]
            val gapMinutes = java.time.Duration.between(candidate.endTime, earliestStart).toMinutes()
            if (gapMinutes in -60L..MAX_NIGHT_GAP_MINUTES) {
                val effectiveEnd = if (candidate.endTime.isAfter(earliestStart)) earliestStart else candidate.endTime
                val segMinutes = java.time.Duration.between(candidate.startTime, effectiveEnd).toMinutes().coerceAtLeast(0L)
                totalMinutes += segMinutes
                if (candidate.startTime.isBefore(earliestStart)) {
                    earliestStart = candidate.startTime
                }
                count += 1
            } else if (gapMinutes > MAX_NIGHT_GAP_MINUTES) {
                break
            }
        }

        val hours = ((totalMinutes / 60.0) * 10.0).roundToInt() / 10.0
        return StitchedSleepSummary(
            totalSleepHours = hours.coerceIn(0.0, 24.0),
            wakeUpInstant = latest.endTime,
            segmentCount = count,
            originPackage = latest.originPackage,
        )
    }
}

data class ReadinessResult(
    val score: Int,
    val band: ReadinessBand,
    val workoutTitle: String,
    val workoutDurationMin: Int,
    val intensityLabel: String,
    val rationale: String,
)

data class DailyTodoEntry(
    val id: String,
    val title: String,
    val todoDate: String, // YYYY-MM-DD local date
    val completed: Boolean = false,
    val carriedFromDate: String? = null,
)

data class DailyTodoPartition(
    val todayTodos: List<DailyTodoEntry>,
    val pendingCarryOverTodos: List<DailyTodoEntry>,
)

object DailyTodoCarryOverEngine {
    fun partition(todos: List<DailyTodoEntry>, todayIso: String): DailyTodoPartition {
        val todayList = mutableListOf<DailyTodoEntry>()
        val carryOver = mutableListOf<DailyTodoEntry>()
        for (item in todos) {
            if (item.todoDate < todayIso) {
                if (!item.completed) carryOver.add(item)
            } else {
                todayList.add(item)
            }
        }
        return DailyTodoPartition(
            todayTodos = todayList.sortedBy { it.completed },
            pendingCarryOverTodos = carryOver.sortedBy { it.todoDate },
        )
    }
}

data class MorningRitualPrefs(
    val windowStartHour: Int = 4,
    val windowStartMinute: Int = 30,
    val windowEndHour: Int = 12,
    val windowEndMinute: Int = 30,
    val fallbackEnabled: Boolean = true,
    val fallbackHour: Int = 7,
    val fallbackMinute: Int = 0,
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

    val fallbackClockLabel: String
        get() {
            val h12 = when {
                fallbackHour == 0 -> 12
                fallbackHour > 12 -> fallbackHour - 12
                else -> fallbackHour
            }
            val amPm = if (fallbackHour < 12) "AM" else "PM"
            return "%d:%02d %s".format(h12, fallbackMinute, amPm)
        }

    companion object {
        const val MAX_AFFIRMATION_CHARS = 360

        const val HRCM_RULE_4_TIP =
            "Stand up in a powerful, open posture, take a couple of energizing breaths, feel genuine gratitude first, and speak all 10 aloud with high vocal energy."

        val LEGACY_DEFAULT_FIRST_LINE =
            "I wake up focused, energized, and in full command of my day."

        val DEFAULT_AFFIRMATIONS: List<String> = listOf(
            "Thank you, Universe! I am deeply grateful, happy, and energized for my strong, capable body, my steady breath, and my natural ability to move freely every single day.",
            "Thank you, Universe! I am overjoyed, proud, and deeply satisfied now that I have happily and easily achieved and effortlessly maintain my ideal body weight of 75 kgs by today, 19th May, 2027.",
            "I genuinely love exercising and moving my body through Surya Namskar & Core Strength every single day; every workout fills me with exhilaration, pride, and unstoppable momentum!",
            "Thank you, Universe! I am truly grateful and comforted by the loving, respectful bond I share with my parents, my family members, and my loyal, trustworthy friends who fill my life with joy and support.",
            "Thank you, Universe! I am deeply thrilled and fulfilled in an extraordinary, passionate, and harmonious marriage with Kinjal—we are true best friends overflowing with love, mutual respect, playful romance, and deep emotional intimacy every day.",
            "I deeply love creating dedicated, joyful quality time with Kinjal, Teertha and Jianshi every week; showing up fully present with warmth, affection, and appreciation brings me immense happiness.",
            "Thank you, Universe! I am exhilarated, proud, and deeply fulfilled now that I have happily and easily achieved my AI Automation Consultant & fully monetized YouTube Influencer by today, 31st Dec, 2028, thriving in a position that rewards my leadership and strengths.",
            "I deeply love my work and joyfully deliver 10X value in every project, conversation, and deliverable; excellence is my natural standard because I truly love what I do!",
            "Thank you, Universe! I am deeply grateful, peaceful, and joyful for all the money flowing into my life right now, for every bill I pay with ease, and for the savings, assets, and comfort I already enjoy.",
            "Thank you, Universe! I am overjoyed and celebrating complete financial and time freedom—I now happily and easily receive 200,000 AUD every month in consistent passive income from my multiple thriving income streams and investments by today, 28th March, 2032.",
        )

        val HRCM_SLOT_META: List<HrcmSlotMeta> = listOf(
            HrcmSlotMeta("Health", "Maintenance", "Body & Movement"),
            HrcmSlotMeta("Health", "Goal-Achieving", "Ideal Weight • 75 kgs"),
            HrcmSlotMeta("Health", "Action", "Surya Namskar & Core"),
            HrcmSlotMeta("Relationships", "Maintenance", "Parents, Family & Friends"),
            HrcmSlotMeta("Relationships", "Goal-Achieving", "Marriage with Kinjal"),
            HrcmSlotMeta("Relationships", "Action", "Kinjal, Teertha & Jianshi"),
            HrcmSlotMeta("Career", "Goal-Achieving", "AI Consultant & YouTube"),
            HrcmSlotMeta("Career", "Action", "Delivering 10X Value"),
            HrcmSlotMeta("Money", "Maintenance", "Gratitude for Current Flow"),
            HrcmSlotMeta("Money", "Goal-Achieving", "200,000 AUD / month"),
        )
    }
}

data class WidgetDashboardState(
    val wakeUpClockLabel: String = "Waiting for Nothing X",
    val readinessScore: Int = 0,
    val readinessBand: ReadinessBand = ReadinessBand.STEADY,
    val sleepHours: Double = 0.0,
    val restingHeartRate: Int = 0,
    val steps: Int = 0,
    val workoutTitle: String = "Surya Namskar & Core Strength (35m)",
    val morningAffirmation: String = MorningRitualPrefs.DEFAULT_AFFIRMATIONS.first(),
    val nextMeetingSummary: String = "Open Aurelia OS for 3-Account Auto-Sync",
    val openRemindersCount: Int = 0,
    val lastUpdatedLabel: String = "Tap Sync Watch",
    val hasRealSleepData: Boolean = false,
    val hasRealRhrData: Boolean = false,
    val sleepSessionsFound: Int = 0,
    val sleepOriginLabel: String = "No sleep synced yet",
    val lastWakeIso: String? = null,
    val lastSyncDateIso: String? = null,
    val lastSyncDiagnostic: String = "Open Nothing X once each morning so it writes sleep to Health Connect, then tap Sync Watch.",
)

/**
 * Pure deep-link bridge that sends real Health Connect watch metrics from the Android app
 * directly into the Aurelia Web OS Firestore healthLogs collection on $0 Starter Tier.
 */
object WatchCloudBridge {
    fun buildWebSyncUrl(
        baseUrl: String,
        tab: String,
        state: WidgetDashboardState,
        dateIso: String,
    ): String {
        val cleanBase = baseUrl.trimEnd('/')
        val hasAnyRealData = state.hasRealSleepData || state.hasRealRhrData || state.steps > 0
        if (!hasAnyRealData) {
            return "$cleanBase/?tab=$tab"
        }
        val params = mutableListOf(
            "tab=$tab",
            "watchSync=1",
            "date=$dateIso",
            "steps=${state.steps.coerceIn(0, 200_000)}",
        )
        if (state.hasRealSleepData && state.sleepHours > 0.0) {
            params.add("sleep=${"%.1f".format(java.util.Locale.US, state.sleepHours.coerceIn(0.0, 24.0))}")
        }
        if (state.hasRealRhrData && state.restingHeartRate in 30..220) {
            params.add("rhr=${state.restingHeartRate}")
        }
        if (!state.lastWakeIso.isNullOrBlank()) {
            params.add("wake=${java.net.URLEncoder.encode(state.lastWakeIso, "UTF-8")}")
        }
        if (state.sleepOriginLabel.isNotBlank()) {
            params.add("origin=${java.net.URLEncoder.encode(state.sleepOriginLabel.take(60), "UTF-8")}")
        }
        return "$cleanBase/?${params.joinToString("&")}"
    }
}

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
                workoutTitle = "Surya Namskar & Core Strength + Intervals",
                workoutDurationMin = 45,
                intensityLabel = "High (RPE 7–8)",
                rationale = "Strong recovery (${"%.1f".format(clampedSleep)}h sleep, $clampedRhr bpm RHR).",
            )
            ReadinessBand.STEADY -> ReadinessResult(
                score = finalScore,
                band = band,
                workoutTitle = "Surya Namskar Flow + Core Mobility",
                workoutDurationMin = 35,
                intensityLabel = "Moderate (RPE 5–6)",
                rationale = "Steady readiness ($finalScore/100) — build momentum without burnout.",
            )
            ReadinessBand.RECOVER -> ReadinessResult(
                score = finalScore,
                band = band,
                workoutTitle = "Recovery Walk + Pranayama & Stretching",
                workoutDurationMin = 25,
                intensityLabel = "Low (RPE 2–3)",
                rationale = "Recovery signal (${"%.1f".format(clampedSleep)}h sleep, $clampedRhr bpm RHR). Protect nervous system today.",
            )
        }
    }
}

/**
 * Evaluates whether a SleepSessionRecord's endTime qualifies as today's
 * first detected morning wake-up trigger, plus a guaranteed morning fallback check
 * so Nothing X sync delays never silence the user's morning exercise & affirmations alert.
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

    fun shouldTriggerFallbackMorningRitual(
        nowInstant: Instant,
        prefs: MorningRitualPrefs,
        zoneId: ZoneId = ZoneId.systemDefault(),
        today: LocalDate = LocalDate.now(zoneId),
    ): Boolean {
        if (!prefs.fallbackEnabled) return false
        val todayStr = today.toString()
        if (prefs.lastTriggeredDate == todayStr) return false

        val nowZoned = nowInstant.atZone(zoneId)
        if (nowZoned.toLocalDate() != today) return false

        val nowTime = nowZoned.toLocalTime()
        val fallbackStart = LocalTime.of(
            prefs.fallbackHour.coerceIn(0, 23),
            prefs.fallbackMinute.coerceIn(0, 59),
        )
        val windowEnd = LocalTime.of(
            prefs.windowEndHour.coerceIn(0, 23),
            prefs.windowEndMinute.coerceIn(0, 59),
        )
        return !nowTime.isBefore(fallbackStart) && !nowTime.isAfter(windowEnd)
    }
}
