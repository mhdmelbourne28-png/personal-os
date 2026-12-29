package run.cloud.personalos.companion.health

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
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
 * Uses SleepSessionRecord.endTime as the user's exact wake-up timestamp and
 * StepsRecord.COUNT_TOTAL via aggregate() to avoid double counting.
 * Legacy Google Fit APIs are deprecated and never used.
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

    suspend fun getGrantedPermissions(): Set<String> {
        val client = clientOrNull() ?: return emptySet()
        return runCatching { client.permissionController.getGrantedPermissions() }
            .getOrDefault(emptySet())
    }

    suspend fun hasCorePermissions(): Boolean {
        val granted = getGrantedPermissions()
        return granted.containsAll(CORE_PERMISSIONS)
    }

    suspend fun readLatestWatchSnapshot(
        zoneId: ZoneId = ZoneId.systemDefault(),
    ): WatchBiometricSnapshot? {
        val client = clientOrNull() ?: return null
        if (!hasCorePermissions()) return null

        val now = Instant.now()
        val today = LocalDate.now(zoneId)
        val startOfDay = today.atStartOfDay(zoneId).toInstant()
        val sleepLookbackStart = now.minus(Duration.ofHours(20))

        // 1. Read SleepSessionRecords to detect wake-up endTime and total nightly sleep duration
        val sleepResp = runCatching {
            client.readRecords(
                ReadRecordsRequest(
                    recordType = SleepSessionRecord::class,
                    timeRangeFilter = TimeRangeFilter.between(sleepLookbackStart, now),
                )
            )
        }.getOrNull()

        val latestSleep = sleepResp?.records?.maxByOrNull { it.endTime }
        val sleepHours = if (latestSleep != null) {
            (Duration.between(latestSleep.startTime, latestSleep.endTime).toMinutes() / 60.0)
                .coerceIn(0.0, 24.0)
        } else {
            7.2
        }

        // 2. Read latest RestingHeartRateRecord within the past 24 hours
        val rhrResp = runCatching {
            client.readRecords(
                ReadRecordsRequest(
                    recordType = RestingHeartRateRecord::class,
                    timeRangeFilter = TimeRangeFilter.between(now.minus(Duration.ofHours(24)), now),
                )
            )
        }.getOrNull()
        val latestRhr = rhrResp?.records
            ?.maxByOrNull { it.time }
            ?.beatsPerMinute
            ?.toInt()
            ?.coerceIn(30, 220)
            ?: 58

        // 3. Aggregate daily steps via aggregate() (prevents multi-source double counting)
        val stepsTotal = runCatching {
            val agg = client.aggregate(
                AggregateRequest(
                    metrics = setOf(StepsRecord.COUNT_TOTAL),
                    timeRangeFilter = TimeRangeFilter.between(startOfDay, now),
                )
            )
            (agg[StepsRecord.COUNT_TOTAL] ?: 0L).toInt().coerceIn(0, 200_000)
        }.getOrDefault(0)

        return WatchBiometricSnapshot(
            dateIso = today.toString(),
            wakeUpTimeIso = latestSleep?.endTime?.toString(),
            sleepHours = sleepHours,
            restingHeartRate = latestRhr,
            steps = stepsTotal,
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
