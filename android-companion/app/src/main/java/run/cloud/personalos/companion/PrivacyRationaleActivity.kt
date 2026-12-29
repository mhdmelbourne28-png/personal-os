package run.cloud.personalos.companion

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

/**
 * Required by Android Health Connect (Android 13 & Android 14+) to explain why
 * Personal OS reads sleep sessions, resting heart rate, and steps.
 */
class PrivacyRationaleActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(colorScheme = darkColorScheme()) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(Color(0xFF020617))
                        .padding(24.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    Text(
                        text = "Personal OS Health Connect Privacy",
                        style = MaterialTheme.typography.headlineSmall,
                        color = Color.White,
                    )
                    Text(
                        text = "Personal OS reads Sleep Sessions (endTime = wake-up time), Resting Heart Rate, and aggregated Steps from Android Health Connect exclusively to trigger your morning exercise & affirmations reminder, compute your daily readiness score, and update your private Home-Screen Widget.",
                        color = Color(0xFFCBD5E1),
                    )
                    Text(
                        text = "Your biometric readings stay on your device or inside your owner-only Personal OS database. OAuth tokens and health data are never shared with third parties.",
                        color = Color(0xFF94A3B8),
                    )
                    Button(onClick = { finish() }) {
                        Text("Close")
                    }
                }
            }
        }
    }
}
