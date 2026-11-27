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
import { AlertTriangle, Crown, RefreshCw } from 'lucide-react-native';

import {
  fetchRemoteEntitlement,
  syncDailyBiometricsToCloud,
} from './src/api/cloudSync';
import {
  hasRequiredPermissions,
  syncHealthConnectMetrics,
} from './src/api/healthConnect';
import { AppTab, BottomNavBar } from './src/components/BottomNavBar';
import { GlassCard } from './src/components/GlassCard';
import { CameraScanScreen } from './src/screens/CameraScanScreen';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { StoreScreen } from './src/screens/StoreScreen';
import { computeRadianceScore, useHealthStore } from './src/store/useHealthStore';
import { COLORS, RADIUS, SPACING } from './src/theme/theme';

// ============================================================================
// 1. ROOT ERROR BOUNDARY
// ============================================================================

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
    return {
      hasError: true,
      errorMessage: error.message || 'Unexpected render failure.',
    };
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
        <ExpoStatusBar style="light"/>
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

// ============================================================================
// 2. BRANDED TOP HEADER
// ============================================================================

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

// ============================================================================
// 3. MAIN APPLICATION SHELL
// ============================================================================

function IfiaAppShell() {
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [isHydrated, setIsHydrated] = useState<boolean>(
    () => useHealthStore.persist?.hasHydrated() ?? true
  );

  const isPremium = useHealthStore((s) => s.isPremium);
  const paymentStatus = useHealthStore((s) => s.paymentStatus);

  // 1. Wait for persisted AsyncStorage state before rendering telemetry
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

  // 2. Silent startup sync: Health Connect -> Zustand -> Supabase Cloud Backup + Entitlement
  useEffect(() => {
    if (!isHydrated) return;

    let cancelled = false;

    const syncEntitlement = async () => {
      try {
        const entitlement = await fetchRemoteEntitlement();
        if (entitlement.synced && !cancelled) {
          useHealthStore.getState().setPaymentStatus(entitlement.paymentStatus);
        }
      } catch {
        // Offline-first: keep cached local entitlement
      }
    };

    const syncWearableThenBackup = async () => {
      try {
        const granted = await hasRequiredPermissions();
        if (granted && !cancelled) {
          const result = await syncHealthConnectMetrics();
          if (result.success && !cancelled) {
            const current = useHealthStore.getState();
            current.setBiometrics({
              sleepHours: result.sleepHours ?? current.sleepHours,
              stepCount: result.stepCount ?? current.stepCount,
              restingHr: result.restingHr ?? current.restingHr,
              hrvRmssd: result.hrvRmssd ?? current.hrvRmssd,
              healthConnectSynced: true,
            });
          }
        }
      } catch {
        // Non-fatal: proceed with locally stored biometrics
      }

      if (cancelled) return;

      try {
        const latest = useHealthStore.getState();
        await syncDailyBiometricsToCloud({
          sleepHours: latest.sleepHours,
          stepCount: latest.stepCount,
          waterMl: latest.waterMl,
          hrvRmssd: latest.hrvRmssd,
          restingHr: latest.restingHr,
          radianceScore: computeRadianceScore(latest),
        });
      } catch {
        // Offline-first: ignore transient network failures silently
      }
    };

    void Promise.all([syncEntitlement(), syncWearableThenBackup()]);

    return () => {
      cancelled = true;
    };
  }, [isHydrated]);

  // 3. Intercept Android hardware Back button to return to Dashboard from secondary tabs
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
        <ExpoStatusBar style="light" />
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
        return <CameraScanScreen onNavigate={setActiveTab} />;
      case 'store':
        return <StoreScreen />;
      case 'profile':
        return <ProfileScreen />;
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

// ============================================================================
// 4. STYLES
// ============================================================================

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