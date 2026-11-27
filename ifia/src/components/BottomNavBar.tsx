import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ScanFace, ShoppingBag, Sparkles, User } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/theme';

export type AppTab = 'dashboard' | 'scan' | 'store' | 'profile';

interface BottomNavBarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

const TABS: { key: AppTab; label: string; Icon: React.ComponentType<{ color: string; size: number; strokeWidth?: number }> }[] = [
  { key: 'dashboard', label: 'Glow', Icon: Sparkles },
  { key: 'scan', label: 'Bio Scan', Icon: ScanFace },
  { key: 'store', label: 'Store', Icon: ShoppingBag },
  { key: 'profile', label: 'Profile', Icon: User },
];

export const BottomNavBar: React.FC<BottomNavBarProps> = ({ activeTab, onSelectTab }) => {
  return (
    <View style={styles.wrapper}>
      <View style={styles.bar}>
        {TABS.map(({ key, label, Icon }) => {
          const isActive = activeTab === key;
          const tint = isActive ? COLORS.primary : COLORS.secondary;

          return (
            <Pressable
              key={key}
              onPress={() => onSelectTab(key)}
              style={styles.tabItem}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
            >
              <View style={[styles.iconWrap, isActive && styles.iconWrapActive]}>
                <Icon color={tint} size={21} strokeWidth={isActive ? 2.2 : 1.7} />
              </View>
              <Text style={[styles.label, isActive && styles.labelActive]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: COLORS.background,
    borderTopWidth: 1,
    borderTopColor: COLORS.glassBorder,
    paddingTop: SPACING.xs,
    paddingBottom: SPACING.md,
    paddingHorizontal: SPACING.md,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  tabItem: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 68,
    paddingVertical: 4,
  },
  iconWrap: {
    width: 44,
    height: 32,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  iconWrapActive: {
    backgroundColor: 'rgba(238, 216, 197, 0.14)',
  },
  label: {
    fontSize: 11,
    fontWeight: '500',
    color: COLORS.secondary,
    letterSpacing: 0.4,
  },
  labelActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
});