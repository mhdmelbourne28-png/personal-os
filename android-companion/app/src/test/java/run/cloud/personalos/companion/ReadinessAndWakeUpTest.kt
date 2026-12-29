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
}
