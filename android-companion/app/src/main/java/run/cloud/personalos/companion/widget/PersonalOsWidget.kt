package run.cloud.personalos.companion.widget

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.action.ActionParameters
import androidx.glance.action.actionStartActivity
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.action.ActionCallback
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.provideContent
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.width
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import run.cloud.personalos.companion.MainActivity
import run.cloud.personalos.companion.data.RitualStore
import run.cloud.personalos.companion.model.ReadinessBand
import run.cloud.personalos.companion.model.WidgetDashboardState
import run.cloud.personalos.companion.worker.WakeUpCheckWorker

class PersonalOsWidget : GlanceAppWidget() {

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val state = RitualStore(context).loadWidgetState()
        provideContent {
            PersonalOsWidgetContent(state = state)
        }
    }
}

@Composable
private fun PersonalOsWidgetContent(state: WidgetDashboardState) {
    val bgCard = ColorProvider(Color(0xFF0A0A0C))
    val surfaceRow = ColorProvider(Color(0xFF131418))
    val textPrimary = ColorProvider(Color(0xFFF5F2EB))
    val textMuted = ColorProvider(Color(0xFFA49E94))
    val accentGold = ColorProvider(Color(0xFFD8A84E))
    val darkOnGold = ColorProvider(Color(0xFF0A0A0C))
    val badgeBg = when (state.readinessBand) {
        ReadinessBand.PEAK -> ColorProvider(Color(0xFF12281F))
        ReadinessBand.STEADY -> ColorProvider(Color(0xFF241D11))
        ReadinessBand.RECOVER -> ColorProvider(Color(0xFF2C1616))
    }
    val badgeText = when (state.readinessBand) {
        ReadinessBand.PEAK -> ColorProvider(Color(0xFF54BA90))
        ReadinessBand.STEADY -> ColorProvider(Color(0xFFD8A84E))
        ReadinessBand.RECOVER -> ColorProvider(Color(0xFFDF7B7B))
    }

    Column(
        modifier = GlanceModifier
            .fillMaxSize()
            .background(bgCard)
            .cornerRadius(20.dp)
            .padding(14.dp),
    ) {
        // Header row: Brand + Readiness Pill
        Row(
            modifier = GlanceModifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(modifier = GlanceModifier.defaultWeight()) {
                Text(
                    text = "Aurelia OS",
                    style = TextStyle(color = textPrimary, fontSize = 15.sp, fontWeight = FontWeight.Bold),
                )
                Text(
                    text = "Wake: ${state.wakeUpClockLabel} • ${state.lastUpdatedLabel}",
                    style = TextStyle(color = textMuted, fontSize = 11.sp),
                )
            }
            Text(
                text = if (state.hasRealSleepData) "${state.readinessScore} ${state.readinessBand.label}" else "SYNC",
                modifier = GlanceModifier
                    .background(badgeBg)
                    .cornerRadius(12.dp)
                    .padding(horizontal = 8.dp, vertical = 4.dp),
                style = TextStyle(color = badgeText, fontSize = 11.sp, fontWeight = FontWeight.Bold),
            )
        }

        Spacer(modifier = GlanceModifier.height(10.dp))

        // HRCM Morning Affirmation Banner
        Column(
            modifier = GlanceModifier
                .fillMaxWidth()
                .background(surfaceRow)
                .cornerRadius(12.dp)
                .padding(10.dp),
        ) {
            Text(
                text = "HRCM™ MORNING FREQUENCY",
                style = TextStyle(color = accentGold, fontSize = 10.sp, fontWeight = FontWeight.Bold),
            )
            Spacer(modifier = GlanceModifier.height(3.dp))
            Text(
                text = "\"${state.morningAffirmation}\"",
                maxLines = 2,
                style = TextStyle(color = textPrimary, fontSize = 12.sp),
            )
        }

        Spacer(modifier = GlanceModifier.height(8.dp))

        // Workout & Watch Biometrics Row
        Text(
            text = "Exercise: ${state.workoutTitle}",
            maxLines = 1,
            style = TextStyle(color = accentGold, fontSize = 12.sp, fontWeight = FontWeight.Medium),
        )
        val sleepText = if (state.hasRealSleepData) "${"%.1f".format(state.sleepHours)}h" else "No sleep yet"
        val rhrText = if (state.hasRealRhrData) "${state.restingHeartRate} bpm" else "—"
        Text(
            text = "Sleep $sleepText • RHR $rhrText • ${state.steps} steps",
            maxLines = 1,
            style = TextStyle(color = textMuted, fontSize = 11.sp),
        )

        Spacer(modifier = GlanceModifier.height(10.dp))

        // Action Buttons Row
        Row(
            modifier = GlanceModifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = "Sync Watch",
                modifier = GlanceModifier
                    .defaultWeight()
                    .background(surfaceRow)
                    .cornerRadius(10.dp)
                    .clickable(actionRunCallback<SyncWatchActionCallback>())
                    .padding(horizontal = 10.dp, vertical = 7.dp),
                style = TextStyle(color = textPrimary, fontSize = 12.sp, fontWeight = FontWeight.Medium),
            )
            Spacer(modifier = GlanceModifier.width(8.dp))
            Text(
                text = "Open OS",
                modifier = GlanceModifier
                    .defaultWeight()
                    .background(accentGold)
                    .cornerRadius(10.dp)
                    .clickable(actionStartActivity<MainActivity>())
                    .padding(horizontal = 10.dp, vertical = 7.dp),
                style = TextStyle(color = darkOnGold, fontSize = 12.sp, fontWeight = FontWeight.Bold),
            )
        }
    }
}

class SyncWatchActionCallback : ActionCallback {
    override suspend fun onAction(
        context: Context,
        glanceId: GlanceId,
        parameters: ActionParameters,
    ) {
        WakeUpCheckWorker.runImmediateSync(context)
    }
}

class PersonalOsWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = PersonalOsWidget()
}
