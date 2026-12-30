package run.cloud.personalos.companion.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import run.cloud.personalos.companion.model.DailyTodoEntry
import run.cloud.personalos.companion.model.MorningRitualPrefs
import run.cloud.personalos.companion.model.ReadinessBand
import run.cloud.personalos.companion.model.WidgetDashboardState

class RitualStore(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun loadRitualPrefs(): MorningRitualPrefs {
        val rawAffirmations = prefs.getString(KEY_AFFIRMATIONS, null)
        val list = if (rawAffirmations != null) {
            runCatching {
                val arr = JSONArray(rawAffirmations)
                val parsed = (0 until arr.length())
                    .mapNotNull { arr.optString(it)?.trim()?.takeIf(String::isNotEmpty) }
                    .take(10)
                // Auto-upgrade unmodified legacy 5-line default list to the 10-line HRCM playbook
                if (parsed.size == 5 && parsed.firstOrNull() == MorningRitualPrefs.LEGACY_DEFAULT_FIRST_LINE) {
                    MorningRitualPrefs.DEFAULT_AFFIRMATIONS
                } else {
                    parsed
                }
            }.getOrDefault(MorningRitualPrefs.DEFAULT_AFFIRMATIONS)
        } else {
            MorningRitualPrefs.DEFAULT_AFFIRMATIONS
        }

        return MorningRitualPrefs(
            windowStartHour = prefs.getInt(KEY_WIN_START_H, 5),
            windowStartMinute = prefs.getInt(KEY_WIN_START_M, 0),
            windowEndHour = prefs.getInt(KEY_WIN_END_H, 10),
            windowEndMinute = prefs.getInt(KEY_WIN_END_M, 30),
            affirmations = list.ifEmpty { MorningRitualPrefs.DEFAULT_AFFIRMATIONS },
            lastTriggeredDate = prefs.getString(KEY_LAST_TRIGGER_DATE, null),
            backendBaseUrl = prefs.getString(KEY_BASE_URL, DEFAULT_BASE_URL) ?: DEFAULT_BASE_URL,
        )
    }

    fun saveRitualPrefs(ritual: MorningRitualPrefs) {
        val arr = JSONArray()
        ritual.affirmations
            .take(10)
            .forEach { arr.put(it.trim().take(MorningRitualPrefs.MAX_AFFIRMATION_CHARS)) }
        prefs.edit()
            .putInt(KEY_WIN_START_H, ritual.windowStartHour)
            .putInt(KEY_WIN_START_M, ritual.windowStartMinute)
            .putInt(KEY_WIN_END_H, ritual.windowEndHour)
            .putInt(KEY_WIN_END_M, ritual.windowEndMinute)
            .putString(KEY_AFFIRMATIONS, arr.toString())
            .putString(KEY_LAST_TRIGGER_DATE, ritual.lastTriggeredDate)
            .putString(KEY_BASE_URL, ritual.backendBaseUrl)
            .apply()
    }

    fun loadDailyTodos(): List<DailyTodoEntry> {
        val raw = prefs.getString(KEY_DAILY_TODOS, null) ?: return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            (0 until arr.length()).mapNotNull { i ->
                val obj = arr.optJSONObject(i) ?: return@mapNotNull null
                val id = obj.optString("id").trim()
                val title = obj.optString("title").trim()
                val todoDate = obj.optString("todoDate").trim()
                if (id.isEmpty() || title.isEmpty() || todoDate.isEmpty()) return@mapNotNull null
                DailyTodoEntry(
                    id = id,
                    title = title,
                    todoDate = todoDate,
                    completed = obj.optBoolean("completed", false),
                    carriedFromDate = obj.optString("carriedFromDate").takeIf { it.isNotBlank() },
                )
            }
        }.getOrDefault(emptyList())
    }

    fun saveDailyTodos(todos: List<DailyTodoEntry>) {
        val arr = JSONArray()
        todos.take(100).forEach { item ->
            val obj = JSONObject()
                .put("id", item.id)
                .put("title", item.title.trim().take(200))
                .put("todoDate", item.todoDate)
                .put("completed", item.completed)
            if (!item.carriedFromDate.isNullOrBlank()) {
                obj.put("carriedFromDate", item.carriedFromDate)
            }
            arr.put(obj)
        }
        prefs.edit().putString(KEY_DAILY_TODOS, arr.toString()).apply()
    }

    fun markTriggeredForDate(dateIso: String) {
        prefs.edit().putString(KEY_LAST_TRIGGER_DATE, dateIso).apply()
    }

    fun loadWidgetState(): WidgetDashboardState {
        val bandName = prefs.getString(KEY_W_BAND, ReadinessBand.PEAK.name) ?: ReadinessBand.PEAK.name
        val band = runCatching { ReadinessBand.valueOf(bandName) }.getOrDefault(ReadinessBand.PEAK)
        val affirmations = loadRitualPrefs().affirmations
        return WidgetDashboardState(
            wakeUpClockLabel = prefs.getString(KEY_W_WAKE, "Waiting for watch") ?: "Waiting for watch",
            readinessScore = prefs.getInt(KEY_W_SCORE, 78),
            readinessBand = band,
            sleepHours = prefs.getFloat(KEY_W_SLEEP, 7.4f).toDouble(),
            restingHeartRate = prefs.getInt(KEY_W_RHR, 58),
            steps = prefs.getInt(KEY_W_STEPS, 0),
            workoutTitle = prefs.getString(KEY_W_WORKOUT, "Surya Namskar & Core Strength (40m)")
                ?: "Surya Namskar & Core Strength (40m)",
            morningAffirmation = prefs.getString(KEY_W_AFFIRMATION, affirmations.first())
                ?: affirmations.first(),
            nextMeetingSummary = prefs.getString(KEY_W_NEXT_MEET, "Tap Open OS for 3-Account Auto-Sync")
                ?: "Tap Open OS for 3-Account Auto-Sync",
            openRemindersCount = prefs.getInt(KEY_W_REMINDERS, 0),
            lastUpdatedLabel = prefs.getString(KEY_W_UPDATED, "Tap Sync") ?: "Tap Sync",
        )
    }

    fun saveWidgetState(state: WidgetDashboardState) {
        prefs.edit()
            .putString(KEY_W_WAKE, state.wakeUpClockLabel)
            .putInt(KEY_W_SCORE, state.readinessScore)
            .putString(KEY_W_BAND, state.readinessBand.name)
            .putFloat(KEY_W_SLEEP, state.sleepHours.toFloat())
            .putInt(KEY_W_RHR, state.restingHeartRate)
            .putInt(KEY_W_STEPS, state.steps)
            .putString(KEY_W_WORKOUT, state.workoutTitle)
            .putString(KEY_W_AFFIRMATION, state.morningAffirmation)
            .putString(KEY_W_NEXT_MEET, state.nextMeetingSummary)
            .putInt(KEY_W_REMINDERS, state.openRemindersCount)
            .putString(KEY_W_UPDATED, state.lastUpdatedLabel)
            .apply()
    }

    companion object {
        private const val PREFS_NAME = "personal_os_companion_prefs"
        private const val DEFAULT_BASE_URL = "https://my-personal-os.cloud.run"
        private const val KEY_WIN_START_H = "win_start_h"
        private const val KEY_WIN_START_M = "win_start_m"
        private const val KEY_WIN_END_H = "win_end_h"
        private const val KEY_WIN_END_M = "win_end_m"
        private const val KEY_AFFIRMATIONS = "affirmations_json"
        private const val KEY_DAILY_TODOS = "daily_todos_json"
        private const val KEY_LAST_TRIGGER_DATE = "last_trigger_date"
        private const val KEY_BASE_URL = "base_url"

        private const val KEY_W_WAKE = "w_wake"
        private const val KEY_W_SCORE = "w_score"
        private const val KEY_W_BAND = "w_band"
        private const val KEY_W_SLEEP = "w_sleep"
        private const val KEY_W_RHR = "w_rhr"
        private const val KEY_W_STEPS = "w_steps"
        private const val KEY_W_WORKOUT = "w_workout"
        private const val KEY_W_AFFIRMATION = "w_affirmation"
        private const val KEY_W_NEXT_MEET = "w_next_meet"
        private const val KEY_W_REMINDERS = "w_reminders"
        private const val KEY_W_UPDATED = "w_updated"
    }
}
