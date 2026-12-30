package run.cloud.personalos.companion.health

import android.content.Context
import android.content.Intent
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import run.cloud.personalos.companion.model.SleepSessionStitcher
import run.cloud.personalos.companion.model.SleepWindow
import run.cloud.personalos.companion.model.WatchBiometricSnapshot
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

enum class HealthConnectAvailability {
    AVAILABLE,
    UPDATE_REQUIRED,
    UNAVAILABLE,
}

/**
 * Official Android Health Connect reader for Nothing Smartwatch metrics
 * (Nothing Smartwatch -> Nothing X -> Android Health Connect).
 *
 * Uses a 36-hour lookback + multi-segment SleepSessionStitcher so fragmented overnight
 * sessions from Nothing X aggregate accurately, and NEVER fabricates fake 7.2h sleep
 * when Health Connect contains zero sleep sessions.
 */
class HealthConnectManager(private val context: Context) {

    fun checkAvailability(): HealthConnectAvailability {
        return when (HealthConnectClient.getSdkStatus(context, HEALTH_CONNECT_PROVIDER_PACKAGE)) {
            HealthConnectClient.SDK_AVAILABLE -> HealthConnectAvailability.AVAILABLE
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED ->
                HealthConnectAvailability.UPDATE_REQUIRED
            else -> HealthConnectAvailability.UNAVAILABLE
        }
    }

    private fun clientOrNull(): HealthConnectClient? {
        return if (checkAvailability() == HealthConnectAvailability.AVAILABLE) {
            HealthConnectClient.getOrCreate(context)
        } else {
            null
        }
    }

    fun isBackgroundReadSupported(): Boolean {
        val client = clientOrNull() ?: return false
        return client.features.getFeatureStatus(
            HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_IN_BACKGROUND
        ) == HealthConnectFeatures.FEATURE_STATUS_AVAILABLE
    }

    fun buildHealthConnectSettingsIntent(): Intent {
        return Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS)
    }

    suspend fun getGrantedPermissions(): Set<String> {
        val client = clientOrNull() ?: return emptySet()
        return runCatching { client.permissionController.getGrantedPermissions() }
            .getOrDefault(emptySet())
    }

    suspend fun hasCorePermissions(): Boolean {
        val granted = getGrantedPermissions()
        return granted.containsAll(CORE_PERMISSIONS)
    }

    suspend fun hasBackgroundReadPermission(): Boolean {
        if (!isBackgroundReadSupported()) return true
        val granted = getGrantedPermissions()
        return granted.contains(HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND)
    }

    suspend fun readLatestWatchSnapshot(
        zoneId: ZoneId = ZoneId.systemDefault(),
    ): WatchBiometricSnapshot? {
        val client = clientOrNull() ?: return null
        val granted = getGrantedPermissions()
        if (!granted.containsAll(CORE_PERMISSIONS)) return null

        val hasBgPerm = !isBackgroundReadSupported() ||
            granted.contains(HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND)

        val now = Instant.now()
        val today = LocalDate.now(zoneId)
        val startOfDay = today.atStartOfDay(zoneId).toInstant()
        val sleepLookbackStart = now.minus(Duration.ofHours(36))
        var readError: String? = null

        // 1. Read SleepSessionRecords over 36h and stitch multi-segment overnight sleep
        val sleepResult = runCatching {
            client.readRecords(
                ReadRecordsRequest(
                    recordType = SleepSessionRecord::class,
                    timeRangeFilter = TimeRangeFilter.between(sleepLookbackStart, now),
                )
            )
        }
        if (sleepResult.isFailure) {
            readError = sleepResult.exceptionOrNull()?.let { ex ->
                if (ex is SecurityException) {
                    "Background Health Connect read blocked — grant Background Access in Health Connect Settings."
                } else {
                    "Sleep read failed: ${ex.message ?: ex.javaClass.simpleName}"
                }
            }
        }
        val sleepRecords = sleepResult.getOrNull()?.records.orEmpty()
        val stitchedSleep = SleepSessionStitcher.stitchLatestNight(
            sleepRecords.map { rec ->
                SleepWindow(
                    startTime = rec.startTime,
                    endTime = rec.endTime,
                    originPackage = rec.metadata.dataOrigin.packageName,
                )
            }
        )

        // 2. Read latest RestingHeartRateRecord within the past 36 hours (no fake 58 bpm!)
        val rhrResult = runCatching {
            client.readRecords(
                ReadRecordsRequest(
                    recordType = RestingHeartRateRecord::class,
                    timeRangeFilter = TimeRangeFilter.between(now.minus(Duration.ofHours(36)), now),
                )
            )
        }
        val latestRhr = rhrResult.getOrNull()?.records
            ?.maxByOrNull { it.time }
            ?.beatsPerMinute
            ?.toInt()
            ?.coerceIn(30, 220)

        // 3. Aggregate daily steps via aggregate() (prevents multi-source double counting)
        val stepsResult = runCatching {
            val agg = client.aggregate(
                AggregateRequest(
                    metrics = setOf(StepsRecord.COUNT_TOTAL),
                    timeRangeFilter = TimeRangeFilter.between(startOfDay, now),
                )
            )
            (agg[StepsRecord.COUNT_TOTAL] ?: 0L).toInt().coerceIn(0, 200_000)
        }
        val stepsTotal = stepsResult.getOrDefault(0)

        return WatchBiometricSnapshot(
            dateIso = today.toString(),
            wakeUpTimeIso = stitchedSleep?.wakeUpInstant?.toString(),
            sleepHours = stitchedSleep?.totalSleepHours ?: 0.0,
            restingHeartRate = latestRhr ?: 0,
            steps = stepsTotal,
            hasRealSleepData = stitchedSleep != null && stitchedSleep.totalSleepHours > 0.0,
            hasRealRhrData = latestRhr != null,
            hasRealStepsData = stepsResult.isSuccess && stepsTotal > 0,
            sleepSessionsFound = sleepRecords.size,
            sleepOriginPackage = stitchedSleep?.originPackage,
            hasBackgroundPermission = hasBgPerm,
            readErrorMessage = readError,
        )
    }

    companion object {
        const val HEALTH_CONNECT_PROVIDER_PACKAGE = "com.google.android.apps.healthdata"

        val CORE_PERMISSIONS: Set<String> = setOf(
            HealthPermission.getReadPermission(SleepSessionRecord::class),
            HealthPermission.getReadPermission(RestingHeartRateRecord::class),
            HealthPermission.getReadPermission(StepsRecord::class),
        )

        val ALL_PERMISSIONS: Set<String> = CORE_PERMISSIONS + setOf(
            HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND,
        )
    }
}
