import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Calendar, Minus, Plus, X } from 'lucide-react-native';
import { GlassCard } from './GlassCard';
import { useHealthStore } from '../store/useHealthStore';
import { COLORS, RADIUS, resolveBiologicalSeason, SPACING } from '../theme/theme';

export const BiologicalSeasonCard: React.FC = () => {
  const cycleDay = useHealthStore((s) => s.cycleDay);
  const setCycleDay = useHealthStore((s) => s.setCycleDay);
  const [modalVisible, setModalVisible] = useState(false);

  const season = resolveBiologicalSeason(cycleDay);

  return (
    <>
      <GlassCard style={styles.card}>
        <View style={styles.topRow}>
          <View style={styles.seasonIdentity}>
            <View style={[styles.seasonDot, { backgroundColor: season.accentColor }]} />
            <View>
              <Text style={styles.eyebrow}>BIOLOGICAL SEASON · {season.phase.toUpperCase()}</Text>
              <Text style={styles.seasonTitle}>{season.name}</Text>
            </View>
          </View>

          <Pressable
            onPress={() => setModalVisible(true)}
            style={({ pressed }) => [styles.dayPill, pressed && styles.pressed]}
          >
            <Calendar size={13} color={COLORS.primary} />
            <Text style={styles.dayPillText}>Day {cycleDay}</Text>
          </Pressable>
        </View>

        <Text style={styles.contextText}>{season.skinContext}</Text>

        <View style={styles.nudgeBox}>
          <Text style={styles.nudgeLabel}>STRESS SHIELDING NUDGE</Text>
          <Text style={styles.nudgeText}>{season.nudge}</Text>
        </View>
      </GlassCard>

      {/* Low-Friction Single-Tap Cycle Day Adjuster */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Confirm Cycle Day</Text>
              <Pressable onPress={() => setModalVisible(false)} style={styles.closeBtn}>
                <X size={18} color={COLORS.secondary} />
              </Pressable>
            </View>

            <Text style={styles.modalSubtitle}>
              Your active cycle day maps directly to your Biological Season and store guidance.
            </Text>

            <View style={styles.stepperRow}>
              <Pressable
                onPress={() => setCycleDay(cycleDay - 1)}
                style={({ pressed }) => [styles.stepperBtn, pressed && styles.pressed]}
              >
                <Minus size={20} color={COLORS.primary} />
              </Pressable>

              <View style={styles.dayReadout}>
                <Text style={styles.dayBig}>Day {cycleDay}</Text>
                <Text style={styles.seasonPreview}>
                  {season.name} ({season.dayRange})
                </Text>
              </View>

              <Pressable
                onPress={() => setCycleDay(cycleDay + 1)}
                style={({ pressed }) => [styles.stepperBtn, pressed && styles.pressed]}
              >
                <Plus size={20} color={COLORS.primary} />
              </Pressable>
            </View>

            <Pressable
              onPress={() => setModalVisible(false)}
              style={({ pressed }) => [styles.confirmBtn, pressed && styles.pressed]}
            >
              <Text style={styles.confirmBtnText}>Save Cycle Day</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  card: {
    gap: SPACING.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  seasonIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  seasonDot: {
    width: 11,
    height: 11,
    borderRadius: RADIUS.pill,
  },
  eyebrow: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.3,
    color: COLORS.secondary,
  },
  seasonTitle: {
    fontSize: 19,
    fontWeight: '500',
    color: COLORS.primary,
    marginTop: 2,
  },
  dayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.glassHighlight,
    borderWidth: 1,
    borderColor: COLORS.glassBorderGold,
  },
  dayPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  contextText: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textMuted,
  },
  nudgeBox: {
    marginTop: 4,
    padding: SPACING.sm,
    borderRadius: RADIUS.sm,
    backgroundColor: 'rgba(238, 216, 197, 0.055)',
    borderLeftWidth: 2,
    borderLeftColor: COLORS.primary,
  },
  nudgeLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: COLORS.secondary,
    marginBottom: 4,
  },
  nudgeText: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textPrimary,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(7, 12, 16, 0.78)',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  modalSheet: {
    backgroundColor: COLORS.backgroundElevated,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.glassBorderGold,
    padding: SPACING.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.primary,
  },
  closeBtn: {
    padding: 4,
  },
  modalSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textMuted,
    marginBottom: SPACING.lg,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.lg,
  },
  stepperBtn: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.glassBorderGold,
    backgroundColor: COLORS.glassHighlight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayReadout: {
    alignItems: 'center',
  },
  dayBig: {
    fontSize: 28,
    fontWeight: '400',
    color: COLORS.textPrimary,
  },
  seasonPreview: {
    fontSize: 12,
    color: COLORS.secondary,
    marginTop: 4,
  },
  confirmBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.sm,
    paddingVertical: 13,
    alignItems: 'center',
  },
  confirmBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.background,
    letterSpacing: 0.4,
  },
  pressed: {
    opacity: 0.8,
  },
});