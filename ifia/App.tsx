import React, { Component, ErrorInfo, ReactNode, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Platform,
  Pressable,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import {
  AlertTriangle,
  Crown,
  RefreshCw,
  ScanFace,
  ShoppingBag,
  SlidersHorizontal,
} from 'lucide-react-native';

import { AppTab, BottomNavBar } from './src/components/BottomNavBar';
import { GlassCard } from './src/components/GlassCard';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { useHealthStore } from './src/store/useHealthStore';
import { COLORS, RADIUS, SPACING } from './src/theme/theme';


type PendingTab = Exclude<AppTab, 'dashboard'>;

const MODULE_PREVIEWS: Record<
  PendingTab,
  {
    stepLabel: string;
    title: string;
    description: string;
    Icon: React.ComponentType<{ size: number; color: string; strokeWidth?: number }>;
  }
> = {
  scan: {
    stepLabel: 'STEP 4 · BIO-SCAN MODULE',
    title: 'Dual Skin & Stress Scanner',
    description:
      'Front-camera lighting/alignment surface analysis paired with the 60-second rear-camera PPG HRV fallback.',
    Icon: ScanFace,
  },
  store: {
    stepLabel: 'STEP 5 · PREDICTIVE STOREFRONT',
    title: 'Adaptive Skincare & Subscriptions',
    description:
      'Dynamic 30-day barrier kits, Inner Autumn triggers, and manual Telebirr/CBE receipt upload verification.',
    Icon: ShoppingBag,
  },
  profile: {
    stepLabel: 'STEP 3 · WEARABLE & ALERTS',
    title: 'Health Connect & Offline Alerts',
    description:
      'Google Health Connect sync (sleep, steps, heart rate), offline recovery notifications, and account settings.',
    Icon: SlidersHorizontal,
  },
};


interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class AppErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error.message || 'Unexpected render failure.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[Ifia Root ErrorBoundary]', error, info.componentStack);
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <SafeAreaView style={styles.fallbackRoot}>
        <ExpoStatusBar style="light" />
        <GlassCard variant="highlighted" style={styles.errorCard}>
          <AlertTriangle size={28} color={COLORS.vulnerable} />
          <Text style={styles.errorTitle}>Session Interrupted</Text>
          <Text style={styles.errorBody}>{this.state.errorMessage}</Text>
          <Pressable
            onPress={this.handleReset}
            style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}
          >
            <RefreshCw size={15} color={COLORS.background} strokeWidth={2.4} />
            <Text style={styles.retryButtonText}>Reload Ifia</Text>
          </Pressable>
        </GlassCard>
      </SafeAreaView>
    );
  }
}


interface BrandHeaderProps {
  isPremium: boolean;
  paymentPending: boolean;
  onPressTier: () => void;
}

const BrandHeader: React.FC<BrandHeaderProps> = ({
  isPremium,
  paymentPending,
  onPressTier,
}) => {
  const badgeLabel = isPremium ? 'PREMIUM' : paymentPending ? 'PENDING' : 'FREE TIER';

  return (
    <View style={styles.header}>
      <View>
        <Text style={styles.brandMark}>ifia</Text>
        <Text style={styles.tagline}>KNOW YOURSELF · GLOW YOURSELF</Text>
      </View>

      <Pressable
        onPress={onPressTier}
        style={({ pressed }) => [
          styles.tierBadge,
          isPremium && styles.tierBadgePremium,
          pressed && styles.pressed,
        ]}
        accessibilityRole="button"
        accessibilityLabel="Manage subscription tier"
      >
        {isPremium && <Crown size={12} color={COLORS.background} strokeWidth={2.4} />}
        <Text style={[styles.tierText, isPremium && styles.tierTextPremium]}>
          {badgeLabel}
        </Text>
      </Pressable>
    </View>
  );
};

interface PendingModuleViewProps {
  tab: PendingTab;
  onReturnHome: () => void;
}

const PendingModuleView: React.FC<PendingModuleViewProps> = ({ tab, onReturnHome }) => {
  const { stepLabel, title, description, Icon } = MODULE_PREVIEWS[tab];

  return (
    <View style={styles.centerPane}>
      <GlassCard variant="highlighted" style={styles.previewCard}>
        <View style={styles.previewIconWrap}>
          <Icon size={24} color={COLORS.primary} strokeWidth={1.8} />
        </View>
        <Text style={styles.eyebrow}>{stepLabel}</Text>
        <Text style={styles.placeholderTitle}>{title}</Text>
        <Text style={styles.placeholderBody}>{description}</Text>

        <Pressable
          onPress={onReturnHome}
          style={({ pressed }) => [styles.backHomeBtn, pressed && styles.pressed]}
        >
          <Text style={styles.backHomeText}>Back to Glow Dashboard</Text>
        </Pressable>
      </GlassCard>
    </View>
  );
};


function IfiaAppShell() {
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [isHydrated, setIsHydrated] = useState<boolean>(
    () => useHealthStore.persist?.hasHydrated() ?? true
  );

  const isPremium = useHealthStore((s) => s.isPremium);
  const paymentStatus = useHealthStore((s) => s.paymentStatus);

  // Wait for AsyncStorage state rehydration before rendering telemetry
  useEffect(() => {
    if (!useHealthStore.persist) {
      setIsHydrated(true);
      return;
    }

    const unsubscribe = useHealthStore.persist.onFinishHydration(() => {
      setIsHydrated(true);
    });

    if (useHealthStore.persist.hasHydrated()) {
      setIsHydrated(true);
    }

    return unsubscribe;
  }, []);

  // Intercept Android hardware Back button to return to Dashboard from sub-tabs
  useEffect(() => {
    if (Platform.OS !== 'android') return;

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (activeTab !== 'dashboard') {
        setActiveTab('dashboard');
        return true;
      }
      return false;
    });

    return () => subscription.remove();
  }, [activeTab]);

  if (!isHydrated) {
    return (
      <View style={styles.splashRoot}>
        <ExpoStatusBar style="light"  />
        <Text style={styles.splashBrand}>ifia</Text>
        <ActivityIndicator size="small" color={COLORS.primary} style={styles.splashSpinner} />
      </View>
    );
  }

  const renderActiveScreen = () => {
    switch (activeTab) {
      case 'dashboard':
        return <DashboardScreen onNavigate={setActiveTab} />;
      case 'scan':
        // Step 4: Replace with <CameraScanScreen onNavigate={setActiveTab} />
        return <PendingModuleView tab="scan" onReturnHome={() => setActiveTab('dashboard')} />;
      case 'store':
        // Step 5: Replace with <StoreScreen onNavigate={setActiveTab} />
        return <PendingModuleView tab="store" onReturnHome={() => setActiveTab('dashboard')} />;
      case 'profile':
        // Step 3: Replace with <ProfileScreen onNavigate={setActiveTab} />
        return <PendingModuleView tab="profile" onReturnHome={() => setActiveTab('dashboard')} />;
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <ExpoStatusBar style="light" />

      <BrandHeader
        isPremium={isPremium}
        paymentPending={paymentStatus === 'pending'}
        onPressTier={() => setActiveTab('store')}
      />

      <View style={styles.stage}>{renderActiveScreen()}</View>

      <BottomNavBar activeTab={activeTab} onSelectTab={setActiveTab} />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <IfiaAppShell />
    </AppErrorBoundary>
  );
}


const ANDROID_TOP_INSET =
  Platform.OS === 'android' ? (StatusBar.currentHeight ?? 28) + 6 : 0;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.background,
    paddingTop: ANDROID_TOP_INSET,
  },
  splashRoot: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  splashBrand: {
    fontSize: 38,
    fontWeight: '300',
    letterSpacing: 6,
    color: COLORS.primary,
  },
  splashSpinner: {
    marginTop: SPACING.md,
  },
  fallbackRoot: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.glassBorder,
  },
  brandMark: {
    fontSize: 27,
    fontWeight: '300',
    letterSpacing: 3.2,
    color: COLORS.primary,
  },
  tagline: {
    fontSize: 8.5,
    fontWeight: '600',
    letterSpacing: 2,
    color: COLORS.secondary,
    marginTop: 2,
  },
  tierBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.glassHighlight,
    borderWidth: 1,
    borderColor: COLORS.glassBorderGold,
  },
  tierBadgePremium: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  tierText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: COLORS.primary,
  },
  tierTextPremium: {
    color: COLORS.background,
  },
  stage: {
    flex: 1,
  },
  centerPane: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
  },
  previewCard: {
    width: '100%',
    gap: SPACING.xs,
  },
  previewIconWrap: {
    width: 46,
    height: 46,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.glassHighlight,
    borderWidth: 1,
    borderColor: COLORS.glassBorderGold,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: COLORS.secondary,
  },
  placeholderTitle: {
    fontSize: 20,
    fontWeight: '500',
    color: COLORS.primary,
  },
  placeholderBody: {
    fontSize: 13,
    lineHeight: 20,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  backHomeBtn: {
    marginTop: SPACING.md,
    alignSelf: 'flex-start',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.glassBorderGold,
    backgroundColor: 'rgba(17, 28, 36, 0.55)',
  },
  backHomeText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.primary,
  },
  errorCard: {
    width: '100%',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.primary,
  },
  errorBody: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: SPACING.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 20,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.primary,
  },
  retryButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.background,
  },
  pressed: {
    opacity: 0.8,
  },
});