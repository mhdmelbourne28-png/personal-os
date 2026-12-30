package run.cloud.personalos.companion

import android.Manifest
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import android.speech.tts.TextToSpeech
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.List
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.RadioButtonUnchecked
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material.icons.filled.WbSunny
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.TextButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.glance.appwidget.updateAll
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch
import run.cloud.personalos.companion.data.RitualStore
import run.cloud.personalos.companion.health.HealthConnectAvailability
import run.cloud.personalos.companion.health.HealthConnectManager
import run.cloud.personalos.companion.model.DailyTodoCarryOverEngine
import run.cloud.personalos.companion.model.DailyTodoEntry
import run.cloud.personalos.companion.model.MorningRitualPrefs
import run.cloud.personalos.companion.model.ReadinessEngine
import run.cloud.personalos.companion.model.WakeUpDetector
import run.cloud.personalos.companion.model.WatchCloudBridge
import run.cloud.personalos.companion.model.WidgetDashboardState
import run.cloud.personalos.companion.notifications.WakeUpNotifier
import run.cloud.personalos.companion.widget.PersonalOsWidget
import run.cloud.personalos.companion.widget.PersonalOsWidgetReceiver
import run.cloud.personalos.companion.worker.WakeUpCheckWorker
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale
import java.util.UUID

// Obsidian Atelier Color System (matched to live Web OS)
private val ObsidianCanvas = Color(0xFF0A0A0C)
private val ObsidianSurface = Color(0xFF131418)
private val ObsidianWell = Color(0xFF0E0F12)
private val ObsidianHairline = Color(0x1FF5F2EB)
private val ChampagneGold = Color(0xFFD8A84E)
private val ChampagneGoldSoft = Color(0x26D8A84E)
private val AlabasterInk = Color(0xFFF5F2EB)
private val StoneMuted = Color(0xFFA49E94)
private val EditorialSage = Color(0xFF54BA90)
private val EditorialRose = Color(0xFFDF7B7B)

private val ObsidianColorScheme = darkColorScheme(
    primary = ChampagneGold,
    onPrimary = ObsidianCanvas,
    secondary = EditorialSage,
    onSecondary = ObsidianCanvas,
    background = ObsidianCanvas,
    onBackground = AlabasterInk,
    surface = ObsidianSurface,
    onSurface = AlabasterInk,
    surfaceVariant = ObsidianWell,
    onSurfaceVariant = StoneMuted,
    outline = ObsidianHairline,
)

class MainActivity : ComponentActivity(), TextToSpeech.OnInitListener {

    private lateinit var store: RitualStore
    private lateinit var healthManager: HealthConnectManager
    private var tts: TextToSpeech? = null
    private var ttsReady = false

    private var healthStatusText by mutableStateOf("Checking Health Connect...")
    private var hasPermissions by mutableStateOf(false)
    private var hasBackgroundPermission by mutableStateOf(false)
    private var hasNotificationPermission by mutableStateOf(true)
    private var isIgnoringBatteryOptimizations by mutableStateOf(true)
    private var widgetState by mutableStateOf(WidgetDashboardState())
    private var ritualPrefs by mutableStateOf(MorningRitualPrefs())
    private var dailyTodos by mutableStateOf<List<DailyTodoEntry>>(emptyList())
    private var statusBanner by mutableStateOf<String?>(null)
    private var speakingAll by mutableStateOf(false)

    private val requestHealthPermissions = registerForActivityResult(
        PermissionController.createRequestPermissionResultContract()
    ) { granted ->
        lifecycleScope.launch {
            hasPermissions = granted.containsAll(HealthConnectManager.CORE_PERMISSIONS)
            refreshStatus()
            if (hasPermissions) {
                WakeUpCheckWorker.schedulePeriodic(this@MainActivity)
                WakeUpCheckWorker.runImmediateSync(this@MainActivity)
                syncWatchNow()
            } else {
                statusBanner = "Grant Sleep, Resting HR, and Steps permissions in Health Connect to enable wake-up alerts."
            }
        }
    }

    private val requestNotificationPermission = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        hasNotificationPermission = granted
        statusBanner = if (granted) {
            "Notifications enabled — wake-up reminders will alert your phone & Nothing Smartwatch."
        } else {
            "Enable notifications so your phone and watch receive morning wake-up reminders."
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        store = RitualStore(this)
        healthManager = HealthConnectManager(this)
        WakeUpNotifier.ensureChannel(this)
        tts = TextToSpeech(this, this)

        ritualPrefs = store.loadRitualPrefs()
        widgetState = store.loadWidgetState()
        dailyTodos = store.loadDailyTodos()

        checkSystemPermissions()
        if (!hasNotificationPermission && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            requestNotificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
        }

        lifecycleScope.launch { refreshStatus() }

        setContent {
            MaterialTheme(colorScheme = ObsidianColorScheme) {
                ObsidianPersonalOsApp(
                    healthStatusText = healthStatusText,
                    hasPermissions = hasPermissions,
                    hasBackgroundPermission = hasBackgroundPermission,
                    hasNotificationPermission = hasNotificationPermission,
                    isIgnoringBatteryOptimizations = isIgnoringBatteryOptimizations,
                    widgetState = widgetState,
                    ritualPrefs = ritualPrefs,
                    dailyTodos = dailyTodos,
                    statusBanner = statusBanner,
                    speakingAll = speakingAll,
                    onDismissBanner = { statusBanner = null },
                    onRequestHealthPermissions = {
                        val toRequest = if (healthManager.isBackgroundReadSupported()) {
                            HealthConnectManager.ALL_PERMISSIONS
                        } else {
                            HealthConnectManager.CORE_PERMISSIONS
                        }
                        requestHealthPermissions.launch(toRequest)
                    },
                    onOpenHealthConnectSettings = { openHealthConnectSettings() },
                    onOpenBatterySettings = { openBatteryOptimizationSettings() },
                    onRequestNotificationPermission = {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                            requestNotificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
                        }
                    },
                    onSyncWatchNow = { syncWatchNow() },
                    onSyncWatchToCloud = { syncWatchToWebCloud() },
                    onTestWakeNotification = { fireTestWakeNotification() },
                    onToggleFallbackAlert = { enabled ->
                        val updated = ritualPrefs.copy(fallbackEnabled = enabled)
                        ritualPrefs = updated
                        store.saveRitualPrefs(updated)
                        WakeUpCheckWorker.schedulePeriodic(this@MainActivity)
                        statusBanner = if (enabled) {
                            "Guaranteed Morning Backup Alert ON (${updated.fallbackClockLabel}) — fires even if Nothing X delays sleep sync."
                        } else {
                            "Morning Backup Alert paused — only live Health Connect sleep wake-up will notify."
                        }
                    },
                    onShiftFallbackTime = { deltaMinutes ->
                        val totalMin = (ritualPrefs.fallbackHour * 60 + ritualPrefs.fallbackMinute + deltaMinutes)
                            .coerceIn(4 * 60 + 30, 11 * 60 + 30)
                        val updated = ritualPrefs.copy(
                            fallbackHour = totalMin / 60,
                            fallbackMinute = totalMin % 60,
                        )
                        ritualPrefs = updated
                        store.saveRitualPrefs(updated)
                        statusBanner = "Guaranteed Morning Backup Alert set to ${updated.fallbackClockLabel}."
                    },
                    onPinWidget = { requestPinHomeScreenWidget() },
                    onOpenWebTab = { tab -> openWebCommandCenter(tab) },
                    onToggleSpeakAll = { toggleSpeakAllAffirmations() },
                    onAddAffirmation = { line ->
                        val clean = line.trim().take(MorningRitualPrefs.MAX_AFFIRMATION_CHARS)
                        if (clean.isNotEmpty()) {
                            val updated = ritualPrefs.copy(
                                affirmations = (ritualPrefs.affirmations + clean).take(10)
                            )
                            ritualPrefs = updated
                            store.saveRitualPrefs(updated)
                            statusBanner = "Saved affirmation and updated your Home-Screen Widget."
                        }
                    },
                    onResetHrcmPlaybook = {
                        val updated = ritualPrefs.copy(affirmations = MorningRitualPrefs.DEFAULT_AFFIRMATIONS)
                        ritualPrefs = updated
                        store.saveRitualPrefs(updated)
                        statusBanner = "Restored all 10 verbatim HRCM™ affirmations."
                    },
                    onAddDailyTodo = { title ->
                        val todayIso = LocalDate.now().toString()
                        val entry = DailyTodoEntry(
                            id = UUID.randomUUID().toString(),
                            title = title.trim().take(200),
                            todoDate = todayIso,
                            completed = false,
                        )
                        val next = listOf(entry) + dailyTodos
                        dailyTodos = next
                        store.saveDailyTodos(next)
                    },
                    onToggleTodo = { id ->
                        val next = dailyTodos.map { if (it.id == id) it.copy(completed = !it.completed) else it }
                        dailyTodos = next
                        store.saveDailyTodos(next)
                    },
                    onDeleteTodo = { id ->
                        val next = dailyTodos.filterNot { it.id == id }
                        dailyTodos = next
                        store.saveDailyTodos(next)
                    },
                    onKeepCarryOverIds = { keepIds, deleteIds ->
                        val todayIso = LocalDate.now().toString()
                        val keepSet = keepIds.toSet()
                        val delSet = deleteIds.toSet()
                        val next = dailyTodos.mapNotNull { item ->
                            when {
                                delSet.contains(item.id) -> null
                                keepSet.contains(item.id) -> item.copy(
                                    carriedFromDate = item.todoDate,
                                    todoDate = todayIso,
                                )
                                else -> item
                            }
                        }
                        dailyTodos = next
                        store.saveDailyTodos(next)
                        statusBanner = "Carry-over applied: kept ${keepIds.size}, deleted ${deleteIds.size}."
                    },
                    onSimulateYesterdayTodo = { id ->
                        val yesterdayIso = LocalDate.now().minusDays(1).toString()
                        val next = dailyTodos.map {
                            if (it.id == id) it.copy(todoDate = yesterdayIso, completed = false) else it
                        }
                        dailyTodos = next
                        store.saveDailyTodos(next)
                        statusBanner = "Moved task to yesterday so you can preview the Keep/Delete prompt."
                    },
                )
            }
        }
    }

    override fun onResume() {
        super.onResume()
        checkSystemPermissions()
        lifecycleScope.launch { refreshStatus() }
    }

    private fun checkSystemPermissions() {
        hasNotificationPermission = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) ==
                PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
        val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager
        isIgnoringBatteryOptimizations = pm?.isIgnoringBatteryOptimizations(packageName) ?: true
    }

    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            tts?.language = Locale.US
            tts?.setSpeechRate(0.95f)
            ttsReady = true
        }
    }

    override fun onDestroy() {
        tts?.stop()
        tts?.shutdown()
        super.onDestroy()
    }

    private fun toggleSpeakAllAffirmations() {
        if (speakingAll) {
            tts?.stop()
            speakingAll = false
            return
        }
        if (!ttsReady) {
            statusBanner = "Speech engine is initializing — tap again in a second."
            return
        }
        speakingAll = true
        tts?.stop()
        val combined = buildString {
            append(MorningRitualPrefs.HRCM_RULE_4_TIP)
            append(" ... ")
            ritualPrefs.affirmations.forEachIndexed { idx, line ->
                append("Affirmation ${idx + 1}. ")
                append(line)
                append(" ... ")
            }
        }
        tts?.speak(combined, TextToSpeech.QUEUE_FLUSH, null, "hrcm_all_10")
        statusBanner = "Reading all 10 HRCM™ affirmations aloud — stand tall with high vocal energy!"
    }

    private suspend fun refreshStatus() {
        val avail = healthManager.checkAvailability()
        hasPermissions = healthManager.hasCorePermissions()
        hasBackgroundPermission = healthManager.hasBackgroundReadPermission()
        healthStatusText = when (avail) {
            HealthConnectAvailability.AVAILABLE ->
                if (hasPermissions) {
                    if (hasBackgroundPermission) {
                        "Connected to Android Health Connect + Background Reads"
                    } else {
                        "Connected (Foreground Only — Enable Background Access for Auto Wake Alerts)"
                    }
                } else {
                    "Health Connect Ready — Grant Watch Permissions"
                }
            HealthConnectAvailability.UPDATE_REQUIRED -> "Update Health Connect in Play Store"
            HealthConnectAvailability.UNAVAILABLE -> "Health Connect unavailable on this device"
        }
        if (hasPermissions) {
            WakeUpCheckWorker.schedulePeriodic(this)
        }
        widgetState = store.loadWidgetState()
    }

    private fun syncWatchNow() {
        lifecycleScope.launch {
            val snap = healthManager.readLatestWatchSnapshot()
            if (snap == null) {
                statusBanner = "Grant Health Connect permissions first (Nothing X -> Health Connect)."
                return@launch
            }
            hasBackgroundPermission = snap.hasBackgroundPermission
            val zone = ZoneId.systemDefault()
            val fmt = DateTimeFormatter.ofPattern("h:mm a").withZone(zone)
            val wakeInstant = snap.wakeUpTimeIso?.let { runCatching { Instant.parse(it) }.getOrNull() }
            val wakeLabel = wakeInstant?.let { fmt.format(it) } ?: "No sleep in Health Connect"

            val readiness = ReadinessEngine.evaluate(
                sleepHours = if (snap.hasRealSleepData) snap.sleepHours else 7.0,
                restingHeartRate = if (snap.hasRealRhrData) snap.restingHeartRate else 60,
            )

            // Also fire today's wake-up notification during foreground sync if it hasn't fired yet
            var wakeNotified = false
            if (wakeInstant != null && WakeUpDetector.shouldTriggerMorningRitual(wakeInstant, ritualPrefs, zone)) {
                val sent = WakeUpNotifier.showMorningWakeUpNotification(
                    context = this@MainActivity,
                    wakeClockLabel = wakeLabel,
                    readiness = readiness,
                    affirmations = ritualPrefs.affirmations,
                )
                if (sent) {
                    store.markTriggeredForDate(snap.dateIso)
                    ritualPrefs = store.loadRitualPrefs()
                    wakeNotified = true
                }
            }

            val diag = when {
                snap.readErrorMessage != null -> snap.readErrorMessage
                snap.hasRealSleepData ->
                    "Live sleep (${"%.1f".format(snap.sleepHours)}h, ${snap.sleepSessionsFound} session(s) from ${snap.sleepOriginPackage ?: "Nothing Watch"})."
                else ->
                    "0 Sleep records found in Health Connect (36h). Open Nothing X -> Profile -> Health Connect -> turn Sleep ON, then tap Sync Watch Now."
            }

            val nextWidget = widgetState.copy(
                wakeUpClockLabel = wakeLabel,
                readinessScore = if (snap.hasRealSleepData) readiness.score else 0,
                readinessBand = readiness.band,
                sleepHours = if (snap.hasRealSleepData) snap.sleepHours else 0.0,
                restingHeartRate = if (snap.hasRealRhrData) snap.restingHeartRate else 0,
                steps = snap.steps,
                workoutTitle = "${readiness.workoutTitle} (${readiness.workoutDurationMin}m)",
                morningAffirmation = ritualPrefs.affirmations.firstOrNull().orEmpty(),
                lastUpdatedLabel = "Synced ${fmt.format(Instant.now())}",
                hasRealSleepData = snap.hasRealSleepData,
                hasRealRhrData = snap.hasRealRhrData,
                sleepSessionsFound = snap.sleepSessionsFound,
                sleepOriginLabel = snap.sleepOriginPackage ?: "Nothing X (awaiting sleep write)",
                lastWakeIso = snap.wakeUpTimeIso,
                lastSyncDateIso = snap.dateIso,
                lastSyncDiagnostic = diag,
            )
            store.saveWidgetState(nextWidget)
            widgetState = nextWidget
            PersonalOsWidget().updateAll(this@MainActivity)

            statusBanner = if (snap.hasRealSleepData) {
                val rhrLabel = if (snap.hasRealRhrData) "${snap.restingHeartRate} bpm" else "RHR n/a"
                val notifSuffix = if (wakeNotified) " Morning alert sent!" else ""
                "Synced Nothing Watch: ${"%.1f".format(snap.sleepHours)}h sleep (Wake $wakeLabel) • $rhrLabel • ${snap.steps} steps.$notifSuffix Tap 'Sync Watch -> Web Cloud' to update Web OS."
            } else {
                "Health Connect checked (${snap.steps} steps), but 0 Sleep sessions found in last 36h. Open Nothing X -> Profile -> Health Connect -> enable Sleep, then tap Sync Watch Now."
            }
        }
    }

    private fun syncWatchToWebCloud() {
        lifecycleScope.launch {
            if (hasPermissions) {
                // Pull freshest watch numbers right before bridging to Aurelia Web OS
                val snap = healthManager.readLatestWatchSnapshot()
                if (snap != null) {
                    val zone = ZoneId.systemDefault()
                    val fmt = DateTimeFormatter.ofPattern("h:mm a").withZone(zone)
                    val wakeLabel = snap.wakeUpTimeIso
                        ?.let { runCatching { fmt.format(Instant.parse(it)) }.getOrNull() }
                        ?: "No sleep in Health Connect"
                    val readiness = ReadinessEngine.evaluate(
                        sleepHours = if (snap.hasRealSleepData) snap.sleepHours else 7.0,
                        restingHeartRate = if (snap.hasRealRhrData) snap.restingHeartRate else 60,
                    )
                    val nextWidget = widgetState.copy(
                        wakeUpClockLabel = wakeLabel,
                        readinessScore = if (snap.hasRealSleepData) readiness.score else 0,
                        readinessBand = readiness.band,
                        sleepHours = if (snap.hasRealSleepData) snap.sleepHours else 0.0,
                        restingHeartRate = if (snap.hasRealRhrData) snap.restingHeartRate else 0,
                        steps = snap.steps,
                        hasRealSleepData = snap.hasRealSleepData,
                        hasRealRhrData = snap.hasRealRhrData,
                        sleepSessionsFound = snap.sleepSessionsFound,
                        sleepOriginLabel = snap.sleepOriginPackage ?: widgetState.sleepOriginLabel,
                        lastWakeIso = snap.wakeUpTimeIso,
                        lastSyncDateIso = snap.dateIso,
                        lastUpdatedLabel = "Synced ${fmt.format(Instant.now())}",
                    )
                    store.saveWidgetState(nextWidget)
                    widgetState = nextWidget
                }
            }
            val dateIso = widgetState.lastSyncDateIso ?: LocalDate.now().toString()
            val urlStr = WatchCloudBridge.buildWebSyncUrl(
                baseUrl = BuildConfig.PERSONAL_OS_BASE_URL,
                tab = "health",
                state = widgetState,
                dateIso = dateIso,
            )
            CustomTabsIntent.Builder().build().launchUrl(this@MainActivity, Uri.parse(urlStr))
        }
    }

    private fun openHealthConnectSettings() {
        val opened = runCatching {
            startActivity(healthManager.buildHealthConnectSettingsIntent())
            true
        }.getOrDefault(false)
        if (!opened) {
            runCatching {
                startActivity(
                    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                        data = Uri.fromParts("package", packageName, null)
                    }
                )
            }
            statusBanner = "Open Settings -> Security & privacy -> Privacy controls -> Health Connect -> App permissions -> Aurelia OS."
        }
    }

    private fun openBatteryOptimizationSettings() {
        val opened = runCatching {
            startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
            true
        }.getOrDefault(false)
        if (!opened) {
            runCatching {
                startActivity(
                    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                        data = Uri.fromParts("package", packageName, null)
                    }
                )
            }
        }
        statusBanner = "Find Aurelia OS -> Battery -> select Unrestricted so Android never delays your morning wake-up alert."
    }

    private fun fireTestWakeNotification() {
        val readiness = ReadinessEngine.evaluate(
            sleepHours = if (widgetState.hasRealSleepData) widgetState.sleepHours else 7.4,
            restingHeartRate = if (widgetState.hasRealRhrData) widgetState.restingHeartRate else 58,
        )
        val fmt = DateTimeFormatter.ofPattern("h:mm a").withZone(ZoneId.systemDefault())
        val fired = WakeUpNotifier.showMorningWakeUpNotification(
            context = this,
            wakeClockLabel = fmt.format(Instant.now()),
            readiness = readiness,
            affirmations = ritualPrefs.affirmations,
        )
        statusBanner = if (fired) {
            "Wake-up notification sent! Check your phone & Nothing Smartwatch."
        } else {
            "Grant notification permission to preview the Watch-mirrored wake-up alert."
        }
    }

    private fun requestPinHomeScreenWidget() {
        val manager = AppWidgetManager.getInstance(this)
        val provider = ComponentName(this, PersonalOsWidgetReceiver::class.java)
        if (manager.isRequestPinAppWidgetSupported) {
            manager.requestPinAppWidget(provider, null, null)
            statusBanner = "Confirm the Android prompt to pin Aurelia OS to your home screen."
        } else {
            statusBanner = "Long-press your home screen -> Widgets -> Aurelia OS Command Widget."
        }
    }

    private fun openWebCommandCenter(tab: String = "command") {
        val dateIso = widgetState.lastSyncDateIso ?: LocalDate.now().toString()
        val urlStr = WatchCloudBridge.buildWebSyncUrl(
            baseUrl = BuildConfig.PERSONAL_OS_BASE_URL,
            tab = tab,
            state = widgetState,
            dateIso = dateIso,
        )
        CustomTabsIntent.Builder().build().launchUrl(this, Uri.parse(urlStr))
    }
}

@Composable
private fun ObsidianPersonalOsApp(
    healthStatusText: String,
    hasPermissions: Boolean,
    hasBackgroundPermission: Boolean,
    hasNotificationPermission: Boolean,
    isIgnoringBatteryOptimizations: Boolean,
    widgetState: WidgetDashboardState,
    ritualPrefs: MorningRitualPrefs,
    dailyTodos: List<DailyTodoEntry>,
    statusBanner: String?,
    speakingAll: Boolean,
    onDismissBanner: () -> Unit,
    onRequestHealthPermissions: () -> Unit,
    onOpenHealthConnectSettings: () -> Unit,
    onOpenBatterySettings: () -> Unit,
    onRequestNotificationPermission: () -> Unit,
    onSyncWatchNow: () -> Unit,
    onSyncWatchToCloud: () -> Unit,
    onTestWakeNotification: () -> Unit,
    onToggleFallbackAlert: (Boolean) -> Unit,
    onShiftFallbackTime: (Int) -> Unit,
    onPinWidget: () -> Unit,
    onOpenWebTab: (String) -> Unit,
    onToggleSpeakAll: () -> Unit,
    onAddAffirmation: (String) -> Unit,
    onResetHrcmPlaybook: () -> Unit,
    onAddDailyTodo: (String) -> Unit,
    onToggleTodo: (String) -> Unit,
    onDeleteTodo: (String) -> Unit,
    onKeepCarryOverIds: (List<String>, List<String>) -> Unit,
    onSimulateYesterdayTodo: (String) -> Unit,
) {
    var selectedTab by remember { mutableIntStateOf(0) }
    val checkedAffirmations = remember { mutableStateMapOf<Int, Boolean>() }
    val todayIso = remember { LocalDate.now().toString() }
    val todoPartition = remember(dailyTodos, todayIso) {
        DailyTodoCarryOverEngine.partition(dailyTodos, todayIso)
    }

    Scaffold(
        containerColor = ObsidianCanvas,
        bottomBar = {
            NavigationBar(
                containerColor = Color(0xFF0D0E12),
                tonalElevation = 0.dp,
            ) {
                val navItems = listOf(
                    Triple("Home OS", Icons.Filled.Home, 0),
                    Triple("Watch", Icons.Filled.Favorite, 1),
                    Triple("HRCM 10", Icons.Filled.WbSunny, 2),
                    Triple("To-Do", Icons.Filled.List, 3),
                )
                navItems.forEach { (label, icon, index) ->
                    NavigationBarItem(
                        selected = selectedTab == index,
                        onClick = { selectedTab = index },
                        icon = { Icon(icon, contentDescription = label) },
                        label = { Text(label, fontSize = 11.sp) },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = ChampagneGold,
                            selectedTextColor = ChampagneGold,
                            indicatorColor = ChampagneGoldSoft,
                            unselectedIconColor = StoneMuted,
                            unselectedTextColor = StoneMuted,
                        ),
                    )
                }
            }
        },
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(ObsidianCanvas)
                .padding(innerPadding)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 18.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            if (!statusBanner.isNullOrBlank()) {
                Surface(
                    color = ChampagneGoldSoft,
                    shape = RoundedCornerShape(14.dp),
                    border = BorderStroke(1.dp, ChampagneGold.copy(alpha = 0.45f)),
                    modifier = Modifier.fillMaxWidth().clickable { onDismissBanner() },
                ) {
                    Text(
                        text = statusBanner,
                        modifier = Modifier.padding(14.dp),
                        color = AlabasterInk,
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            }

            when (selectedTab) {
                0 -> HomeCommandTab(
                    widgetState = widgetState,
                    affirmationsDone = checkedAffirmations.values.count { it },
                    affirmationsTotal = ritualPrefs.affirmations.size,
                    todosDone = todoPartition.todayTodos.count { it.completed },
                    todosTotal = todoPartition.todayTodos.size,
                    pendingCarryCount = todoPartition.pendingCarryOverTodos.size,
                    onPinWidget = onPinWidget,
                    onOpenWebTab = onOpenWebTab,
                    onJumpToTab = { selectedTab = it },
                )
                1 -> WatchHealthTab(
                    healthStatusText = healthStatusText,
                    hasPermissions = hasPermissions,
                    hasBackgroundPermission = hasBackgroundPermission,
                    hasNotificationPermission = hasNotificationPermission,
                    isIgnoringBatteryOptimizations = isIgnoringBatteryOptimizations,
                    widgetState = widgetState,
                    ritualPrefs = ritualPrefs,
                    onRequestHealthPermissions = onRequestHealthPermissions,
                    onOpenHealthConnectSettings = onOpenHealthConnectSettings,
                    onOpenBatterySettings = onOpenBatterySettings,
                    onRequestNotificationPermission = onRequestNotificationPermission,
                    onSyncWatchNow = onSyncWatchNow,
                    onSyncWatchToCloud = onSyncWatchToCloud,
                    onTestWakeNotification = onTestWakeNotification,
                    onToggleFallbackAlert = onToggleFallbackAlert,
                    onShiftFallbackTime = onShiftFallbackTime,
                    onOpenFitnessWeb = { onOpenWebTab("health") },
                )
                2 -> HrcmAffirmationsTab(
                    ritualPrefs = ritualPrefs,
                    checkedMap = checkedAffirmations,
                    speakingAll = speakingAll,
                    onToggleSpeakAll = onToggleSpeakAll,
                    onAddAffirmation = onAddAffirmation,
                    onResetHrcmPlaybook = onResetHrcmPlaybook,
                )
                else -> DailyTodoTab(
                    todayIso = todayIso,
                    todayTodos = todoPartition.todayTodos,
                    pendingCarryOverTodos = todoPartition.pendingCarryOverTodos,
                    onAddDailyTodo = onAddDailyTodo,
                    onToggleTodo = onToggleTodo,
                    onDeleteTodo = onDeleteTodo,
                    onKeepCarryOverIds = onKeepCarryOverIds,
                    onSimulateYesterdayTodo = onSimulateYesterdayTodo,
                )
            }

            Spacer(modifier = Modifier.height(12.dp))
        }
    }
}

@Composable
private fun HomeCommandTab(
    widgetState: WidgetDashboardState,
    affirmationsDone: Int,
    affirmationsTotal: Int,
    todosDone: Int,
    todosTotal: Int,
    pendingCarryCount: Int,
    onPinWidget: () -> Unit,
    onOpenWebTab: (String) -> Unit,
    onJumpToTab: (Int) -> Unit,
) {
    val today = remember { LocalDate.now() }
    val daysHealth = maxOf(0L, ChronoUnit.DAYS.between(today, LocalDate.of(2027, 5, 19)))
    val daysCareer = maxOf(0L, ChronoUnit.DAYS.between(today, LocalDate.of(2028, 12, 31)))
    val daysMoney = maxOf(0L, ChronoUnit.DAYS.between(today, LocalDate.of(2032, 3, 28)))

    Text(
        text = "HRCM™ MASTERY COMMAND",
        color = ChampagneGold,
        fontSize = 11.sp,
        fontWeight = FontWeight.Bold,
        letterSpacing = 1.4.sp,
    )
    Text(
        text = "Aurelia OS",
        style = MaterialTheme.typography.headlineMedium,
        fontWeight = FontWeight.Bold,
        color = AlabasterInk,
    )
    Text(
        text = "Scrollable Native Android Hub • Nothing Watch • 10 HRCM™ Affirmations • 3-Account Auto-Sync",
        style = MaterialTheme.typography.bodySmall,
        color = StoneMuted,
    )

    // Momentum Summary Card
    AtelierCard {
        Text("DAILY MOMENTUM SNAPSHOT", color = ChampagneGold, fontSize = 11.sp, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(6.dp))
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            MetricPill(
                "Readiness",
                if (widgetState.hasRealSleepData) "${widgetState.readinessScore}/100" else "Sync Watch",
                if (widgetState.hasRealSleepData) EditorialSage else ChampagneGold,
            )
            MetricPill("HRCM", "$affirmationsDone/$affirmationsTotal", ChampagneGold)
            MetricPill("To-Dos", "$todosDone/$todosTotal", AlabasterInk)
        }
        if (pendingCarryCount > 0) {
            Spacer(Modifier.height(8.dp))
            OutlinedButton(
                onClick = { onJumpToTab(3) },
                modifier = Modifier.fillMaxWidth(),
                border = BorderStroke(1.dp, ChampagneGold.copy(alpha = 0.6f)),
            ) {
                Text("Review $pendingCarryCount Unfinished Task(s) From Earlier", color = ChampagneGold)
            }
        }
    }

    // 4 HRCM Destiny Countdowns
    AtelierCard {
        Text("4 HRCM™ NORTH-STAR DESTINY", color = ChampagneGold, fontSize = 11.sp, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(8.dp))
        DestinyRow("Health", "75 kgs Ideal Body (19 May 2027)", "$daysHealth days", EditorialSage)
        DestinyRow("Relationships", "Kinjal, Teertha & Jianshi", "Daily Anchor", EditorialRose)
        DestinyRow("Career", "AI Consultant & YouTube (31 Dec 2028)", "$daysCareer days", ChampagneGold)
        DestinyRow("Money", "200,000 AUD / month (28 Mar 2032)", "$daysMoney days", Color(0xFF5EEAD4))
    }

    // Launch Full Cloud OS Tabs Directly
    AtelierCard {
        Text("OPEN LIVE CLOUD MODULES (AUTO-SYNC + 3D CINEMA)", color = ChampagneGold, fontSize = 11.sp, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(10.dp))
        Button(
            onClick = { onOpenWebTab("command") },
            modifier = Modifier.fillMaxWidth(),
            colors = ButtonDefaults.buttonColors(containerColor = ChampagneGold, contentColor = ObsidianCanvas),
        ) {
            Text("Open Full Aurelia OS Dashboard", fontWeight = FontWeight.Bold)
        }
        Spacer(Modifier.height(8.dp))
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(
                onClick = { onOpenWebTab("workspace") },
                modifier = Modifier.weight(1f),
                border = BorderStroke(1.dp, ObsidianHairline),
            ) {
                Text("3 Accounts", color = AlabasterInk, fontSize = 12.sp)
            }
            OutlinedButton(
                onClick = { onOpenWebTab("studio") },
                modifier = Modifier.weight(1f),
                border = BorderStroke(1.dp, ObsidianHairline),
            ) {
                Text("Cinema Studio", color = AlabasterInk, fontSize = 12.sp)
            }
        }
        Spacer(Modifier.height(8.dp))
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(
                onClick = { onOpenWebTab("assistant") },
                modifier = Modifier.weight(1f),
                border = BorderStroke(1.dp, ObsidianHairline),
            ) {
                Text("AI Assistant", color = AlabasterInk, fontSize = 12.sp)
            }
            OutlinedButton(
                onClick = onPinWidget,
                modifier = Modifier.weight(1f),
                border = BorderStroke(1.dp, ChampagneGold.copy(alpha = 0.5f)),
            ) {
                Text("Pin Widget", color = ChampagneGold, fontSize = 12.sp)
            }
        }
    }
}

@Composable
private fun WatchHealthTab(
    healthStatusText: String,
    hasPermissions: Boolean,
    hasBackgroundPermission: Boolean,
    hasNotificationPermission: Boolean,
    isIgnoringBatteryOptimizations: Boolean,
    widgetState: WidgetDashboardState,
    ritualPrefs: MorningRitualPrefs,
    onRequestHealthPermissions: () -> Unit,
    onOpenHealthConnectSettings: () -> Unit,
    onOpenBatterySettings: () -> Unit,
    onRequestNotificationPermission: () -> Unit,
    onSyncWatchNow: () -> Unit,
    onSyncWatchToCloud: () -> Unit,
    onTestWakeNotification: () -> Unit,
    onToggleFallbackAlert: (Boolean) -> Unit,
    onShiftFallbackTime: (Int) -> Unit,
    onOpenFitnessWeb: () -> Unit,
) {
    Text("NOTHING SMARTWATCH & FITNESS", color = ChampagneGold, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.4.sp)
    Text("Wake-Up & Body Readiness", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = AlabasterInk)

    // Primary Watch Status Card
    AtelierCard {
        Text(
            text = healthStatusText,
            color = if (hasPermissions && hasBackgroundPermission) EditorialSage else ChampagneGold,
            style = MaterialTheme.typography.labelLarge,
            fontWeight = FontWeight.SemiBold,
        )
        Spacer(Modifier.height(6.dp))
        val sleepDisplay = if (widgetState.hasRealSleepData) "${"%.1f".format(widgetState.sleepHours)}h" else "No Sleep Yet"
        val rhrDisplay = if (widgetState.hasRealRhrData) "${widgetState.restingHeartRate} bpm" else "No RHR Yet"
        val readinessDisplay = if (widgetState.hasRealSleepData) {
            "${widgetState.readinessScore}/100 (${widgetState.readinessBand.label})"
        } else {
            "Awaiting Nothing X sleep write"
        }
        Text(
            text = "Wake-Up: ${widgetState.wakeUpClockLabel} • Readiness $readinessDisplay",
            color = AlabasterInk,
            fontWeight = FontWeight.Bold,
        )
        Text(
            text = "Exercise: ${widgetState.workoutTitle}",
            color = ChampagneGold,
            style = MaterialTheme.typography.bodyMedium,
        )
        Text(
            text = "Sleep $sleepDisplay • RHR $rhrDisplay • ${widgetState.steps} steps • ${widgetState.lastUpdatedLabel}",
            color = StoneMuted,
            style = MaterialTheme.typography.bodySmall,
        )
        Spacer(Modifier.height(10.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            Button(
                onClick = if (hasPermissions) onSyncWatchNow else onRequestHealthPermissions,
                modifier = Modifier.weight(1f),
                colors = ButtonDefaults.buttonColors(containerColor = ChampagneGold, contentColor = ObsidianCanvas),
            ) {
                Text(if (hasPermissions) "Sync Watch Now" else "Grant Watch Access", fontWeight = FontWeight.Bold, fontSize = 12.sp)
            }
            OutlinedButton(
                onClick = onTestWakeNotification,
                modifier = Modifier.weight(1f),
                border = BorderStroke(1.dp, ObsidianHairline),
            ) {
                Text("Test Wake Alert", color = AlabasterInk, fontSize = 12.sp)
            }
        }
        Spacer(Modifier.height(8.dp))
        Button(
            onClick = onSyncWatchToCloud,
            modifier = Modifier.fillMaxWidth(),
            colors = ButtonDefaults.buttonColors(containerColor = EditorialSage, contentColor = ObsidianCanvas),
        ) {
            Text("Sync Watch -> Aurelia Web OS Cloud", fontWeight = FontWeight.Bold, fontSize = 12.sp)
        }
    }

    // Simplified one-tap Watch & Wake-up setup card
    var showSetupDetails by remember { mutableStateOf(false) }
    val missingSteps = buildList {
        if (!hasPermissions) add("Allow Health Connect read")
        if (!hasBackgroundPermission) add("Allow background health read")
        if (!hasNotificationPermission) add("Allow notifications")
        if (!isIgnoringBatteryOptimizations) add("Set battery to Unrestricted")
    }
    AtelierCard {
        Text("WATCH & WAKE-UP SETUP", color = ChampagneGold, fontSize = 11.sp, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(6.dp))
        Text(
            text = if (missingSteps.isEmpty()) "All set. Wake-up alerts and watch sync are fully active." else "${missingSteps.size} quick step(s) left: ${missingSteps.first()}",
            color = if (missingSteps.isEmpty()) EditorialSage else AlabasterInk,
            style = MaterialTheme.typography.bodyMedium,
        )
        Spacer(Modifier.height(8.dp))
        if (missingSteps.isNotEmpty()) {
            Button(
                onClick = {
                    when {
                        !hasPermissions -> onRequestHealthPermissions()
                        !hasBackgroundPermission -> onOpenHealthConnectSettings()
                        !hasNotificationPermission -> onRequestNotificationPermission()
                        else -> onOpenBatterySettings()
                    }
                },
                modifier = Modifier.fillMaxWidth(),
                colors = ButtonDefaults.buttonColors(containerColor = ChampagneGold, contentColor = ObsidianCanvas),
            ) {
                Text("Fix next step", fontWeight = FontWeight.Bold)
            }
        } else if (!widgetState.hasRealSleepData) {
            Text(
                text = "No sleep found yet. Open Nothing X once, then tap Sync Watch Now.",
                color = StoneMuted,
                fontSize = 12.sp,
            )
        }
        Spacer(Modifier.height(6.dp))
        TextButton(onClick = { showSetupDetails = !showSetupDetails }) {
            Text(if (showSetupDetails) "Hide details" else "Show details", color = ChampagneGold, fontSize = 11.sp)
        }
        if (showSetupDetails) {
            DiagnosticStatusRow("Health Connect Core Read", if (hasPermissions) "Granted" else "Missing", hasPermissions)
            DiagnosticStatusRow("Background Health Read", if (hasBackgroundPermission) "Granted" else "OFF (blocks auto wake)", hasBackgroundPermission)
            DiagnosticStatusRow("Notifications", if (hasNotificationPermission) "Allowed" else "Blocked", hasNotificationPermission)
            DiagnosticStatusRow("Battery Background Mode", if (isIgnoringBatteryOptimizations) "Unrestricted" else "Optimized (delays wake)", isIgnoringBatteryOptimizations)
            DiagnosticStatusRow(
                "36h Sleep Sessions Found",
                "${widgetState.sleepSessionsFound} (${widgetState.sleepOriginLabel})",
                widgetState.hasRealSleepData,
            )
            Spacer(Modifier.height(6.dp))
            Text(text = widgetState.lastSyncDiagnostic, color = StoneMuted, style = MaterialTheme.typography.bodySmall, lineHeight = 18.sp)
            Spacer(Modifier.height(6.dp))
            Text(
                text = "Nothing Watch: Nothing X -> Profile -> Third-Party Apps / Health Connect -> turn Sleep, Heart Rate, Steps ON.",
                color = StoneMuted,
                fontSize = 11.sp,
                lineHeight = 16.sp,
            )
        }
    }

    // Guaranteed Morning Backup Alert Card (so Nothing X sync lag never skips your morning ritual)
    AtelierCard {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text("GUARANTEED MORNING WAKE ALERT", color = ChampagneGold, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                Text(
                    text = "Watch window ${ritualPrefs.windowLabel} • Backup at ${ritualPrefs.fallbackClockLabel}",
                    color = AlabasterInk,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium,
                )
            }
            Switch(
                checked = ritualPrefs.fallbackEnabled,
                onCheckedChange = onToggleFallbackAlert,
                colors = SwitchDefaults.colors(
                    checkedThumbColor = ObsidianCanvas,
                    checkedTrackColor = ChampagneGold,
                ),
            )
        }
        Text(
            text = "Fires immediately when your Nothing Watch ends sleep — and guarantees a backup alert at ${ritualPrefs.fallbackClockLabel} if Nothing X hasn't synced yet.",
            color = StoneMuted,
            fontSize = 11.sp,
            lineHeight = 16.sp,
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedButton(
                onClick = { onShiftFallbackTime(-30) },
                modifier = Modifier.weight(1f),
                border = BorderStroke(1.dp, ObsidianHairline),
            ) {
                Text("-30 min", color = AlabasterInk, fontSize = 12.sp)
            }
            OutlinedButton(
                onClick = { onShiftFallbackTime(30) },
                modifier = Modifier.weight(1f),
                border = BorderStroke(1.dp, ObsidianHairline),
            ) {
                Text("+30 min", color = AlabasterInk, fontSize = 12.sp)
            }
        }
        Spacer(Modifier.height(4.dp))
        OutlinedButton(
            onClick = onOpenFitnessWeb,
            modifier = Modifier.fillMaxWidth(),
            border = BorderStroke(1.dp, ObsidianHairline),
        ) {
            Text("Open Full Fitness Coach Analytics", color = AlabasterInk, fontSize = 12.sp)
        }
    }
}

@Composable
private fun DiagnosticStatusRow(label: String, value: String, ok: Boolean) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(label, color = StoneMuted, fontSize = 11.sp, modifier = Modifier.weight(1f))
        Text(
            text = value,
            color = if (ok) EditorialSage else EditorialRose,
            fontSize = 11.sp,
            fontWeight = FontWeight.SemiBold,
        )
    }
}

@Composable
private fun HrcmAffirmationsTab(
    ritualPrefs: MorningRitualPrefs,
    checkedMap: MutableMap<Int, Boolean>,
    speakingAll: Boolean,
    onToggleSpeakAll: () -> Unit,
    onAddAffirmation: (String) -> Unit,
    onResetHrcmPlaybook: () -> Unit,
) {
    var newLine by remember { mutableStateOf("") }
    val done = checkedMap.values.count { it }
    val total = ritualPrefs.affirmations.size.coerceAtLeast(1)

    Text("10 HRCM™ AFFIRMATIONS • RULE 4", color = ChampagneGold, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.4.sp)
    Text("Morning Frequency Activation", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = AlabasterInk)

    // Quick Rule 4 Tip
    Surface(
        color = ChampagneGoldSoft,
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.dp, ChampagneGold.copy(alpha = 0.45f)),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("QUICK RULE 4 TIP TO FINE-TUNE YOUR FREQUENCY", color = ChampagneGold, fontSize = 10.sp, fontWeight = FontWeight.Bold)
            Text(
                text = "\"${MorningRitualPrefs.HRCM_RULE_4_TIP}\"",
                color = AlabasterInk,
                fontStyle = FontStyle.Italic,
                style = MaterialTheme.typography.bodySmall,
            )
            Spacer(Modifier.height(4.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                Button(
                    onClick = onToggleSpeakAll,
                    modifier = Modifier.weight(1f),
                    colors = ButtonDefaults.buttonColors(containerColor = ChampagneGold, contentColor = ObsidianCanvas),
                ) {
                    Icon(
                        imageVector = if (speakingAll) Icons.Filled.Stop else Icons.Filled.PlayArrow,
                        contentDescription = null,
                        modifier = Modifier.size(16.dp),
                    )
                    Text(if (speakingAll) " Stop Reading" else " Read All 10 Aloud", fontWeight = FontWeight.Bold)
                }
                OutlinedButton(
                    onClick = onResetHrcmPlaybook,
                    border = BorderStroke(1.dp, ObsidianHairline),
                ) {
                    Icon(Icons.Filled.Refresh, contentDescription = "Reset", tint = StoneMuted, modifier = Modifier.size(16.dp))
                }
            }
        }
    }

    LinearProgressIndicator(
        progress = { done.toFloat() / total.toFloat() },
        modifier = Modifier.fillMaxWidth().height(6.dp),
        color = ChampagneGold,
        trackColor = ObsidianSurface,
    )
    Text("$done / $total spoken aloud today", color = StoneMuted, fontSize = 12.sp)

    ritualPrefs.affirmations.forEachIndexed { idx, line ->
        val meta = MorningRitualPrefs.HRCM_SLOT_META.getOrNull(idx)
        val checked = checkedMap[idx] == true
        AtelierCard {
            Row(
                verticalAlignment = Alignment.Top,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.fillMaxWidth().clickable { checkedMap[idx] = !checked },
            ) {
                Icon(
                    imageVector = if (checked) Icons.Filled.CheckCircle else Icons.Filled.RadioButtonUnchecked,
                    contentDescription = null,
                    tint = if (checked) EditorialSage else StoneMuted,
                    modifier = Modifier.padding(top = 2.dp).size(20.dp),
                )
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    if (meta != null) {
                        Text(
                            text = "${idx + 1}. ${meta.area.uppercase()} • ${meta.frequency} • ${meta.focus}",
                            color = ChampagneGold,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                    Text(
                        text = line,
                        color = if (checked) StoneMuted else AlabasterInk,
                        style = MaterialTheme.typography.bodySmall,
                        lineHeight = 19.sp,
                    )
                }
            }
        }
    }

    AtelierCard {
        OutlinedTextField(
            value = newLine,
            onValueChange = { newLine = it },
            label = { Text("Add custom affirmation (up to 360 chars)") },
            modifier = Modifier.fillMaxWidth(),
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = ChampagneGold,
                unfocusedBorderColor = ObsidianHairline,
                focusedTextColor = AlabasterInk,
                unfocusedTextColor = AlabasterInk,
            ),
        )
        Spacer(Modifier.height(8.dp))
        Button(
            onClick = {
                if (newLine.isNotBlank()) {
                    onAddAffirmation(newLine)
                    newLine = ""
                }
            },
            colors = ButtonDefaults.buttonColors(containerColor = ChampagneGold, contentColor = ObsidianCanvas),
        ) {
            Text("Save Affirmation", fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
private fun DailyTodoTab(
    todayIso: String,
    todayTodos: List<DailyTodoEntry>,
    pendingCarryOverTodos: List<DailyTodoEntry>,
    onAddDailyTodo: (String) -> Unit,
    onToggleTodo: (String) -> Unit,
    onDeleteTodo: (String) -> Unit,
    onKeepCarryOverIds: (List<String>, List<String>) -> Unit,
    onSimulateYesterdayTodo: (String) -> Unit,
) {
    var newTaskText by remember { mutableStateOf("") }
    val selectedKeepMap = remember(pendingCarryOverTodos) {
        mutableStateMapOf<String, Boolean>().apply {
            pendingCarryOverTodos.forEach { put(it.id, true) }
        }
    }

    Text("SMART DAILY TO-DO • $todayIso", color = ChampagneGold, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.4.sp)
    Text("Today's Execution List", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = AlabasterInk)
    Text(
        "Unfinished tasks automatically ask you the next day which ones to Keep for Today and which to Delete.",
        style = MaterialTheme.typography.bodySmall,
        color = StoneMuted,
    )

    // Automatic Next-Day Carry-Over Prompt
    if (pendingCarryOverTodos.isNotEmpty()) {
        Surface(
            color = ChampagneGoldSoft,
            shape = RoundedCornerShape(16.dp),
            border = BorderStroke(1.dp, ChampagneGold.copy(alpha = 0.55f)),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    "MORNING ROLLOVER CHECK (${pendingCarryOverTodos.size} UNFINISHED)",
                    color = ChampagneGold,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                )
                Text(
                    "Check only the tasks you want to Keep for Today. Unchecked tasks will be deleted.",
                    color = AlabasterInk,
                    fontSize = 12.sp,
                )
                pendingCarryOverTodos.forEach { item ->
                    val checked = selectedKeepMap[item.id] ?: true
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Checkbox(
                            checked = checked,
                            onCheckedChange = { selectedKeepMap[item.id] = it },
                            colors = CheckboxDefaults.colors(checkedColor = ChampagneGold, checkmarkColor = ObsidianCanvas),
                        )
                        Column(modifier = Modifier.weight(1f)) {
                            Text(item.title, color = AlabasterInk, fontSize = 13.sp, fontWeight = FontWeight.Medium)
                            Text(
                                "From ${item.todoDate} • ${if (checked) "Keep for Today" else "Delete"}",
                                color = if (checked) EditorialSage else EditorialRose,
                                fontSize = 11.sp,
                            )
                        }
                    }
                }
                val keepIds = pendingCarryOverTodos.filter { selectedKeepMap[it.id] != false }.map { it.id }
                val deleteIds = pendingCarryOverTodos.filter { selectedKeepMap[it.id] == false }.map { it.id }
                Button(
                    onClick = { onKeepCarryOverIds(keepIds, deleteIds) },
                    modifier = Modifier.fillMaxWidth(),
                    colors = ButtonDefaults.buttonColors(containerColor = ChampagneGold, contentColor = ObsidianCanvas),
                ) {
                    Text("Apply Selection (Keep ${keepIds.size} · Delete ${deleteIds.size})", fontWeight = FontWeight.Bold)
                }
            }
        }
    }

    // Add Today's Task
    AtelierCard {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            OutlinedTextField(
                value = newTaskText,
                onValueChange = { newTaskText = it },
                placeholder = { Text("Add today's task...", color = StoneMuted) },
                singleLine = true,
                modifier = Modifier.weight(1f),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = ChampagneGold,
                    unfocusedBorderColor = ObsidianHairline,
                    focusedTextColor = AlabasterInk,
                    unfocusedTextColor = AlabasterInk,
                ),
            )
            Button(
                onClick = {
                    if (newTaskText.isNotBlank()) {
                        onAddDailyTodo(newTaskText)
                        newTaskText = ""
                    }
                },
                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 14.dp),
                colors = ButtonDefaults.buttonColors(containerColor = ChampagneGold, contentColor = ObsidianCanvas),
            ) {
                Icon(Icons.Filled.Add, contentDescription = "Add To-Do")
            }
        }
    }

    if (todayTodos.isEmpty()) {
        AtelierCard {
            Text(
                "No tasks for today yet. Add your top 3–5 wins above!",
                color = StoneMuted,
                style = MaterialTheme.typography.bodySmall,
            )
        }
    } else {
        todayTodos.forEach { item ->
            AtelierCard {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    IconButton(onClick = { onToggleTodo(item.id) }) {
                        Icon(
                            imageVector = if (item.completed) Icons.Filled.CheckCircle else Icons.Filled.RadioButtonUnchecked,
                            contentDescription = "Toggle task",
                            tint = if (item.completed) EditorialSage else StoneMuted,
                        )
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = item.title,
                            color = if (item.completed) StoneMuted else AlabasterInk,
                            textDecoration = if (item.completed) TextDecoration.LineThrough else TextDecoration.None,
                            style = MaterialTheme.typography.bodyMedium,
                        )
                        if (!item.carriedFromDate.isNullOrBlank()) {
                            Text("Carried from ${item.carriedFromDate}", color = ChampagneGold, fontSize = 10.sp)
                        }
                    }
                    IconButton(onClick = { onDeleteTodo(item.id) }) {
                        Icon(Icons.Filled.Delete, contentDescription = "Delete", tint = StoneMuted)
                    }
                }
            }
        }

        val firstOpen = todayTodos.firstOrNull { !it.completed }
        if (firstOpen != null && pendingCarryOverTodos.isEmpty()) {
            OutlinedButton(
                onClick = { onSimulateYesterdayTodo(firstOpen.id) },
                modifier = Modifier.fillMaxWidth(),
                border = BorderStroke(1.dp, ObsidianHairline),
            ) {
                Text("Preview Next-Day Keep/Delete Prompt", color = ChampagneGold, fontSize = 12.sp)
            }
        }
    }
}

@Composable
private fun AtelierCard(content: @Composable () -> Unit) {
    Card(
        colors = CardDefaults.cardColors(containerColor = ObsidianSurface),
        shape = RoundedCornerShape(18.dp),
        border = BorderStroke(1.dp, ObsidianHairline),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            content()
        }
    }
}

@Composable
private fun MetricPill(label: String, value: String, color: Color) {
    Column(horizontalAlignment = Alignment.Start) {
        Text(label.uppercase(), color = StoneMuted, fontSize = 10.sp, fontWeight = FontWeight.SemiBold)
        Text(value, color = color, fontSize = 18.sp, fontWeight = FontWeight.Bold)
    }
}

@Composable
private fun DestinyRow(area: String, goal: String, countdown: String, accent: Color) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 3.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(area.uppercase(), color = accent, fontSize = 10.sp, fontWeight = FontWeight.Bold)
            Text(goal, color = AlabasterInk, fontSize = 12.sp)
        }
        Text(countdown, color = ChampagneGold, fontSize = 12.sp, fontWeight = FontWeight.Bold)
    }
}
