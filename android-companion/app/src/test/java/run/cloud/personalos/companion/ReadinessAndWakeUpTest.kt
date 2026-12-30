package run.cloud.personalos.companion

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import run.cloud.personalos.companion.model.MorningRitualPrefs
import run.cloud.personalos.companion.model.ReadinessBand
import run.cloud.personalos.companion.model.ReadinessEngine
import run.cloud.personalos.companion.model.WakeUpDetector
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId

class ReadinessAndWakeUpTest {

    @Test
    fun readinessEngineReturnsPeakForStrongSleepAndLowRhr() {
        val result = ReadinessEngine.evaluate(
            sleepHours = 8.2,
            restingHeartRate = 54,
            energyLevel = 5,
            upcomingEventsCount = 2,
        )
        assertEquals(ReadinessBand.PEAK, result.band)
        assertTrue(result.score >= 75)
        assertTrue(result.workoutTitle.contains("Strength"))
    }

    @Test
    fun readinessEngineReturnsRecoverForShortSleepAndHighRhr() {
        val result = ReadinessEngine.evaluate(
            sleepHours = 4.8,
            restingHeartRate = 76,
            energyLevel = 2,
            upcomingEventsCount = 6,
            conflictCount = 1,
        )
        assertEquals(ReadinessBand.RECOVER, result.band)
        assertTrue(result.score < 52)
        assertTrue(result.workoutTitle.contains("Recovery"))
    }

    @Test
    fun wakeUpDetectorTriggersOnceInsideMorningWindow() {
        val zone = ZoneId.of("UTC")
        val today = LocalDate.of(2026, 12, 29)
        val prefs = MorningRitualPrefs(
            windowStartHour = 5,
            windowStartMinute = 0,
            windowEndHour = 10,
            windowEndMinute = 30,
            lastTriggeredDate = null,
        )

        val insideWindow = today.atTime(LocalTime.of(6, 45)).atZone(zone).toInstant()
        assertTrue(WakeUpDetector.shouldTriggerMorningRitual(insideWindow, prefs, zone, today))

        val tooEarly = today.atTime(LocalTime.of(3, 30)).atZone(zone).toInstant()
        assertFalse(WakeUpDetector.shouldTriggerMorningRitual(tooEarly, prefs, zone, today))

        val alreadyFiredToday = prefs.copy(lastTriggeredDate = today.toString())
        assertFalse(WakeUpDetector.shouldTriggerMorningRitual(insideWindow, alreadyFiredToday, zone, today))
    }

    @Test
    fun hrcmPlaybookHasAll10AffirmationsWithin360CharCap() {
        assertEquals(10, MorningRitualPrefs.DEFAULT_AFFIRMATIONS.size)
        assertEquals(10, MorningRitualPrefs.HRCM_SLOT_META.size)
        assertTrue(MorningRitualPrefs.DEFAULT_AFFIRMATIONS[1].contains("75 kgs"))
        assertTrue(MorningRitualPrefs.DEFAULT_AFFIRMATIONS[9].contains("200,000 AUD"))
        assertTrue(MorningRitualPrefs.DEFAULT_AFFIRMATIONS.all { it.length <= MorningRitualPrefs.MAX_AFFIRMATION_CHARS })
    }

    @Test
    fun dailyTodoCarryOverPromptsOnlyUnfinishedPriorDayTasks() {
        val todos = listOf(
            run.cloud.personalos.companion.model.DailyTodoEntry("1", "Done 1", "2026-12-28", completed = true),
            run.cloud.personalos.companion.model.DailyTodoEntry("2", "Done 2", "2026-12-28", completed = true),
            run.cloud.personalos.companion.model.DailyTodoEntry("3", "Done 3", "2026-12-28", completed = true),
            run.cloud.personalos.companion.model.DailyTodoEntry("4", "Open 1", "2026-12-28", completed = false),
            run.cloud.personalos.companion.model.DailyTodoEntry("5", "Open 2", "2026-12-28", completed = false),
            run.cloud.personalos.companion.model.DailyTodoEntry("6", "Today 1", "2026-12-29", completed = false),
        )
        val result = run.cloud.personalos.companion.model.DailyTodoCarryOverEngine.partition(todos, "2026-12-29")
        assertEquals(1, result.todayTodos.size)
        assertEquals(2, result.pendingCarryOverTodos.size)
        assertEquals(listOf("4", "5"), result.pendingCarryOverTodos.map { it.id })
    }

    @Test
    fun sleepSessionStitcherCombinesFragmentedNothingXOvernightSleep() {
        val zone = ZoneId.of("UTC")
        val sessions = listOf(
            // Segment 1: 11:00 PM - 2:30 AM (3.5h)
            run.cloud.personalos.companion.model.SleepWindow(
                startTime = LocalDate.of(2026, 12, 28).atTime(23, 0).atZone(zone).toInstant(),
                endTime = LocalDate.of(2026, 12, 29).atTime(2, 30).atZone(zone).toInstant(),
                originPackage = "com.nothing.smartcenter",
            ),
            // Brief 20-min wake, then Segment 2: 2:50 AM - 6:50 AM (4.0h) -> total 7.5h
            run.cloud.personalos.companion.model.SleepWindow(
                startTime = LocalDate.of(2026, 12, 29).atTime(2, 50).atZone(zone).toInstant(),
                endTime = LocalDate.of(2026, 12, 29).atTime(6, 50).atZone(zone).toInstant(),
                originPackage = "com.nothing.smartcenter",
            ),
            // Previous night (should NOT be merged because gap > 3h)
            run.cloud.personalos.companion.model.SleepWindow(
                startTime = LocalDate.of(2026, 12, 27).atTime(23, 0).atZone(zone).toInstant(),
                endTime = LocalDate.of(2026, 12, 28).atTime(6, 0).atZone(zone).toInstant(),
                originPackage = "com.nothing.smartcenter",
            ),
        )
        val stitched = run.cloud.personalos.companion.model.SleepSessionStitcher.stitchLatestNight(sessions)!!
        assertEquals(7.5, stitched.totalSleepHours, 0.05)
        assertEquals(2, stitched.segmentCount)
        assertEquals("com.nothing.smartcenter", stitched.originPackage)
    }

    @Test
    fun wakeUpFallbackTriggersWhenWatchSyncDelayed() {
        val zone = ZoneId.of("UTC")
        val today = LocalDate.of(2026, 12, 30)
        val prefs = MorningRitualPrefs(
            fallbackEnabled = true,
            fallbackHour = 7,
            fallbackMinute = 0,
            windowEndHour = 12,
            windowEndMinute = 30,
            lastTriggeredDate = null,
        )
        val beforeFallback = today.atTime(LocalTime.of(6, 45)).atZone(zone).toInstant()
        assertFalse(WakeUpDetector.shouldTriggerFallbackMorningRitual(beforeFallback, prefs, zone, today))

        val atFallback = today.atTime(LocalTime.of(7, 5)).atZone(zone).toInstant()
        assertTrue(WakeUpDetector.shouldTriggerFallbackMorningRitual(atFallback, prefs, zone, today))

        val alreadySent = prefs.copy(lastTriggeredDate = today.toString())
        assertFalse(WakeUpDetector.shouldTriggerFallbackMorningRitual(atFallback, alreadySent, zone, today))
    }

    @Test
    fun watchCloudBridgeBuildsSafeWebSyncUrlWhenRealDataPresent() {
        val state = run.cloud.personalos.companion.model.WidgetDashboardState(
            sleepHours = 7.6,
            restingHeartRate = 56,
            steps = 4820,
            hasRealSleepData = true,
            hasRealRhrData = true,
            sleepOriginLabel = "com.nothing.smartcenter",
            lastWakeIso = "2026-12-30T06:45:00Z",
        )
        val url = run.cloud.personalos.companion.model.WatchCloudBridge.buildWebSyncUrl(
            baseUrl = "https://my-personal-os.cloud.run",
            tab = "health",
            state = state,
            dateIso = "2026-12-30",
        )
        assertTrue(url.contains("watchSync=1"))
        assertTrue(url.contains("date=2026-12-30"))
        assertTrue(url.contains("sleep=7.6"))
        assertTrue(url.contains("rhr=56"))
        assertTrue(url.contains("steps=4820"))
    }
}
