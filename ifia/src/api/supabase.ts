import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, AppStateStatus } from 'react-native';

const rawUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
const rawAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';


export const isSupabaseConfigured: boolean =
  rawUrl.startsWith('https://') &&
  !rawUrl.includes('your-project-ref') &&
  !rawUrl.includes('your_supabase') &&
  rawAnonKey.length > 20 &&
  !rawAnonKey.includes('your-supabase') &&
  !rawAnonKey.includes('your_supabase');

// Safe fallback prevents createClient() from throwing at module load time before .env is set
const SAFE_URL = isSupabaseConfigured ? rawUrl : 'https://placeholder.supabase.co';
const SAFE_KEY = isSupabaseConfigured ? rawAnonKey : 'placeholder-anon-key';

export const supabase = createClient(SAFE_URL, SAFE_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: isSupabaseConfigured,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Keep auth tokens fresh only while the app is active (saves Android battery & data)
if (isSupabaseConfigured) {
  let appStateRegistered = false;

  if (!appStateRegistered) {
    appStateRegistered = true;
    AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        supabase.auth.startAutoRefresh();
      } else {
        supabase.auth.stopAutoRefresh();
      }
    });
  }
}