package run.cloud.personalos.companion.worker

import android.content.Context
import androidx.glance.appwidget.updateAll
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import run.cloud.personalos.companion.data.RitualStore
import run.cloud.personalos.companion.health.HealthConnectManager
import run.cloud.personalos.companion.model.ReadinessEngine
import run.cloud.personalos.companion.model.WakeUpDetector
import run.cloud.personalos.companion.model.WidgetDashboardState
import run.cloud.personalos.companion.notifications.WakeUpNotifier
import run.cloud.personalos.companion.widget.PersonalOsWidget
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.concurrent.TimeUnit

/**
 * Periodic 15-minute WorkManager job checking Android Health Connect for a newly finished
 * SleepSessionRecord from the Nothing Smartwatch. Fires today's exercise & affirmations
 * reminder once on wake-up and refreshes the Jetpack Glance Home-Screen Widget.
 */
class WakeUpCheckWorker(
    appContext: Context,
    params: WorkerParameters,
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val store = RitualStore(applicationContext)
        val healthManager = HealthConnectManager(applicationContext)
        val ritualPrefs = store.loadRitualPrefs()
        val zoneId = ZoneId.systemDefault()
        val timeFmt = DateTimeFormatter.ofPattern("h:mm a").withZone(zoneId)
        val nowClock = timeFmt.format(Instant.now())

        val snapshot = healthManager.readLatestWatchSnapshot(zoneId)
            ?: return Result.success()

        val readiness = ReadinessEngine.evaluate(
            sleepHours = snapshot.sleepHours,
            restingHeartRate = snapshot.restingHeartRate,
        )

        val wakeInstant = snapshot.wakeUpTimeIso?.let { runCatching { Instant.parse(it) }.getOrNull() }
        val wakeClockLabel = wakeInstant?.let { timeFmt.format(it) } ?: "No sleep session yet"

        val dayIndex = LocalDate.now(zoneId).dayOfYear
        val dailyAffirmation = ritualPrefs.affirmations
            .ifEmpty { listOf("I wake up focused, energized, and in full command of my day.") }
            .let { it[dayIndex % it.size] }

        // Fire the watch-mirrored Morning Exercise + Affirmations reminder once per day on wake-up
        if (wakeInstant != null && WakeUpDetector.shouldTriggerMorningRitual(wakeInstant, ritualPrefs, zoneId)) {
            WakeUpNotifier.showMorningWakeUpNotification(
                context = applicationContext,
                wakeClockLabel = wakeClockLabel,
                readiness = readiness,
                affirmations = ritualPrefs.affirmations,
            )
            store.markTriggeredForDate(snapshot.dateIso)
        }

        val existing = store.loadWidgetState()
        store.saveWidgetState(
            WidgetDashboardState(
                wakeUpClockLabel = wakeClockLabel,
                readinessScore = readiness.score,
                readinessBand = readiness.band,
                sleepHours = snapshot.sleepHours,
                restingHeartRate = snapshot.restingHeartRate,
                steps = snapshot.steps,
                workoutTitle = "${readiness.workoutTitle} (${readiness.workoutDurationMin}m)",
                morningAffirmation = dailyAffirmation,
                nextMeetingSummary = existing.nextMeetingSummary,
                openRemindersCount = existing.openRemindersCount,
                lastUpdatedLabel = "Synced $nowClock",
            )
        )

        PersonalOsWidget().updateAll(applicationContext)
        return Result.success()
    }

    companion object {
        private const val UNIQUE_PERIODIC_NAME = "personal_os_wakeup_poll"

        fun schedulePeriodic(context: Context) {
            val request = PeriodicWorkRequestBuilder<WakeUpCheckWorker>(15, TimeUnit.MINUTES)
                .build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                UNIQUE_PERIODIC_NAME,
                ExistingPeriodicWorkPolicy.UPDATE,
                request,
            )
        }

        fun runImmediateSync(context: Context) {
            val request = OneTimeWorkRequestBuilder<WakeUpCheckWorker>().build()
            WorkManager.getInstance(context).enqueue(request)
        }
    }
}
