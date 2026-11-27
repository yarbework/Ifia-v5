import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { COLORS, RADIUS, SPACING } from '../theme/theme';

interface GlassCardProps {
  children: React.ReactNode;
  variant?: 'default' | 'highlighted' | 'subtle';
  style?: StyleProp<ViewStyle>;
}

export const GlassCard: React.FC<GlassCardProps> = ({
  children,
  variant = 'default',
  style,
}) => {
  return (
    <View
      style={[
        styles.base,
        variant === 'highlighted' && styles.highlighted,
        variant === 'subtle' && styles.subtle,
        style,
      ]}
    >
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  base: {
    backgroundColor: COLORS.glassBg,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    padding: SPACING.lg,
  },
  highlighted: {
    backgroundColor: COLORS.glassHighlight,
    borderColor: COLORS.glassBorderGold,
  },
  subtle: {
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
    borderColor: 'rgba(255, 255, 255, 0.05)',
    padding: SPACING.md,
  },
});