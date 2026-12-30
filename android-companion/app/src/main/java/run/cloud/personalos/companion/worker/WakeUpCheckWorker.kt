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
        val nowInstant = Instant.now()
        val nowClock = timeFmt.format(nowInstant)
        val today = LocalDate.now(zoneId)
        val todayIso = today.toString()

        val snapshot = healthManager.readLatestWatchSnapshot(zoneId)
        val existing = store.loadWidgetState()

        val dayIndex = today.dayOfYear
        val dailyAffirmation = ritualPrefs.affirmations
            .ifEmpty { listOf("I wake up focused, energized, and in full command of my day.") }
            .let { it[dayIndex % it.size] }

        // If Health Connect is unavailable/blocked in background, still fire guaranteed morning backup alert
        if (snapshot == null) {
            if (WakeUpDetector.shouldTriggerFallbackMorningRitual(nowInstant, ritualPrefs, zoneId, today)) {
                val fallbackReadiness = ReadinessEngine.evaluate(
                    sleepHours = if (existing.hasRealSleepData) existing.sleepHours else 7.0,
                    restingHeartRate = if (existing.hasRealRhrData) existing.restingHeartRate else 60,
                )
                val sent = WakeUpNotifier.showMorningWakeUpNotification(
                    context = applicationContext,
                    wakeClockLabel = "${ritualPrefs.fallbackClockLabel} Morning Backup",
                    readiness = fallbackReadiness,
                    affirmations = ritualPrefs.affirmations,
                )
                if (sent) store.markTriggeredForDate(todayIso)
            }
            return Result.success()
        }

        val effectiveSleep = if (snapshot.hasRealSleepData) snapshot.sleepHours else existing.sleepHours
        val effectiveRhr = if (snapshot.hasRealRhrData) snapshot.restingHeartRate else existing.restingHeartRate
        val hasAnySleep = snapshot.hasRealSleepData || existing.hasRealSleepData
        val hasAnyRhr = snapshot.hasRealRhrData || existing.hasRealRhrData

        val readiness = ReadinessEngine.evaluate(
            sleepHours = if (hasAnySleep && effectiveSleep > 0.0) effectiveSleep else 7.0,
            restingHeartRate = if (hasAnyRhr && effectiveRhr in 30..220) effectiveRhr else 60,
        )

        val wakeInstant = snapshot.wakeUpTimeIso?.let { runCatching { Instant.parse(it) }.getOrNull() }
        val wakeClockLabel = wakeInstant?.let { timeFmt.format(it) }
            ?: if (existing.hasRealSleepData) existing.wakeUpClockLabel else "Waiting for Nothing X"

        // Trigger #1: Immediate Watch Wake-Up when Nothing X writes today's SleepSessionRecord
        val watchTriggered = wakeInstant != null &&
            WakeUpDetector.shouldTriggerMorningRitual(wakeInstant, ritualPrefs, zoneId, today)
        // Trigger #2: Guaranteed Morning Backup Alert if Nothing X hasn't synced sleep by fallback time
        val fallbackTriggered = !watchTriggered &&
            WakeUpDetector.shouldTriggerFallbackMorningRitual(nowInstant, ritualPrefs, zoneId, today)

        if (watchTriggered || fallbackTriggered) {
            val alertLabel = if (watchTriggered) wakeClockLabel else "${ritualPrefs.fallbackClockLabel} Morning Alert"
            val sent = WakeUpNotifier.showMorningWakeUpNotification(
                context = applicationContext,
                wakeClockLabel = alertLabel,
                readiness = readiness,
                affirmations = ritualPrefs.affirmations,
            )
            if (sent) {
                store.markTriggeredForDate(todayIso)
            }
        }

        val diagnostic = when {
            snapshot.readErrorMessage != null -> snapshot.readErrorMessage
            snapshot.hasRealSleepData ->
                "Live Health Connect sleep (${"%.1f".format(snapshot.sleepHours)}h from ${snapshot.sleepOriginPackage ?: "Nothing Watch"}, ${snapshot.sleepSessionsFound} session(s))."
            !snapshot.hasBackgroundPermission ->
                "Background Health Connect read is OFF — open Health Connect Settings and allow Background Access for Aurelia OS."
            else ->
                "0 Sleep sessions in Health Connect (36h). Open Nothing X -> Profile -> Health Connect -> turn Sleep ON, then tap Sync Watch."
        }

        store.saveWidgetState(
            WidgetDashboardState(
                wakeUpClockLabel = wakeClockLabel,
                readinessScore = if (hasAnySleep) readiness.score else 0,
                readinessBand = readiness.band,
                sleepHours = if (hasAnySleep) effectiveSleep else 0.0,
                restingHeartRate = if (hasAnyRhr) effectiveRhr else 0,
                steps = if (snapshot.hasRealStepsData) snapshot.steps else existing.steps,
                workoutTitle = "${readiness.workoutTitle} (${readiness.workoutDurationMin}m)",
                morningAffirmation = dailyAffirmation,
                nextMeetingSummary = existing.nextMeetingSummary,
                openRemindersCount = existing.openRemindersCount,
                lastUpdatedLabel = "Checked $nowClock",
                hasRealSleepData = hasAnySleep,
                hasRealRhrData = hasAnyRhr,
                sleepSessionsFound = snapshot.sleepSessionsFound,
                sleepOriginLabel = snapshot.sleepOriginPackage ?: existing.sleepOriginLabel,
                lastWakeIso = snapshot.wakeUpTimeIso ?: existing.lastWakeIso,
                lastSyncDateIso = snapshot.dateIso,
                lastSyncDiagnostic = diagnostic,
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
