import { isSupabaseConfigured, supabase } from './supabase';
import { PaymentVerificationStatus } from '../store/useHealthStore';

export interface RemoteEntitlement {
  synced: boolean;
  userId: string | null;
  isPremium: boolean;
  paymentStatus: PaymentVerificationStatus;
}

export interface DailyBiometricsSnapshot {
  sleepHours: number;
  stepCount: number;
  waterMl: number;
  hrvRmssd: number;
  restingHr: number;
  radianceScore: number;
}

/**
 * Ensures the device has a valid authenticated Supabase session.
 * Uses zero-friction Anonymous Sign-In so users enter Ifia immediately.
 */
export async function ensureAuthSession(): Promise<string | null> {
  if (!isSupabaseConfigured) return null;

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (sessionData.session?.user?.id) {
      return sessionData.session.user.id;
    }

    const { data: anonData, error } = await supabase.auth.signInAnonymously();
    if (error || !anonData.user?.id) {
      return null;
    }

    return anonData.user.id;
  } catch {
    return null;
  }
}

/**
 * Fetches live Premium entitlement and latest payment audit status from Supabase.
 */
export async function fetchRemoteEntitlement(): Promise<RemoteEntitlement> {
  const userId = await ensureAuthSession();
  if (!userId) {
    return {
      synced: false,
      userId: null,
      isPremium: false,
      paymentStatus: 'none',
    };
  }

  try {
    const [{ data: profile }, { data: latestSubmission }] = await Promise.all([
      supabase
        .from('profiles')
        .select('is_premium')
        .eq('id', userId)
        .maybeSingle(),
      supabase
        .from('payment_submissions')
        .select('status')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    const isPremium = Boolean(profile?.is_premium);
    const rawStatus = latestSubmission?.status as PaymentVerificationStatus | undefined;
    const paymentStatus: PaymentVerificationStatus = isPremium
      ? 'approved'
      : rawStatus ?? 'none';

    return {
      synced: true,
      userId,
      isPremium,
      paymentStatus,
    };
  } catch {
    return {
      synced: false,
      userId,
      isPremium: false,
      paymentStatus: 'none',
    };
  }
}

/**
 * Upserts today's biometric snapshot into `daily_biometrics` (non-blocking background backup).
 */
export async function syncDailyBiometricsToCloud(
  snapshot: DailyBiometricsSnapshot
): Promise<boolean> {
  const userId = await ensureAuthSession();
  if (!userId) return false;

  const logDate = new Date().toISOString().slice(0, 10); // YYYY-MM-DD

  try {
    const { error } = await supabase.from('daily_biometrics').upsert(
      {
        user_id: userId,
        log_date: logDate,
        sleep_hours: snapshot.sleepHours,
        step_count: snapshot.stepCount,
        water_ml: snapshot.waterMl,
        hrv_rmssd: snapshot.hrvRmssd,
        resting_hr: snapshot.restingHr,
        radiance_score: snapshot.radianceScore,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,log_date' }
    );

    return !error;
  } catch {
    return false;
  }
}