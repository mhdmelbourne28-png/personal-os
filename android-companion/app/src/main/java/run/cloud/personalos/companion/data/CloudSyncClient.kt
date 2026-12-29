package run.cloud.personalos.companion.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import run.cloud.personalos.companion.model.WatchBiometricSnapshot
import java.net.HttpURLConnection
import java.net.URL

data class CloudSyncResponse(
    val ok: Boolean,
    val readinessScore: Int?,
    val notificationTitle: String?,
    val notificationBody: String?,
    val firestoreSynced: Boolean,
    val message: String,
)

/**
 * Optional HTTPS bridge to Personal OS Cloud Run (/api/integrations/health-connect/phone-sync).
 * Uses in-memory Firebase ID tokens when provided; never persists OAuth or Bearer tokens to disk.
 */
object CloudSyncClient {
    suspend fun pushWakeUpSync(
        baseUrl: String,
        firebaseIdToken: String?,
        snapshot: WatchBiometricSnapshot,
        affirmations: List<String>,
    ): CloudSyncResponse = withContext(Dispatchers.IO) {
        if (firebaseIdToken.isNullOrBlank()) {
            return@withContext CloudSyncResponse(
                ok = false,
                readinessScore = null,
                notificationTitle = null,
                notificationBody = null,
                firestoreSynced = false,
                message = "Running on-device standalone mode (zero cloud billing required).",
            )
        }

        val cleanBase = baseUrl.trimEnd('/')
        if (!cleanBase.startsWith("https://")) {
            return@withContext CloudSyncResponse(
                ok = false,
                readinessScore = null,
                notificationTitle = null,
                notificationBody = null,
                firestoreSynced = false,
                message = "Refusing non-HTTPS backend URL.",
            )
        }

        runCatching {
            val conn = (URL("$cleanBase/api/integrations/health-connect/phone-sync").openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 8_000
                readTimeout = 8_000
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("Authorization", "Bearer $firebaseIdToken")
            }

            val payload = JSONObject().apply {
                put("date", snapshot.dateIso)
                if (snapshot.wakeUpTimeIso != null) put("wakeUpTimeIso", snapshot.wakeUpTimeIso)
                put("sleepHours", snapshot.sleepHours)
                put("restingHeartRate", snapshot.restingHeartRate)
                put("steps", snapshot.steps)
                put("affirmations", JSONArray(affirmations))
                put("createMorningReminder", true)
            }

            conn.outputStream.use { os ->
                os.write(payload.toString().toByteArray(Charsets.UTF_8))
            }

            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val bodyText = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            conn.disconnect()

            if (code in 200..299) {
                val json = JSONObject(bodyText)
                CloudSyncResponse(
                    ok = true,
                    readinessScore = json.optInt("readinessScore"),
                    notificationTitle = json.optString("notificationTitle").takeIf(String::isNotBlank),
                    notificationBody = json.optString("notificationBody").takeIf(String::isNotBlank),
                    firestoreSynced = json.optBoolean("firestoreSynced", false),
                    message = "Synced to Personal OS cloud dashboard.",
                )
            } else {
                CloudSyncResponse(
                    ok = false,
                    readinessScore = null,
                    notificationTitle = null,
                    notificationBody = null,
                    firestoreSynced = false,
                    message = "Cloud sync returned HTTP $code.",
                )
            }
        }.getOrElse { err ->
            CloudSyncResponse(
                ok = false,
                readinessScore = null,
                notificationTitle = null,
                notificationBody = null,
                firestoreSynced = false,
                message = "Offline fallback active (${err.message ?: "network error"}).",
            )
        }
    }
}
