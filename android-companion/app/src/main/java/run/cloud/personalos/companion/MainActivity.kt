package run.cloud.personalos.companion

import android.Manifest
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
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
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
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
                statusBanner = "Health Connect granted! Periodic 15-min wake-up watch sync armed."
            } else {
                statusBanner = "Grant Sleep, Resting HR, and Steps permissions in Health Connect to enable wake-up alerts."
            }
        }
    }

    private val requestNotificationPermission = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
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

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
            != PackageManager.PERMISSION_GRANTED
        ) {
            requestNotificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
        }

        lifecycleScope.launch { refreshStatus() }

        setContent {
            MaterialTheme(colorScheme = ObsidianColorScheme) {
                ObsidianPersonalOsApp(
                    healthStatusText = healthStatusText,
                    hasPermissions = hasPermissions,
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
                    onSyncWatchNow = { syncWatchNow() },
                    onTestWakeNotification = { fireTestWakeNotification() },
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
        healthStatusText = when (avail) {
            HealthConnectAvailability.AVAILABLE ->
                if (hasPermissions) {
                    val bg = if (healthManager.isBackgroundReadSupported()) " + Background Reads" else ""
                    "Connected to Android Health Connect$bg"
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
            val readiness = ReadinessEngine.evaluate(
                sleepHours = snap.sleepHours,
                restingHeartRate = snap.restingHeartRate,
            )
            val zone = ZoneId.systemDefault()
            val fmt = DateTimeFormatter.ofPattern("h:mm a").withZone(zone)
            val wakeLabel = snap.wakeUpTimeIso
                ?.let { runCatching { fmt.format(Instant.parse(it)) }.getOrNull() }
                ?: "No sleep session yet"

            val nextWidget = widgetState.copy(
                wakeUpClockLabel = wakeLabel,
                readinessScore = readiness.score,
                readinessBand = readiness.band,
                sleepHours = snap.sleepHours,
                restingHeartRate = snap.restingHeartRate,
                steps = snap.steps,
                workoutTitle = "${readiness.workoutTitle} (${readiness.workoutDurationMin}m)",
                morningAffirmation = ritualPrefs.affirmations.firstOrNull().orEmpty(),
                lastUpdatedLabel = "Synced ${fmt.format(Instant.now())}",
            )
            store.saveWidgetState(nextWidget)
            widgetState = nextWidget
            PersonalOsWidget().updateAll(this@MainActivity)
            statusBanner = "Synced Nothing Watch: Wake $wakeLabel • Readiness ${readiness.score}/100 (${readiness.band.label})."
        }
    }

    private fun fireTestWakeNotification() {
        val readiness = ReadinessEngine.evaluate(
            sleepHours = widgetState.sleepHours,
            restingHeartRate = widgetState.restingHeartRate,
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
            statusBanner = "Confirm the Android prompt to pin Personal OS to your home screen."
        } else {
            statusBanner = "Long-press your home screen -> Widgets -> Personal OS Command Widget."
        }
    }

    private fun openWebCommandCenter(tab: String = "command") {
        val url = Uri.parse("${BuildConfig.PERSONAL_OS_BASE_URL}/?tab=$tab")
        CustomTabsIntent.Builder().build().launchUrl(this, url)
    }
}

@Composable
private fun ObsidianPersonalOsApp(
    healthStatusText: String,
    hasPermissions: Boolean,
    widgetState: WidgetDashboardState,
    ritualPrefs: MorningRitualPrefs,
    dailyTodos: List<DailyTodoEntry>,
    statusBanner: String?,
    speakingAll: Boolean,
    onDismissBanner: () -> Unit,
    onRequestHealthPermissions: () -> Unit,
    onSyncWatchNow: () -> Unit,
    onTestWakeNotification: () -> Unit,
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
                    widgetState = widgetState,
                    onRequestHealthPermissions = onRequestHealthPermissions,
                    onSyncWatchNow = onSyncWatchNow,
                    onTestWakeNotification = onTestWakeNotification,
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
        text = "Personal OS",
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
            MetricPill("Readiness", "${widgetState.readinessScore}/100", EditorialSage)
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
            Text("Open Full Personal OS Dashboard", fontWeight = FontWeight.Bold)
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
    widgetState: WidgetDashboardState,
    onRequestHealthPermissions: () -> Unit,
    onSyncWatchNow: () -> Unit,
    onTestWakeNotification: () -> Unit,
    onOpenFitnessWeb: () -> Unit,
) {
    Text("NOTHING SMARTWATCH & FITNESS", color = ChampagneGold, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.4.sp)
    Text("Wake-Up & Body Readiness", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = AlabasterInk)

    AtelierCard {
        Text(
            text = healthStatusText,
            color = if (hasPermissions) EditorialSage else ChampagneGold,
            style = MaterialTheme.typography.labelLarge,
            fontWeight = FontWeight.SemiBold,
        )
        Spacer(Modifier.height(8.dp))
        Text(
            text = "Wake-Up: ${widgetState.wakeUpClockLabel} • Readiness ${widgetState.readinessScore}/100 (${widgetState.readinessBand.label})",
            color = AlabasterInk,
            fontWeight = FontWeight.Bold,
        )
        Text(
            text = "Exercise: ${widgetState.workoutTitle}",
            color = ChampagneGold,
            style = MaterialTheme.typography.bodyMedium,
        )
        Text(
            text = "Sleep ${"%.1f".format(widgetState.sleepHours)}h • RHR ${widgetState.restingHeartRate} bpm • ${widgetState.steps} steps",
            color = StoneMuted,
            style = MaterialTheme.typography.bodySmall,
        )
        Spacer(Modifier.height(12.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            Button(
                onClick = if (hasPermissions) onSyncWatchNow else onRequestHealthPermissions,
                modifier = Modifier.weight(1f),
                colors = ButtonDefaults.buttonColors(containerColor = ChampagneGold, contentColor = ObsidianCanvas),
            ) {
                Text(if (hasPermissions) "Sync Watch Now" else "Grant Watch Access", fontWeight = FontWeight.Bold)
            }
            OutlinedButton(
                onClick = onTestWakeNotification,
                modifier = Modifier.weight(1f),
                border = BorderStroke(1.dp, ObsidianHairline),
            ) {
                Text("Test Wake Alert", color = AlabasterInk)
            }
        }
        Spacer(Modifier.height(8.dp))
        OutlinedButton(
            onClick = onOpenFitnessWeb,
            modifier = Modifier.fillMaxWidth(),
            border = BorderStroke(1.dp, ObsidianHairline),
        ) {
            Text("Open Full Fitness Coach Analytics", color = AlabasterInk)
        }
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
