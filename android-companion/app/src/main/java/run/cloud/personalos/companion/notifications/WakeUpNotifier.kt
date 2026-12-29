package run.cloud.personalos.companion.notifications

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import run.cloud.personalos.companion.MainActivity
import run.cloud.personalos.companion.R
import run.cloud.personalos.companion.model.ReadinessResult

/**
 * Fires a high-priority morning wake-up notification that Android automatically
 * mirrors to paired smartwatches (including Nothing Smartwatch / CMF Watch via Nothing X).
 */
object WakeUpNotifier {
    const val CHANNEL_ID = "personal_os_morning_ritual"
    private const val NOTIFICATION_ID = 5001

    fun ensureChannel(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channel = NotificationChannel(
            CHANNEL_ID,
            "Morning Wake-Up & Affirmations",
            NotificationManager.IMPORTANCE_HIGH,
        ).apply {
            description = "Triggers when your smartwatch finishes a sleep session to deliver your morning exercise plan and personal affirmations."
            enableVibration(true)
        }
        manager.createNotificationChannel(channel)
    }

    fun showMorningWakeUpNotification(
        context: Context,
        wakeClockLabel: String,
        readiness: ReadinessResult,
        affirmations: List<String>,
    ): Boolean {
        ensureChannel(context)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS,
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) return false
        }

        val openIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pendingIntent = PendingIntent.getActivity(
            context,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val topAffirmations = affirmations.take(3).joinToString("\n• ", prefix = "• ")
        val title = "Good Morning ($wakeClockLabel) • Readiness ${readiness.score} ${readiness.band.label}"
        val shortSummary = "Exercise: ${readiness.workoutTitle} (${readiness.workoutDurationMin} min)"
        val expandedText = buildString {
            appendLine("Exercise (${readiness.intensityLabel}): ${readiness.workoutTitle} — ${readiness.workoutDurationMin} min")
            appendLine(readiness.rationale)
            appendLine()
            appendLine("Morning Affirmations:")
            append(topAffirmations)
        }

        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle(title)
            .setContentText(shortSummary)
            .setStyle(NotificationCompat.BigTextStyle().bigText(expandedText))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .build()

        NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, notification)
        return true
    }
}
