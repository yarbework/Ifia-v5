import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import {
  Bell,
  CheckCircle2,
  ExternalLink,
  HeartPulse,
  Info,
  Minus,
  Moon,
  Plus,
  RefreshCw,
  ShieldAlert,
  Watch,
} from 'lucide-react-native';

import {
  openDeviceHealthSettings,
  requestHealthPermissions,
  syncHealthConnectMetrics,
} from '../api/healthConnect';
import { GlassCard } from '../components/GlassCard';
import { useHealthStore } from '../store/useHealthStore';
import { COLORS, RADIUS, SPACING } from '../theme/theme';
import {
  evaluateRecoveryStatus,
  loadAlertsEnabled,
  saveAlertsEnabled,
  sendOfflineRecoveryNotification,
} from '../utils/recoveryAlerts';

export const ProfileScreen: React.FC = () => {
  const sleepHours = useHealthStore((s) => s.sleepHours);
  const restingHr = useHealthStore((s) => s.restingHr);
  const hrvRmssd = useHealthStore((s) => s.hrvRmssd);
  const hrvBaseline = useHealthStore((s) => s.hrvBaseline);
  const healthConnectSynced = useHealthStore((s) => s.healthConnectSynced);
  const lastSyncedAt = useHealthStore((s) => s.lastSyncedAt);
  const setBiometrics = useHealthStore((s) => s.setBiometrics);

  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [alertsEnabled, setAlertsEnabled] = useState(true);
  const [alertFeedback, setAlertFeedback] = useState<string | null>(null);

  useEffect(() => {
    loadAlertsEnabled().then(setAlertsEnabled);
  }, []);

  const recovery = evaluateRecoveryStatus({
    restingHr,
    hrvRmssd,
    hrvBaseline,
    sleepHours,
  });

  const handleConnectAndSync = async () => {
    setIsSyncing(true);
    setSyncMessage(null);

    const perm = await requestHealthPermissions();
    if (!perm.granted) {
      setSyncMessage(perm.reason ?? 'Health Connect permission required.');
      setIsSyncing(false);
      return;
    }

    const result = await syncHealthConnectMetrics();
    setSyncMessage(result.message);

    if (result.success) {
      const nextSleep = result.sleepHours ?? sleepHours;
      const nextHr = result.restingHr ?? restingHr;
      const nextHrv = result.hrvRmssd ?? hrvRmssd;

      setBiometrics({
        sleepHours: nextSleep,
        stepCount: result.stepCount ?? useHealthStore.getState().stepCount,
        restingHr: nextHr,
        hrvRmssd: nextHrv,
        healthConnectSynced: true,
      });

      // Automatically evaluate offline recovery alerts after fresh telemetry arrives
      if (alertsEnabled) {
        const freshEval = evaluateRecoveryStatus({
          restingHr: nextHr,
          hrvRmssd: nextHrv,
          hrvBaseline,
          sleepHours: nextSleep,
        });
        if (freshEval.severity !== 'optimal') {
          await sendOfflineRecoveryNotification(freshEval.title, freshEval.body);
        }
      }
    }

    setIsSyncing(false);
  };

  const handleToggleAlerts = async (value: boolean) => {
    setAlertsEnabled(value);
    await saveAlertsEnabled(value);
  };

  const handleTestOfflineAlert = async () => {
    setAlertFeedback(null);
    const title =
      recovery.severity === 'optimal'
        ? 'Ifia Offline Recovery Check'
        : recovery.title;
    const body =
      recovery.severity === 'optimal'
        ? 'Offline alerts are active. Ifia will notify you locally whenever resting pulse spikes or sleep drops.'
        : recovery.body;

    const sent = await sendOfflineRecoveryNotification(title, body);
    setAlertFeedback(
      sent
        ? 'Local notification dispatched on-device (works in Airplane Mode).'
        : 'Notification permission denied. Enable notifications in Android Settings.'
    );
  };

  const adjustSleep = (delta: number) => {
    const next = Math.max(0, Math.min(14, Number((sleepHours + delta).toFixed(1))));
    setBiometrics({ sleepHours: next });
  };

  const adjustRestingHr = (delta: number) => {
    const next = Math.max(45, Math.min(130, restingHr + delta));
    setBiometrics({ restingHr: next });
  };

  const formattedLastSync = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : 'Not synced yet';

  const severityColor =
    recovery.severity === 'optimal'
      ? COLORS.optimal
      : recovery.severity === 'advisory'
      ? COLORS.warning
      : COLORS.vulnerable;

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* 1. Wearable & Google Health Connect Hub */}
      <GlassCard variant="highlighted" style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.iconCircle}>
            <Watch size={19} color={COLORS.primary} strokeWidth={1.9} />
          </View>
          <View style={styles.headerTextWrap}>
            <Text style={styles.eyebrow}>WEARABLE TELEMETRY BRIDGE</Text>
            <Text style={styles.cardTitle}>Google Health Connect</Text>
          </View>
          <View
            style={[
              styles.statusPill,
              healthConnectSynced && styles.statusPillConnected,
            ]}
          >
            <Text
              style={[
                styles.statusPillText,
                healthConnectSynced && styles.statusPillTextConnected,
              ]}
            >
              {healthConnectSynced ? 'LINKED' : 'OFFLINE'}
            </Text>
          </View>
        </View>

        <Text style={styles.bodyText}>
          Sync sleep duration, daily steps, and resting heart rate locally from Samsung, Wear OS,
          Garmin, Fitbit, or Amazfit companion apps—zero cloud cost.
        </Text>

        <Text style={styles.metaText}>Last sync: {formattedLastSync}</Text>

        {syncMessage && (
          <View style={styles.feedbackBox}>
            <Text style={styles.feedbackText}>{syncMessage}</Text>
          </View>
        )}

        <View style={styles.buttonRow}>
          <Pressable
            onPress={handleConnectAndSync}
            disabled={isSyncing}
            style={({ pressed }) => [
              styles.primaryBtn,
              pressed && styles.pressed,
              isSyncing && styles.disabled,
            ]}
          >
            {isSyncing ? (
              <ActivityIndicator size="small" color={COLORS.background} />
            ) : (
              <>
                <RefreshCw size={15} color={COLORS.background} strokeWidth={2.3} />
                <Text style={styles.primaryBtnText}>Connect & Sync Watch</Text>
              </>
            )}
          </Pressable>

          <Pressable
            onPress={openDeviceHealthSettings}
            style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
            accessibilityLabel="Open Health Connect settings"
          >
            <ExternalLink size={17} color={COLORS.primary} />
          </Pressable>
        </View>
      </GlassCard>

      {/* 2. Manual Biometric Fallback (For Non-Wearable Days) */}
      <GlassCard style={styles.card}>
        <Text style={styles.eyebrow}>MANUAL FALLBACK ENTRY</Text>
        <Text style={styles.cardTitle}>Adjust Today&apos;s Baseline</Text>
        <Text style={styles.bodyText}>
          No watch synced today? Adjust sleep or resting pulse manually to keep your Radiance Score
          and 30-day barrier model accurate.
        </Text>

        <View style={styles.adjusterRow}>
          <View style={styles.adjusterLabelGroup}>
            <Moon size={16} color={COLORS.secondary} />
            <View>
              <Text style={styles.adjusterLabel}>Sleep Duration</Text>
              <Text style={styles.adjusterValue}>{sleepHours.toFixed(1)} hours</Text>
            </View>
          </View>
          <View style={styles.stepperGroup}>
            <Pressable
              onPress={() => adjustSleep(-0.5)}
              style={({ pressed }) => [styles.stepBtn, pressed && styles.pressed]}
            >
              <Minus size={15} color={COLORS.primary} />
            </Pressable>
            <Pressable
              onPress={() => adjustSleep(0.5)}
              style={({ pressed }) => [styles.stepBtn, pressed && styles.pressed]}
            >
              <Plus size={15} color={COLORS.primary} />
            </Pressable>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.adjusterRow}>
          <View style={styles.adjusterLabelGroup}>
            <HeartPulse size={16} color={COLORS.secondary} />
            <View>
              <Text style={styles.adjusterLabel}>Resting Heart Rate</Text>
              <Text style={styles.adjusterValue}>{restingHr} bpm</Text>
            </View>
          </View>
          <View style={styles.stepperGroup}>
            <Pressable
              onPress={() => adjustRestingHr(-2)}
              style={({ pressed }) => [styles.stepBtn, pressed && styles.pressed]}
            >
              <Minus size={15} color={COLORS.primary} />
            </Pressable>
            <Pressable
              onPress={() => adjustRestingHr(2)}
              style={({ pressed }) => [styles.stepBtn, pressed && styles.pressed]}
            >
              <Plus size={15} color={COLORS.primary} />
            </Pressable>
          </View>
        </View>
      </GlassCard>

      {/* 3. Offline Local Recovery Alerts */}
      <GlassCard style={styles.card}>
        <View style={styles.toggleRow}>
          <View style={styles.toggleInfo}>
            <View style={styles.titleInline}>
              <Bell size={16} color={COLORS.primary} />
              <Text style={styles.cardTitle}>Offline Recovery Alerts</Text>
            </View>
            <Text style={styles.bodyText}>
              Triggers local Android alerts on-device when resting pulse spikes or sleep drops.
            </Text>
          </View>
          <Switch
            value={alertsEnabled}
            onValueChange={handleToggleAlerts}
            trackColor={{ false: 'rgba(255,255,255,0.14)', true: COLORS.secondary }}
            thumbColor={alertsEnabled ? COLORS.primary : '#8899A6'}
          />
        </View>

        {/* Live Threshold Status Box */}
        <View style={[styles.recoveryBox, { borderLeftColor: severityColor }]}>
          <View style={styles.titleInline}>
            {recovery.severity === 'optimal' ? (
              <CheckCircle2 size={15} color={severityColor} />
            ) : (
              <ShieldAlert size={15} color={severityColor} />
            )}
            <Text style={[styles.recoveryTitle, { color: severityColor }]}>
              {recovery.title}
            </Text>
          </View>
          <Text style={styles.recoveryBody}>{recovery.body}</Text>
        </View>

        {alertFeedback && (
          <View style={styles.feedbackBox}>
            <Text style={styles.feedbackText}>{alertFeedback}</Text>
          </View>
        )}

        <Pressable
          onPress={handleTestOfflineAlert}
          style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
        >
          <Bell size={15} color={COLORS.primary} />
          <Text style={styles.secondaryBtnText}>Send Test Offline Alert</Text>
        </Pressable>
      </GlassCard>

      {/* 4. Non-Diagnostic Wellness Compliance Notice */}
      <View style={styles.disclaimerRow}>
        <Info size={14} color={COLORS.secondary} style={styles.disclaimerIcon} />
        <Text style={styles.disclaimerText}>
          Ifia provides cosmetic and lifestyle recovery insights from consumer wearables. It does
          not measure blood glucose or arterial blood pressure and is not a medical device.
        </Text>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xl,
    gap: SPACING.md,
  },
  card: {
    gap: SPACING.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.glassHighlight,
    borderWidth: 1,
    borderColor: COLORS.glassBorderGold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextWrap: {
    flex: 1,
  },
  eyebrow: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: COLORS.secondary,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: COLORS.primary,
    marginTop: 2,
  },
  bodyText: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textMuted,
  },
  metaText: {
    fontSize: 11.5,
    color: COLORS.secondary,
    fontWeight: '500',
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    backgroundColor: 'rgba(17, 28, 36, 0.6)',
  },
  statusPillConnected: {
    borderColor: 'rgba(110, 231, 183, 0.5)',
    backgroundColor: 'rgba(110, 231, 183, 0.12)',
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: COLORS.secondary,
  },
  statusPillTextConnected: {
    color: COLORS.optimal,
  },
  feedbackBox: {
    padding: SPACING.sm,
    borderRadius: RADIUS.sm,
    backgroundColor: 'rgba(17, 28, 36, 0.6)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
  },
  feedbackText: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textPrimary,
  },
  buttonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: 4,
  },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.primary,
  },
  primaryBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.background,
  },
  iconBtn: {
    width: 46,
    height: 46,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.glassBorderGold,
    backgroundColor: 'rgba(17, 28, 36, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  adjusterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  adjusterLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  adjusterLabel: {
    fontSize: 12,
    color: COLORS.secondary,
  },
  adjusterValue: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  stepperGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepBtn: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.glassBorderGold,
    backgroundColor: COLORS.glassHighlight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.glassBorder,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  toggleInfo: {
    flex: 1,
    gap: 4,
  },
  titleInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  recoveryBox: {
    padding: SPACING.sm,
    borderRadius: RADIUS.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderLeftWidth: 3,
    gap: 4,
  },
  recoveryTitle: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  recoveryBody: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.textMuted,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.glassBorderGold,
    backgroundColor: COLORS.glassHighlight,
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primary,
  },
  disclaimerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: 4,
    marginTop: 2,
  },
  disclaimerIcon: {
    marginTop: 2,
  },
  disclaimerText: {
    flex: 1,
    fontSize: 11,
    lineHeight: 16,
    color: COLORS.textMuted,
  },
  pressed: {
    opacity: 0.8,
  },
  disabled: {
    opacity: 0.55,
  },
});