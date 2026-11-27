import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const ALERTS_PREF_KEY = 'ifia-offline-alerts-enabled';

export type RecoverySeverity = 'optimal' | 'advisory' | 'strain';

export interface RecoveryEvaluation {
  severity: RecoverySeverity;
  title: string;
  body: string;
  triggers: string[];
}

export interface RecoveryInputs {
  restingHr: number;
  hrvRmssd: number;
  hrvBaseline: number;
  sleepHours: number;
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});


export function evaluateRecoveryStatus(input: RecoveryInputs): RecoveryEvaluation {
  const triggers: string[] = [];

  if (input.restingHr >= 88) {
    triggers.push(`Elevated resting pulse (${input.restingHr} bpm)`);
  }
  if (input.hrvRmssd > 0 && input.hrvRmssd <= Math.max(20, input.hrvBaseline - 15)) {
    triggers.push(`Low autonomic recovery (HRV ${input.hrvRmssd} ms)`);
  }
  if (input.sleepHours > 0 && input.sleepHours < 6.0) {
    triggers.push(`Short sleep window (${input.sleepHours.toFixed(1)}h)`);
  }

  if (triggers.length >= 2 || input.restingHr >= 95) {
    return {
      severity: 'strain',
      title: 'Ifia Recovery Advisory · High Strain',
      body: `${triggers.join(' · ')}. Pause for 5 minutes of slow breathing, hydrate, and protect your skin barrier tonight.`,
      triggers,
    };
  }

  if (triggers.length === 1) {
    return {
      severity: 'advisory',
      title: 'Ifia Lifestyle Nudge · Mild Fatigue',
      body: `${triggers[0]}. Add an extra glass of water and aim for 7+ hours of sleep tonight.`,
      triggers,
    };
  }

  return {
    severity: 'optimal',
    title: 'Biological Balance Optimal',
    body: 'Resting heart rate, HRV, and sleep duration are inside your healthy recovery zone.',
    triggers: [],
  };
}


export async function ensureLocalNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('ifia-recovery', {
      name: 'Ifia Recovery Alerts',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 150, 200],
      lightColor: '#EED8C5',
    });
  }

  const existing = await Notifications.getPermissionsAsync();
  if (existing.status === 'granted') return true;

  const requested = await Notifications.requestPermissionsAsync();
  return requested.status === 'granted';
}


export async function sendOfflineRecoveryNotification(
  title: string,
  body: string
): Promise<boolean> {
  try {
    const allowed = await ensureLocalNotificationPermission();
    if (!allowed) return false;

    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
      },
      trigger: null, // Trigger immediately on-device (offline)
    });
    return true;
  } catch {
    return false;
  }
}

export async function loadAlertsEnabled(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(ALERTS_PREF_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export async function saveAlertsEnabled(enabled: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(ALERTS_PREF_KEY, String(enabled));
  } catch {
    // Non-fatal persistence error
  }
}