import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Droplets, Minus, Plus, RotateCcw } from 'lucide-react-native';
import { GlassCard } from './GlassCard';
import { useHealthStore } from '../store/useHealthStore';
import { COLORS, RADIUS, SPACING } from '../theme/theme';

const GLASS_ML = 250;

export const WaterLoggerCard: React.FC = () => {
  const waterMl = useHealthStore((s) => s.waterMl);
  const waterTargetMl = useHealthStore((s) => s.waterTargetMl);
  const addWater = useHealthStore((s) => s.addWater);
  const resetDailyWater = useHealthStore((s) => s.resetDailyWater);

  const progressPct = Math.min(100, Math.round((waterMl / Math.max(1, waterTargetMl)) * 100));
  const litersLogged = (waterMl / 1000).toFixed(2);
  const litersTarget = (waterTargetMl / 1000).toFixed(1);
  const isGoalReached = waterMl >= waterTargetMl;

  return (
    <GlassCard>
      <View style={styles.headerRow}>
        <View style={styles.titleGroup}>
          <View style={styles.iconCircle}>
            <Droplets size={18} color={COLORS.primary} strokeWidth={2} />
          </View>
          <View>
            <Text style={styles.eyebrow}>DAILY HYDRATION</Text>
            <Text style={styles.valueText}>
              {litersLogged}L <Text style={styles.targetText}>/ {litersTarget}L</Text>
            </Text>
          </View>
        </View>

        <View style={styles.rightActions}>
          <View style={[styles.pctBadge, isGoalReached && styles.pctBadgeDone]}>
            <Text style={[styles.pctText, isGoalReached && styles.pctTextDone]}>
              {progressPct}%
            </Text>
          </View>
          <Pressable
            onPress={resetDailyWater}
            style={styles.resetButton}
            accessibilityLabel="Reset daily water"
          >
            <RotateCcw size={15} color={COLORS.secondary} />
          </Pressable>
        </View>
      </View>

      {/* Progress Track */}
      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            {
              width: `${progressPct}%`,
              backgroundColor: isGoalReached ? COLORS.optimal : COLORS.primary,
            },
          ]}
        />
      </View>

      {/* Controls */}
      <View style={styles.controlsRow}>
        <Pressable
          onPress={() => addWater(-GLASS_ML)}
          style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
          accessibilityLabel="Remove 250 milliliters"
        >
          <Minus size={16} color={COLORS.secondary} />
          <Text style={styles.secondaryBtnText}>250 ml</Text>
        </Pressable>

        <Pressable
          onPress={() => addWater(GLASS_ML)}
          style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
          accessibilityLabel="Add 250 milliliters"
        >
          <Plus size={16} color={COLORS.background} strokeWidth={2.4} />
          <Text style={styles.primaryBtnText}>Log Glass (+250 ml)</Text>
        </Pressable>
      </View>
    </GlassCard>
  );
};

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  titleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.glassHighlight,
    borderWidth: 1,
    borderColor: COLORS.glassBorderGold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: COLORS.secondary,
  },
  valueText: {
    fontSize: 20,
    fontWeight: '500',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  targetText: {
    fontSize: 13,
    fontWeight: '400',
    color: COLORS.textMuted,
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pctBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.glassHighlight,
    borderWidth: 1,
    borderColor: COLORS.glassBorderGold,
  },
  pctBadgeDone: {
    backgroundColor: 'rgba(110, 231, 183, 0.14)',
    borderColor: 'rgba(110, 231, 183, 0.45)',
  },
  pctText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  pctTextDone: {
    color: COLORS.optimal,
  },
  resetButton: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
  },
  track: {
    height: 7,
    width: '100%',
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    overflow: 'hidden',
    marginBottom: SPACING.md,
  },
  fill: {
    height: '100%',
    borderRadius: RADIUS.pill,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    backgroundColor: 'rgba(255,255,255,0.025)',
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.secondary,
  },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.primary,
  },
  primaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.background,
    letterSpacing: 0.3,
  },
  pressed: {
    opacity: 0.82,
  },
});