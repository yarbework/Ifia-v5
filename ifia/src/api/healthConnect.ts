import { Platform } from 'react-native';
import {
  getGrantedPermissions,
  getSdkStatus,
  initialize,
  openHealthConnectSettings,
  Permission,
  readRecords,
  requestPermission,
  SdkAvailabilityStatus,
} from 'react-native-health-connect';

export interface HealthSyncResult {
  success: boolean;
  message: string;
  sleepHours?: number;
  stepCount?: number;
  restingHr?: number;
  hrvRmssd?: number;
}

type GrantedPermission =
  | Awaited<ReturnType<typeof requestPermission>>[number]
  | Awaited<ReturnType<typeof getGrantedPermissions>>[number];

const REQUIRED_PERMISSIONS: Permission[] = [
  { accessType: 'read', recordType: 'SleepSession' },
  { accessType: 'read', recordType: 'Steps' },
  { accessType: 'read', recordType: 'HeartRate' },
];

const OPTIONAL_HRV_PERMISSION: Permission = {
  accessType: 'read',
  recordType: 'HeartRateVariabilityRmssd',
};

function extractGrantedRecordTypes(list: ReadonlyArray<GrantedPermission>): Set<string> {
  const types = new Set<string>();
  for (const item of list) {
    if ('recordType' in item && typeof item.recordType === 'string') {
      types.add(item.recordType);
    }
  }
  return types;
}

/**
 * Verifies Google Health Connect availability and initializes the native client.
 */
export async function initHealthConnect(): Promise<{ ready: boolean; reason?: string }> {
  if (Platform.OS !== 'android') {
    return { ready: false, reason: 'Google Health Connect is available on Android only.' };
  }

  try {
    const status = await getSdkStatus();
    if (status === SdkAvailabilityStatus.SDK_UNAVAILABLE) {
      return {
        ready: false,
        reason: 'Health Connect is not installed on this device. Install it from the Play Store.',
      };
    }
    if (status === SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) {
      return {
        ready: false,
        reason: 'Health Connect requires an update in the Google Play Store.',
      };
    }

    const isInitialized = await initialize();
    if (!isInitialized) {
      return { ready: false, reason: 'Could not initialize Health Connect client.' };
    }

    return { ready: true };
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Health Connect initialization failed.';
    return { ready: false, reason: msg };
  }
}

/**
 * Checks already-granted permissions silently (safe to call on app cold start).
 */
export async function hasRequiredPermissions(): Promise<boolean> {
  const { ready } = await initHealthConnect();
  if (!ready) return false;

  try {
    const granted = await getGrantedPermissions();
    const grantedTypes = extractGrantedRecordTypes(granted);
    return REQUIRED_PERMISSIONS.every((req) => grantedTypes.has(req.recordType));
  } catch {
    return false;
  }
}

/**
 * Requests Health Connect permissions. Call ONLY inside an explicit button onPress handler.
 */
export async function requestHealthPermissions(): Promise<{ granted: boolean; reason?: string }> {
  const { ready, reason } = await initHealthConnect();
  if (!ready) return { granted: false, reason };

  try {
    let grantedList: GrantedPermission[] = [];
    try {
      grantedList = await requestPermission([...REQUIRED_PERMISSIONS, OPTIONAL_HRV_PERMISSION]);
    } catch {
      grantedList = await requestPermission(REQUIRED_PERMISSIONS);
    }

    const grantedTypes = extractGrantedRecordTypes(grantedList);
    const hasCore = REQUIRED_PERMISSIONS.some((req) => grantedTypes.has(req.recordType));

    if (!hasCore) {
      return {
        granted: false,
        reason: 'Permissions were declined. You can grant them anytime in Health Connect settings.',
      };
    }

    return { granted: true };
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Permission request failed.';
    return { granted: false, reason: msg };
  }
}

/**
 * Reads Sleep (last 24h), Steps (since local midnight), Heart Rate, and HRV (if available).
 */
export async function syncHealthConnectMetrics(): Promise<HealthSyncResult> {
  const { ready, reason } = await initHealthConnect();
  if (!ready) {
    return { success: false, message: reason ?? 'Health Connect unavailable.' };
  }

  const now = new Date();
  const last24Hours = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);

  let sleepHours: number | undefined;
  let stepCount: number | undefined;
  let restingHr: number | undefined;
  let hrvRmssd: number | undefined;
  let recordsFound = 0;

  // 1. Sleep Duration (Last 24h)
  try {
    const sleepResult = await readRecords('SleepSession', {
      timeRangeFilter: {
        operator: 'between',
        startTime: last24Hours.toISOString(),
        endTime: now.toISOString(),
      },
    });

    if (sleepResult.records.length > 0) {
      const totalMs = sleepResult.records.reduce((sum, rec) => {
        const start = new Date(rec.startTime).getTime();
        const end = new Date(rec.endTime).getTime();
        return sum + Math.max(0, end - start);
      }, 0);
      sleepHours = Number((totalMs / (1000 * 60 * 60)).toFixed(1));
      recordsFound += 1;
    }
  } catch {
    // Permission not granted for sleep; continue syncing other metrics
  }

  // 2. Daily Steps (Since Midnight)
  try {
    const stepsResult = await readRecords('Steps', {
      timeRangeFilter: {
        operator: 'between',
        startTime: startOfToday.toISOString(),
        endTime: now.toISOString(),
      },
    });

    if (stepsResult.records.length > 0) {
      stepCount = stepsResult.records.reduce((sum, rec) => sum + (rec.count ?? 0), 0);
      recordsFound += 1;
    }
  } catch {
    // Permission not granted for steps
  }

  // 3. Heart Rate (Last 24h — 20th-percentile resting estimate)
  try {
    const hrResult = await readRecords('HeartRate', {
      timeRangeFilter: {
        operator: 'between',
        startTime: last24Hours.toISOString(),
        endTime: now.toISOString(),
      },
    });

    const bpmSamples: number[] = [];
    for (const rec of hrResult.records) {
      if (Array.isArray(rec.samples)) {
        for (const sample of rec.samples) {
          if (sample.beatsPerMinute > 30 && sample.beatsPerMinute < 220) {
            bpmSamples.push(sample.beatsPerMinute);
          }
        }
      }
    }

    if (bpmSamples.length > 0) {
      bpmSamples.sort((a, b) => a - b);
      const restingIndex = Math.floor(bpmSamples.length * 0.2);
      restingHr = Math.round(bpmSamples[restingIndex]);
      recordsFound += 1;
    }
  } catch {
    // Permission not granted for heart rate
  }

  // 4. Optional HRV rMSSD (Last 24h)
  try {
    const hrvResult = await readRecords('HeartRateVariabilityRmssd', {
      timeRangeFilter: {
        operator: 'between',
        startTime: last24Hours.toISOString(),
        endTime: now.toISOString(),
      },
    });

    if (hrvResult.records.length > 0) {
      const latest = hrvResult.records[hrvResult.records.length - 1];
      if (typeof latest.heartRateVariabilityMillis === 'number') {
        hrvRmssd = Math.round(latest.heartRateVariabilityMillis);
        recordsFound += 1;
      }
    }
  } catch {
    // Many wearables do not write HRV; camera PPG serves as fallback
  }

  if (recordsFound === 0) {
    return {
      success: true,
      message:
        'Connected, but no watch records were found for the last 24h. Use manual entry or Camera PPG.',
    };
  }

  return {
    success: true,
    message: `Synced ${recordsFound} biometric stream${recordsFound > 1 ? 's' : ''} from Health Connect.`,
    sleepHours,
    stepCount,
    restingHr,
    hrvRmssd,
  };
}

export function openDeviceHealthSettings(): void {
  if (Platform.OS === 'android') {
    openHealthConnectSettings();
  }
}