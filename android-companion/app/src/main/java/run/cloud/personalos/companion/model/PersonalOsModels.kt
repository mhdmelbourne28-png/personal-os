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
)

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
    val wakeUpClockLabel: String = "Waiting for watch",
    val readinessScore: Int = 78,
    val readinessBand: ReadinessBand = ReadinessBand.PEAK,
    val sleepHours: Double = 7.4,
    val restingHeartRate: Int = 58,
    val steps: Int = 0,
    val workoutTitle: String = "Surya Namskar & Core Strength (40m)",
    val morningAffirmation: String = MorningRitualPrefs.DEFAULT_AFFIRMATIONS.first(),
    val nextMeetingSummary: String = "Open Personal OS for 3-Account Auto-Sync",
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
