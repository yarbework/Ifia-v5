import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Activity, Footprints, HeartPulse, Moon, ScanFace } from 'lucide-react-native';
import { AppTab } from '../components/BottomNavBar';
import { BarrierStatusCard } from '../components/BarrierStatusCard';
import { BiologicalSeasonCard } from '../components/BiologicalSeasonCard';
import { GlassCard } from '../components/GlassCard';
import { RadianceRing } from '../components/RadianceRing';
import { WaterLoggerCard } from '../components/WaterLoggerCard';
import { computeRadianceScore, useHealthStore } from '../store/useHealthStore';
import { COLORS, RADIUS, SPACING } from '../theme/theme';

interface DashboardScreenProps {
  onNavigate: (tab: AppTab) => void;
}

export const DashboardScreen: React.FC<DashboardScreenProps> = ({ onNavigate }) => {
  const health = useHealthStore();
  const radianceScore = computeRadianceScore(health);

  const telemetryCards = [
    {
      label: 'Sleep',
      value: `${health.sleepHours.toFixed(1)}h`,
      sub: health.sleepHours >= 7 ? 'Target met' : 'Below 7h goal',
      Icon: Moon,
    },
    {
      label: 'Movement',
      value: health.stepCount.toLocaleString(),
      sub: `Goal ${health.stepTarget.toLocaleString()} steps`,
      Icon: Footprints,
    },
    {
      label: 'HRV (rMSSD)',
      value: `${health.hrvRmssd} ms`,
      sub: health.hrvRmssd >= health.hrvBaseline - 8 ? 'Balanced CNS' : 'Elevated strain',
      Icon: Activity,
    },
    {
      label: 'Resting HR',
      value: `${health.restingHr} bpm`,
      sub: health.healthConnectSynced ? 'Health Connect' : 'Baseline / PPG',
      Icon: HeartPulse,
    },
  ];

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Hero Radiance Section */}
      <View style={styles.heroSection}>
        <RadianceRing score={radianceScore} />

        <Text style={styles.heroSummary}>
          {health.sleepHours.toFixed(1)}h Sleep  ·  {health.stepCount.toLocaleString()} Steps  ·  {(health.waterMl / 1000).toFixed(1)}L Water
        </Text>

        <View style={styles.heroActions}>
          <Pressable
            onPress={() => onNavigate('scan')}
            style={({ pressed }) => [styles.scanButton, pressed && styles.pressed]}
          >
            <ScanFace size={16} color={COLORS.background} strokeWidth={2.2} />
            <Text style={styles.scanButtonText}>Start Bio-Scan</Text>
          </Pressable>

          <Pressable
            onPress={() => onNavigate('profile')}
            style={({ pressed }) => [styles.syncPill, pressed && styles.pressed]}
          >
            <View
              style={[
                styles.syncDot,
                {
                  backgroundColor: health.healthConnectSynced
                    ? COLORS.optimal
                    : COLORS.secondary,
                },
              ]}
            />
            <Text style={styles.syncPillText}>
              {health.healthConnectSynced ? 'Synced' : 'Connect Watch'}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* 4 Biological Seasons Card */}
      <BiologicalSeasonCard />

      {/* 2x2 Biometrics Grid */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>DAILY TELEMETRY</Text>
        <Text style={styles.sectionCaption}>
          {health.surfaceAnalysis.scannedAt ? 'Dual Scan Active' : 'Biometric Mode'}
        </Text>
      </View>

      <View style={styles.grid}>
        {telemetryCards.map(({ label, value, sub, Icon }) => (
          <GlassCard key={label} variant="subtle" style={styles.gridCard}>
            <View style={styles.gridCardHeader}>
              <Text style={styles.gridLabel}>{label}</Text>
              <Icon size={16} color={COLORS.secondary} strokeWidth={1.8} />
            </View>
            <Text style={styles.gridValue}>{value}</Text>
            <Text style={styles.gridSub}>{sub}</Text>
          </GlassCard>
        ))}
      </View>

      {/* Interactive Hydration Tracker */}
      <WaterLoggerCard />

      {/* 30-Day Predictive Barrier Engine */}
      <BarrierStatusCard onOpenStore={() => onNavigate('store')} />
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
  heroSection: {
    alignItems: 'center',
    paddingVertical: SPACING.sm,
  },
  heroSummary: {
    marginTop: SPACING.md,
    fontSize: 12.5,
    letterSpacing: 0.4,
    color: COLORS.secondary,
    fontWeight: '500',
  },
  heroActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },
  scanButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 18,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primary,
  },
  scanButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.background,
    letterSpacing: 0.3,
  },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 11,
    paddingHorizontal: 15,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.glassBg,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
  },
  syncDot: {
    width: 7,
    height: 7,
    borderRadius: RADIUS.pill,
  },
  syncPillText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    marginBottom: -4,
  },
  sectionTitle: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: COLORS.secondary,
  },
  sectionCaption: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  gridCard: {
    width: '48%',
  },
  gridCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  gridLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.secondary,
  },
  gridValue: {
    fontSize: 22,
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  gridSub: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 4,
  },
  pressed: {
    opacity: 0.82,
  },
});