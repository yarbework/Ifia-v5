import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ArrowRight, ShieldAlert, ShieldCheck } from 'lucide-react-native';
import { GlassCard } from './GlassCard';
import { computeBarrierRisk, useHealthStore } from '../store/useHealthStore';
import { COLORS, RADIUS, SPACING } from '../theme/theme';

interface BarrierStatusCardProps {
  onOpenStore: () => void;
}

export const BarrierStatusCard: React.FC<BarrierStatusCardProps> = ({ onOpenStore }) => {
  const rolling30Day = useHealthStore((s) => s.rolling30Day);
  const evaluation = computeBarrierRisk(rolling30Day);
  const isOptimal = evaluation.status === 'optimal';
  const statusColor = isOptimal ? COLORS.optimal : COLORS.vulnerable;

  const breakdown = [
    { label: 'Sleep Deficit', value: `${rolling30Day.sleepDeficitPct}%` },
    { label: 'High Stress', value: `${rolling30Day.highStressPct}%` },
    { label: 'Hydration', value: `${rolling30Day.hydrationTargetPct}%` },
    { label: 'Movement', value: `${rolling30Day.movementTargetPct}%` },
  ];

  return (
    <GlassCard variant="highlighted" style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.badgeRow}>
          {isOptimal ? (
            <ShieldCheck size={17} color={statusColor} />
          ) : (
            <ShieldAlert size={17} color={statusColor} />
          )}
          <Text style={[styles.eyebrow, { color: statusColor }]}>
            30-DAY PREDICTIVE ENGINE
          </Text>
        </View>
        <View style={styles.scorePill}>
          <Text style={styles.scorePillText}>Risk {evaluation.riskScore}%</Text>
        </View>
      </View>

      <Text style={styles.headline}>{evaluation.headline}</Text>
      <Text style={styles.message}>{evaluation.message}</Text>

      {/* 4-Factor Mini Metrics */}
      <View style={styles.metricsGrid}>
        {breakdown.map((item) => (
          <View key={item.label} style={styles.metricChip}>
            <Text style={styles.metricValue}>{item.value}</Text>
            <Text style={styles.metricLabel}>{item.label}</Text>
          </View>
        ))}
      </View>

      {/* Recommended Routine Strip & CTA */}
      <View style={styles.routineBox}>
        <Text style={styles.routineLabel}>NEXT MONTH ROUTINE</Text>
        <Text style={styles.routineValue}>{evaluation.recommendedKit}</Text>
      </View>

      <Pressable
        onPress={onOpenStore}
        style={({ pressed }) => [styles.ctaButton, pressed && styles.pressed]}
      >
        <Text style={styles.ctaText}>
          {isOptimal ? 'View 3-Step Essential Kit' : 'View Recommended Booster'}
        </Text>
        <ArrowRight size={16} color={COLORS.background} strokeWidth={2.4} />
      </Pressable>
    </GlassCard>
  );
};

const styles = StyleSheet.create({
  card: {
    gap: SPACING.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.4,
  },
  scorePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(17, 28, 36, 0.7)',
    borderWidth: 1,
    borderColor: COLORS.glassBorderGold,
  },
  scorePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  headline: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.primary,
  },
  message: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textMuted,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  metricChip: {
    width: '48%',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: RADIUS.sm,
    backgroundColor: 'rgba(17, 28, 36, 0.55)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
  },
  metricValue: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  metricLabel: {
    fontSize: 11,
    color: COLORS.secondary,
    marginTop: 2,
  },
  routineBox: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: RADIUS.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
  },
  routineLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.3,
    color: COLORS.secondary,
  },
  routineValue: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginTop: 3,
  },
  ctaButton: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.primary,
  },
  ctaText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.background,
    letterSpacing: 0.3,
  },
  pressed: {
    opacity: 0.82,
  },
});