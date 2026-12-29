package run.cloud.personalos.companion

import android.Manifest
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.glance.appwidget.updateAll
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch
import run.cloud.personalos.companion.data.RitualStore
import run.cloud.personalos.companion.health.HealthConnectAvailability
import run.cloud.personalos.companion.health.HealthConnectManager
import run.cloud.personalos.companion.model.MorningRitualPrefs
import run.cloud.personalos.companion.model.ReadinessEngine
import run.cloud.personalos.companion.model.WidgetDashboardState
import run.cloud.personalos.companion.notifications.WakeUpNotifier
import run.cloud.personalos.companion.widget.PersonalOsWidget
import run.cloud.personalos.companion.widget.PersonalOsWidgetReceiver
import run.cloud.personalos.companion.worker.WakeUpCheckWorker
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

class MainActivity : ComponentActivity() {

    private lateinit var store: RitualStore
    private lateinit var healthManager: HealthConnectManager

    private var healthStatusText by mutableStateOf("Checking Health Connect...")
    private var hasPermissions by mutableStateOf(false)
    private var widgetState by mutableStateOf(WidgetDashboardState())
    private var ritualPrefs by mutableStateOf(MorningRitualPrefs())
    private var statusBanner by mutableStateOf<String?>(null)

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
        super.onCreate(savedInstanceState)
        store = RitualStore(this)
        healthManager = HealthConnectManager(this)
        WakeUpNotifier.ensureChannel(this)

        ritualPrefs = store.loadRitualPrefs()
        widgetState = store.loadWidgetState()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
            != PackageManager.PERMISSION_GRANTED
        ) {
            requestNotificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
        }

        lifecycleScope.launch { refreshStatus() }

        setContent {
            MaterialTheme(colorScheme = darkColorScheme()) {
                CompanionDashboardScreen(
                    healthStatusText = healthStatusText,
                    hasPermissions = hasPermissions,
                    widgetState = widgetState,
                    ritualPrefs = ritualPrefs,
                    statusBanner = statusBanner,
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
                    onOpenWebCommandCenter = { openWebCommandCenter() },
                    onAddAffirmation = { line ->
                        val updated = ritualPrefs.copy(
                            affirmations = (ritualPrefs.affirmations + line.trim().take(180)).take(10)
                        )
                        ritualPrefs = updated
                        store.saveRitualPrefs(updated)
                        statusBanner = "Added affirmation and synced to Home-Screen Widget."
                    },
                )
            }
        }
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

    private fun openWebCommandCenter() {
        val url = Uri.parse(BuildConfig.PERSONAL_OS_BASE_URL)
        CustomTabsIntent.Builder().build().launchUrl(this, url)
    }
}

@Composable
private fun CompanionDashboardScreen(
    healthStatusText: String,
    hasPermissions: Boolean,
    widgetState: WidgetDashboardState,
    ritualPrefs: MorningRitualPrefs,
    statusBanner: String?,
    onRequestHealthPermissions: () -> Unit,
    onSyncWatchNow: () -> Unit,
    onTestWakeNotification: () -> Unit,
    onPinWidget: () -> Unit,
    onOpenWebCommandCenter: () -> Unit,
    onAddAffirmation: (String) -> Unit,
) {
    var newAffirmation by remember { mutableStateOf("") }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF020617))
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Text(
            text = "Personal OS Companion",
            style = MaterialTheme.typography.headlineSmall,
            fontWeight = FontWeight.Bold,
            color = Color.White,
        )
        Text(
            text = "Nothing Smartwatch (Health Connect) • Morning Wake-Up Alerts • Home-Screen Widget",
            style = MaterialTheme.typography.bodySmall,
            color = Color(0xFF94A3B8),
        )

        if (!statusBanner.isNullOrBlank()) {
            Card(
                colors = CardDefaults.cardColors(containerColor = Color(0xFF0C4A6E)),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(
                    text = statusBanner,
                    modifier = Modifier.padding(14.dp),
                    color = Color(0xFFE0F2FE),
                    style = MaterialTheme.typography.bodySmall,
                )
            }
        }

        // Readiness & Watch Card
        Card(
            colors = CardDefaults.cardColors(containerColor = Color(0xFF0F172A)),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(
                    text = healthStatusText,
                    color = if (hasPermissions) Color(0xFF34D399) else Color(0xFFFBBF24),
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.SemiBold,
                )
                Text(
                    text = "Wake-Up: ${widgetState.wakeUpClockLabel} • Readiness ${widgetState.readinessScore}/100 (${widgetState.readinessBand.label})",
                    color = Color.White,
                    fontWeight = FontWeight.Bold,
                )
                Text(
                    text = "Exercise: ${widgetState.workoutTitle}",
                    color = Color(0xFF38BDF8),
                    style = MaterialTheme.typography.bodyMedium,
                )
                Text(
                    text = "Sleep ${"%.1f".format(widgetState.sleepHours)}h • RHR ${widgetState.restingHeartRate} bpm • ${widgetState.steps} steps",
                    color = Color(0xFF94A3B8),
                    style = MaterialTheme.typography.bodySmall,
                )

                Spacer(modifier = Modifier.height(4.dp))
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    if (!hasPermissions) {
                        Button(
                            onClick = onRequestHealthPermissions,
                            modifier = Modifier.weight(1f),
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF0284C7)),
                        ) {
                            Text("Grant Watch Access")
                        }
                    } else {
                        Button(
                            onClick = onSyncWatchNow,
                            modifier = Modifier.weight(1f),
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF0284C7)),
                        ) {
                            Text("Sync Watch Now")
                        }
                    }
                    OutlinedButton(
                        onClick = onTestWakeNotification,
                        modifier = Modifier.weight(1f),
                    ) {
                        Text("Test Wake Alert")
                    }
                }
            }
        }

        // Home-Screen Widget & Full Web OS Launcher
        Row(
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Button(
                onClick = onPinWidget,
                modifier = Modifier.weight(1f),
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF4F46E5)),
            ) {
                Text("Pin Home Widget")
            }
            OutlinedButton(
                onClick = onOpenWebCommandCenter,
                modifier = Modifier.weight(1f),
            ) {
                Text("Open Full OS")
            }
        }

        // Morning Affirmations Card
        Card(
            colors = CardDefaults.cardColors(containerColor = Color(0xFF0F172A)),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(
                    text = "Morning Affirmations (Wake Window ${ritualPrefs.windowLabel})",
                    color = Color(0xFFFBBF24),
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold,
                )
                ritualPrefs.affirmations.forEachIndexed { idx, line ->
                    Text(
                        text = "${idx + 1}. $line",
                        color = Color(0xFFE2E8F0),
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
                OutlinedTextField(
                    value = newAffirmation,
                    onValueChange = { newAffirmation = it },
                    label = { Text("Add custom morning affirmation") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Button(
                    onClick = {
                        if (newAffirmation.isNotBlank()) {
                            onAddAffirmation(newAffirmation)
                            newAffirmation = ""
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF0F766E)),
                ) {
                    Text("Save Affirmation")
                }
            }
        }
    }
}
