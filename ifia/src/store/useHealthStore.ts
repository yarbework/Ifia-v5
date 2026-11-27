import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { resolveBiologicalSeason } from '../theme/theme';

export type PaymentVerificationStatus = 'none' | 'pending' | 'approved' | 'rejected';
export type BarrierSystemStatus = 'optimal' | 'vulnerable';

export interface SurfaceAnalysisMetrics {
  redness: number;        // 0-100 (higher = calmer skin)
  texture: number;        // 0-100 (higher = smoother surface)
  balance: number;        // 0-100 (surface luminosity & oil balance)
  overall: number;        // 0-100 composite surface score
  scannedAt: string | null;
}

export interface Rolling30DayMetrics {
  sleepDeficitPct: number;     // % of nights below 7h
  highStressPct: number;       // % of days with low HRV / elevated RHR
  hydrationTargetPct: number;  // % of days meeting water target
  movementTargetPct: number;   // % of days meeting step target
}

interface HealthState {
  // User Identity & Entitlement
  userName: string;
  isPremium: boolean;
  paymentStatus: PaymentVerificationStatus;

  // Daily Biometrics & Habits
  sleepHours: number;
  stepCount: number;
  stepTarget: number;
  waterMl: number;
  waterTargetMl: number;
  hrvRmssd: number;
  hrvBaseline: number;
  restingHr: number;
  cycleDay: number;
  healthConnectSynced: boolean;
  lastSyncedAt: string | null;

  // Front-Camera Optical Scan (Premium)
  surfaceAnalysis: SurfaceAnalysisMetrics;

  // 30-Day Predictive Engine
  rolling30Day: Rolling30DayMetrics;

  // Actions
  addWater: (amountMl: number) => void;
  resetDailyWater: () => void;
  setBiometrics: (payload: Partial<Pick<HealthState, 'sleepHours' | 'stepCount' | 'hrvRmssd' | 'restingHr' | 'healthConnectSynced'>>) => void;
  setCycleDay: (day: number) => void;
  setSurfaceAnalysis: (metrics: Omit<SurfaceAnalysisMetrics, 'scannedAt'>) => void;
  setPaymentStatus: (status: PaymentVerificationStatus) => void;
  setRolling30Day: (metrics: Partial<Rolling30DayMetrics>) => void;
}

export const useHealthStore = create<HealthState>()(
  persist(
    (set) => ({
      userName: 'Executive Member',
      isPremium: false,
      paymentStatus: 'none',

      // Realistic initial baseline so the UI renders meaningfully before first wearable sync
      sleepHours: 7.2,
      stepCount: 6840,
      stepTarget: 8000,
      waterMl: 1500,
      waterTargetMl: 2500,
      hrvRmssd: 54,
      hrvBaseline: 60,
      restingHr: 66,
      cycleDay: 22,
      healthConnectSynced: false,
      lastSyncedAt: null,

      surfaceAnalysis: {
        redness: 82,
        texture: 78,
        balance: 80,
        overall: 80,
        scannedAt: null,
      },

      rolling30Day: {
        sleepDeficitPct: 24,
        highStressPct: 22,
        hydrationTargetPct: 74,
        movementTargetPct: 68,
      },

      addWater: (amountMl) =>
        set((state) => ({
          waterMl: Math.max(0, Math.min(5000, state.waterMl + amountMl)),
        })),

      resetDailyWater: () => set({ waterMl: 0 }),

      setBiometrics: (payload) =>
        set((state) => ({
          ...state,
          ...payload,
          lastSyncedAt: new Date().toISOString(),
        })),

      setCycleDay: (day) =>
        set({
          cycleDay: Math.max(1, Math.min(35, Math.round(day))),
        }),

      setSurfaceAnalysis: (metrics) =>
        set({
          surfaceAnalysis: {
            ...metrics,
            scannedAt: new Date().toISOString(),
          },
        }),

      setPaymentStatus: (status) =>
        set({
          paymentStatus: status,
          isPremium: status === 'approved',
        }),

      setRolling30Day: (metrics) =>
        set((state) => ({
          rolling30Day: {
            ...state.rolling30Day,
            ...metrics,
          },
        })),
    }),
    {
      name: 'ifia-health-storage-v5',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);

/**
 * Computes the Daily Radiance & Vitality Score (0–100)
 * Combines Optical Surface Score (when available), HRV recovery, Sleep, and Cycle Season.
 */
export function computeRadianceScore(state: HealthState): number {
  const season = resolveBiologicalSeason(state.cycleDay);
  const hrvScore = Math.min(100, (state.hrvRmssd / Math.max(20, state.hrvBaseline)) * 100);
  const sleepScore = Math.min(100, (state.sleepHours / 8.0) * 100);
  const hormoneScore = season.hormoneMultiplier * 100;

  // If the user has performed a front-camera scan, blend optical surface data (35%)
  if (state.surfaceAnalysis.scannedAt) {
    const weighted =
      0.35 * state.surfaceAnalysis.overall +
      0.25 * hrvScore +
      0.25 * sleepScore +
      0.15 * hormoneScore;
    return Math.round(Math.max(0, Math.min(100, weighted)));
  }

  // Biometric-only fallback (Free Tier)
  const fallbackWeighted = 0.45 * hrvScore + 0.40 * sleepScore + 0.15 * hormoneScore;
  return Math.round(Math.max(0, Math.min(100, fallbackWeighted)));
}

/**
 * Computes the 30-Day Continuous Barrier Risk Score (0–100%)
 * < 30% = Optimal Biological Balance | >= 30% = Elevated Barrier Vulnerability
 */
export function computeBarrierRisk(rolling: Rolling30DayMetrics): {
  riskScore: number;
  status: BarrierSystemStatus;
  recommendedKit: string;
  headline: string;
  message: string;
} {
  const hydrationDeficitPct = Math.max(0, 100 - rolling.hydrationTargetPct);
  const movementDeficitPct = Math.max(0, 100 - rolling.movementTargetPct);

  const riskScore = Math.round(
    0.35 * rolling.sleepDeficitPct +
      0.30 * rolling.highStressPct +
      0.20 * hydrationDeficitPct +
      0.15 * movementDeficitPct
  );

  if (riskScore < 30) {
    return {
      riskScore,
      status: 'optimal',
      recommendedKit: '3-Step Essential Kit Only',
      headline: 'Optimal Biological Balance',
      message:
        'Your sleep, stress, hydration, and movement are in harmony. Stick to your basic 3-step routine next month and keep your skincare budget low.',
    };
  }

  return {
    riskScore,
    status: 'vulnerable',
    recommendedKit: '3-Step Essential Kit + 1 Targeted Recovery Booster',
    headline: 'Elevated Barrier Vulnerability',
    message:
      'Your 30-day trends show lifestyle gaps weakening your skin barrier. Prioritize 7+ hours of sleep, hydration, and daily walks—or add a Targeted Recovery Booster next month.',
  };
}