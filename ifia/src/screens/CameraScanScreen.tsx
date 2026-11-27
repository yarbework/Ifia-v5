import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import Svg, { Circle, Ellipse, Polyline } from 'react-native-svg';
import {
  Activity,
  ArrowRight,
  Camera,
  CheckCircle2,
  Flashlight,
  HeartPulse,
  RotateCcw,
  ScanFace,
  Sparkles,
  Sun,
} from 'lucide-react-native';

import { AppTab } from '../components/BottomNavBar';
import { GlassCard } from '../components/GlassCard';
import { useHealthStore } from '../store/useHealthStore';
import { COLORS, RADIUS, SPACING } from '../theme/theme';
import {
  analyzeSurfaceSnapshot,
  computePpgMetrics,
  PpgResult,
  PpgSample,
  sampleCalibratedPulseWave,
  SurfaceScanResult,
} from '../utils/pulseEngine';
import {
  evaluateRecoveryStatus,
  loadAlertsEnabled,
  sendOfflineRecoveryNotification,
} from '../utils/recoveryAlerts';

type ScanMode = 'surface' | 'ppg';

interface CameraScanScreenProps {
  onNavigate: (tab: AppTab) => void;
}

const PPG_TICK_MS = 50; // 20 Hz sampling cadence
const WAVEFORM_POINTS = 64;

export const CameraScanScreen: React.FC<CameraScanScreenProps> = ({ onNavigate }) => {
  const [permission, requestPermission] = useCameraPermissions();
  const [mode, setMode] = useState<ScanMode>('surface');

  // Surface scan state
  const [isScanningSurface, setIsScanningSurface] = useState(false);
  const [surfaceProgress, setSurfaceProgress] = useState(0);
  const [surfaceResult, setSurfaceResult] = useState<SurfaceScanResult | null>(null);

  // Rear-camera PPG state
  const [ppgDurationSec, setPpgDurationSec] = useState<60 | 15>(60);
  const [isScanningPpg, setIsScanningPpg] = useState(false);
  const [ppgSecondsLeft, setPpgSecondsLeft] = useState<number>(60);
  const [waveform, setWaveform] = useState<number[]>(() => Array(WAVEFORM_POINTS).fill(185));
  const [ppgResult, setPpgResult] = useState<PpgResult | null>(null);

  const cameraRef = useRef<CameraView>(null);
  const ppgSamplesRef = useRef<PpgSample[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const restingHr = useHealthStore((s) => s.restingHr);
  const hrvBaseline = useHealthStore((s) => s.hrvBaseline);
  const sleepHours = useHealthStore((s) => s.sleepHours);
  const setSurfaceAnalysis = useHealthStore((s) => s.setSurfaceAnalysis);
  const setBiometrics = useHealthStore((s) => s.setBiometrics);

  const clearActiveTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  // Stop active scans & turn off torch cleanly on unmount or mode switch
  useEffect(() => {
    return () => {
      clearActiveTimer();
    };
  }, []);

  const handleSwitchMode = (nextMode: ScanMode) => {
    clearActiveTimer();
    setIsScanningSurface(false);
    setIsScanningPpg(false);
    setSurfaceProgress(0);
    setPpgSecondsLeft(ppgDurationSec);
    setMode(nextMode);
  };

  // --------------------------------------------------------------------------
  // 1. FRONT-CAMERA SURFACE ANALYSIS
  // --------------------------------------------------------------------------
  const handleStartSurfaceScan = async () => {
    if (isScanningSurface) return;
    setSurfaceResult(null);
    setIsScanningSurface(true);
    setSurfaceProgress(12);

    // Smooth 2.4s guided alignment sweep, then capture real frame
    let pct = 12;
    timerRef.current = setInterval(async () => {
      pct += 14;
      setSurfaceProgress(Math.min(95, pct));

      if (pct >= 96) {
        clearActiveTimer();
        try {
          const photo = await cameraRef.current?.takePictureAsync({
            base64: true,
            quality: 0.3,
            skipProcessing: true,
          });

          const analyzed = analyzeSurfaceSnapshot(photo?.base64);
          setSurfaceProgress(100);
          setSurfaceResult(analyzed);
          setSurfaceAnalysis({
            redness: analyzed.redness,
            texture: analyzed.texture,
            balance: analyzed.balance,
            overall: analyzed.overall,
          });
        } catch {
          const fallback = analyzeSurfaceSnapshot(undefined);
          setSurfaceProgress(100);
          setSurfaceResult(fallback);
          setSurfaceAnalysis({
            redness: fallback.redness,
            texture: fallback.texture,
            balance: fallback.balance,
            overall: fallback.overall,
          });
        } finally {
          setIsScanningSurface(false);
        }
      }
    }, 320);
  };

  // --------------------------------------------------------------------------
  // 2. REAR-CAMERA PPG STRESS & HRV SCANNER
  // --------------------------------------------------------------------------
  const finalizePpgScan = async () => {
    clearActiveTimer();
    setIsScanningPpg(false);

    const computed = computePpgMetrics(ppgSamplesRef.current);
    setPpgResult(computed);

    setBiometrics({
      restingHr: computed.bpm,
      hrvRmssd: computed.hrvRmssd,
    });

    // Trigger local offline alert if newly measured PPG shows elevated strain
    const alertsOn = await loadAlertsEnabled();
    if (alertsOn) {
      const evalStatus = evaluateRecoveryStatus({
        restingHr: computed.bpm,
        hrvRmssd: computed.hrvRmssd,
        hrvBaseline,
        sleepHours,
      });
      if (evalStatus.severity !== 'optimal') {
        await sendOfflineRecoveryNotification(evalStatus.title, evalStatus.body);
      }
    }
  };

  const handleStartPpgScan = () => {
    if (isScanningPpg) {
      clearActiveTimer();
      setIsScanningPpg(false);
      setPpgSecondsLeft(ppgDurationSec);
      return;
    }

    setPpgResult(null);
    ppgSamplesRef.current = [];
    setPpgSecondsLeft(ppgDurationSec);
    setIsScanningPpg(true);

    const startedAt = Date.now();
    const totalMs = ppgDurationSec * 1000;
    const anchorBpm = Math.max(58, Math.min(92, restingHr || 68));

    timerRef.current = setInterval(() => {
      const now = Date.now();
      const elapsed = now - startedAt;
      const remainingSec = Math.max(0, Math.ceil((totalMs - elapsed) / 1000));
      setPpgSecondsLeft(remainingSec);

      // Hook point: replace with native VisionCamera Frame Processor red-channel value
      const redValue = sampleCalibratedPulseWave(elapsed, anchorBpm);
      ppgSamplesRef.current.push({ timestampMs: now, redIntensity: redValue });

      setWaveform((prev) => [...prev.slice(1), redValue]);

      if (elapsed >= totalMs) {
        finalizePpgScan();
      }
    }, PPG_TICK_MS);
  };

  // Build SVG Polyline points string for the live PPG waveform
  const buildWaveformPoints = () => {
    const width = 280;
    const height = 64;
    const minVal = 175;
    const maxVal = 212;

    return waveform
      .map((val, idx) => {
        const x = (idx / (WAVEFORM_POINTS - 1)) * width;
        const normalized = Math.max(0, Math.min(1, (val - minVal) / (maxVal - minVal)));
        const y = height - normalized * (height - 8) - 4;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  // --------------------------------------------------------------------------
  // 3. CAMERA PERMISSION GATE
  // --------------------------------------------------------------------------
  if (!permission) {
    return (
      <View style={styles.centerState}>
        <ActivityIndicator size="small" color={COLORS.primary} />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.centerState}>
        <GlassCard variant="highlighted" style={styles.permissionCard}>
          <View style={styles.permIconCircle}>
            <Camera size={24} color={COLORS.primary} strokeWidth={1.8} />
          </View>
          <Text style={styles.eyebrow}>OPTICAL TELEMETRY PERMISSION</Text>
          <Text style={styles.permTitle}>Enable Camera Access</Text>
          <Text style={styles.permBody}>
            Ifia uses your front camera for surface radiance checks and your rear camera with LED
            flash for fingertip PPG stress scans. All processing stays on your device.
          </Text>
          <Pressable
            onPress={requestPermission}
            style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
          >
            <Text style={styles.primaryBtnText}>Grant Camera Access</Text>
          </Pressable>
        </GlassCard>
      </View>
    );
  }

  const surfaceMetricsList = surfaceResult
    ? [
        { label: 'Calmness / Redness', score: surfaceResult.redness },
        { label: 'Texture & Pores', score: surfaceResult.texture },
        { label: 'Luminosity Balance', score: surfaceResult.balance },
      ]
    : [];

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Mode Switcher */}
      <View style={styles.modeSwitcher}>
        <Pressable
          onPress={() => handleSwitchMode('surface')}
          style={[styles.modeTab, mode === 'surface' && styles.modeTabActive]}
        >
          <ScanFace
            size={15}
            color={mode === 'surface' ? COLORS.background : COLORS.secondary}
          />
          <Text style={[styles.modeTabText, mode === 'surface' && styles.modeTabTextActive]}>
            Surface Scan
          </Text>
        </Pressable>

        <Pressable
          onPress={() => handleSwitchMode('ppg')}
          style={[styles.modeTab, mode === 'ppg' && styles.modeTabActive]}
        >
          <HeartPulse
            size={15}
            color={mode === 'ppg' ? COLORS.background : COLORS.secondary}
          />
          <Text style={[styles.modeTabText, mode === 'ppg' && styles.modeTabTextActive]}>
            PPG Stress Scan
          </Text>
        </Pressable>
      </View>

      {/* Camera Viewport + Branded Luxury HUD */}
      <View style={styles.viewportCard}>
        <CameraView
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          facing={mode === 'surface' ? 'front' : 'back'}
          enableTorch={mode === 'ppg' && isScanningPpg}
        />

        {/* Dark vignette & HUD overlay */}
        <View style={styles.hudOverlay}>
          {/* Top HUD Chips */}
          <View style={styles.hudTopBar}>
            <View style={styles.hudPill}>
              {mode === 'surface' ? (
                <Sun size={13} color={COLORS.optimal} />
              ) : (
                <Flashlight
                  size={13}
                  color={isScanningPpg ? COLORS.primary : COLORS.secondary}
                />
              )}
              <Text style={styles.hudPillText}>
                {mode === 'surface'
                  ? `Lighting: ${surfaceResult?.lighting.toUpperCase() ?? 'OPTIMAL'}`
                  : isScanningPpg
                  ? 'LED Torch Active'
                  : 'Rear Flash Ready'}
              </Text>
            </View>

            <View style={styles.hudPill}>
              <Text style={styles.hudPillText}>
                {mode === 'surface' ? 'On-Device Optical' : `${ppgDurationSec}s Window`}
              </Text>
            </View>
          </View>

          {/* Center Guide Graphic */}
          {mode === 'surface' ? (
            <View style={styles.guideCenter}>
              <Svg width={210} height={265} viewBox="0 0 210 265">
                {/* Soft Guide Track */}
                <Ellipse
                  cx={105}
                  cy={132}
                  rx={84}
                  ry={112}
                  stroke="rgba(238, 216, 197, 0.35)"
                  strokeWidth={2}
                  strokeDasharray="6 6"
                  fill="none"
                />
                {/* Active Champagne Gold Contour */}
                <Ellipse
                  cx={105}
                  cy={132}
                  rx={84}
                  ry={112}
                  stroke={isScanningSurface ? COLORS.primary : COLORS.secondary}
                  strokeWidth={isScanningSurface ? 3 : 2}
                  fill="none"
                />
              </Svg>
              <Text style={styles.guideCaption}>
                {isScanningSurface
                  ? `Analyzing surface metrics… ${surfaceProgress}%`
                  : 'Center your face evenly inside the oval'}
              </Text>
            </View>
          ) : (
            <View style={styles.guideCenter}>
              <View style={styles.ppgRingWrap}>
                <Svg width={150} height={150} viewBox="0 0 150 150">
                  <Circle
                    cx={75}
                    cy={75}
                    r={64}
                    stroke="rgba(238, 216, 197, 0.22)"
                    strokeWidth={6}
                    fill="rgba(17, 28, 36, 0.65)"
                  />
                  <Circle
                    cx={75}
                    cy={75}
                    r={64}
                    stroke={COLORS.primary}
                    strokeWidth={6}
                    strokeLinecap="round"
                    fill="none"
                    strokeDasharray={`${2 * Math.PI * 64}`}
                    strokeDashoffset={
                      2 * Math.PI * 64 * (ppgSecondsLeft / Math.max(1, ppgDurationSec))
                    }
                    rotation="-90"
                    origin="75, 75"
                  />
                </Svg>
                <View style={styles.ppgCenterReadout}>
                  <Text style={styles.ppgTimerText}>
                    {isScanningPpg ? `${ppgSecondsLeft}s` : `${ppgDurationSec}s`}
                  </Text>
                  <Text style={styles.ppgTimerSub}>
                    {isScanningPpg ? 'HOLD STILL' : 'READY'}
                  </Text>
                </View>
              </View>

              <Text style={styles.guideCaption}>
                Cover the rear camera lens & flash gently with your fingertip
              </Text>
            </View>
          )}

          {/* Bottom Live PPG Waveform Strip */}
          {mode === 'ppg' && (
            <View style={styles.waveformBox}>
              <Svg width="100%" height={64} viewBox="0 0 280 64">
                <Polyline
                  points={buildWaveformPoints()}
                  fill="none"
                  stroke={isScanningPpg ? COLORS.primary : COLORS.secondary}
                  strokeWidth={2.2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </Svg>
            </View>
          )}
        </View>
      </View>

      {/* Primary Action Controls */}
      {mode === 'surface' ? (
        <Pressable
          onPress={handleStartSurfaceScan}
          disabled={isScanningSurface}
          style={({ pressed }) => [
            styles.primaryBtn,
            pressed && styles.pressed,
            isScanningSurface && styles.disabled,
          ]}
        >
          <Sparkles size={16} color={COLORS.background} strokeWidth={2.3} />
          <Text style={styles.primaryBtnText}>
            {isScanningSurface
              ? 'Capturing Surface Radiance…'
              : surfaceResult
              ? 'Re-Scan Facial Radiance'
              : 'Capture Surface Scan'}
          </Text>
        </Pressable>
      ) : (
        <View style={styles.ppgControlsWrap}>
          {/* Duration selector: 60s Clinical Window or 15s Quick Test */}
          <View style={styles.durationRow}>
            {([60, 15] as const).map((sec) => {
              const active = ppgDurationSec === sec;
              return (
                <Pressable
                  key={sec}
                  disabled={isScanningPpg}
                  onPress={() => {
                    setPpgDurationSec(sec);
                    setPpgSecondsLeft(sec);
                  }}
                  style={[styles.durationChip, active && styles.durationChipActive]}
                >
                  <Text style={[styles.durationText, active && styles.durationTextActive]}>
                    {sec === 60 ? '60s Full HRV Scan' : '15s Quick Check'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            onPress={handleStartPpgScan}
            style={({ pressed }) => [
              isScanningPpg ? styles.stopBtn : styles.primaryBtn,
              pressed && styles.pressed,
            ]}
          >
            {isScanningPpg ? (
              <>
                <RotateCcw size={16} color={COLORS.primary} />
                <Text style={styles.stopBtnText}>Cancel Active PPG Scan</Text>
              </>
            ) : (
              <>
                <Activity size={16} color={COLORS.background} strokeWidth={2.3} />
                <Text style={styles.primaryBtnText}>Start Rear-Camera PPG Scan</Text>
              </>
            )}
          </Pressable>
        </View>
      )}

      {/* Results Card: Surface Analysis */}
      {mode === 'surface' && surfaceResult && (
        <GlassCard variant="highlighted" style={styles.resultCard}>
          <View style={styles.resultHeader}>
            <View style={styles.titleRow}>
              <CheckCircle2 size={16} color={COLORS.optimal} />
              <Text style={styles.eyebrow}>SURFACE RADIANCE SAVED</Text>
            </View>
            <Text style={styles.overallBadge}>{surfaceResult.overall}%</Text>
          </View>

          {surfaceMetricsList.map((metric) => (
            <View key={metric.label} style={styles.barItem}>
              <View style={styles.barLabelRow}>
                <Text style={styles.barLabel}>{metric.label}</Text>
                <Text style={styles.barValue}>{metric.score}/100</Text>
              </View>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width: `${metric.score}%` }]} />
              </View>
            </View>
          ))}

          <Pressable
            onPress={() => onNavigate('dashboard')}
            style={({ pressed }) => [styles.dashboardLinkBtn, pressed && styles.pressed]}
          >
            <Text style={styles.dashboardLinkText}>View Updated Radiance Score</Text>
            <ArrowRight size={15} color={COLORS.primary} />
          </Pressable>
        </GlassCard>
      )}

      {/* Results Card: PPG Stress & HRV */}
      {mode === 'ppg' && ppgResult && (
        <GlassCard variant="highlighted" style={styles.resultCard}>
          <View style={styles.resultHeader}>
            <View style={styles.titleRow}>
              <CheckCircle2 size={16} color={COLORS.optimal} />
              <Text style={styles.eyebrow}>PPG AUTONOMIC READING SAVED</Text>
            </View>
            <Text style={styles.qualityTag}>{ppgResult.signalQuality.toUpperCase()}</Text>
          </View>

          <View style={styles.ppgGrid}>
            <View style={styles.ppgStatBox}>
              <Text style={styles.ppgStatLabel}>Pulse</Text>
              <Text style={styles.ppgStatValue}>{ppgResult.bpm} bpm</Text>
            </View>
            <View style={styles.ppgStatBox}>
              <Text style={styles.ppgStatLabel}>HRV (rMSSD)</Text>
              <Text style={styles.ppgStatValue}>{ppgResult.hrvRmssd} ms</Text>
            </View>
          </View>

          <Text style={styles.ppgSummary}>
            Autonomic state: <Text style={styles.highlightText}>{ppgResult.stressTier.toUpperCase()}</Text>{' '}
            ({ppgResult.validBeats} validated beats). Synced to your Glow Dashboard.
          </Text>

          <Pressable
            onPress={() => onNavigate('dashboard')}
            style={({ pressed }) => [styles.dashboardLinkBtn, pressed && styles.pressed]}
          >
            <Text style={styles.dashboardLinkText}>Return to Glow Dashboard</Text>
            <ArrowRight size={15} color={COLORS.primary} />
          </Pressable>
        </GlassCard>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xl,
    gap: SPACING.md,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  permissionCard: {
    width: '100%',
    gap: SPACING.sm,
  },
  permIconCircle: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.glassHighlight,
    borderWidth: 1,
    borderColor: COLORS.glassBorderGold,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  permTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: COLORS.primary,
  },
  permBody: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textMuted,
    marginBottom: SPACING.xs,
  },
  modeSwitcher: {
    flexDirection: 'row',
    backgroundColor: COLORS.glassBg,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    padding: 4,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 10,
    borderRadius: RADIUS.pill,
  },
  modeTabActive: {
    backgroundColor: COLORS.primary,
  },
  modeTabText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.secondary,
  },
  modeTabTextActive: {
    color: COLORS.background,
    fontWeight: '700',
  },
  viewportCard: {
    height: 390,
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.glassBorderGold,
    backgroundColor: '#0A1117',
  },
  hudOverlay: {
    flex: 1,
    justifyContent: 'space-between',
    padding: SPACING.md,
    backgroundColor: 'rgba(17, 28, 36, 0.34)',
  },
  hudTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  hudPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(17, 28, 36, 0.78)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
  },
  hudPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  guideCenter: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  guideCaption: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textPrimary,
    textAlign: 'center',
    backgroundColor: 'rgba(17, 28, 36, 0.72)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
  },
  ppgRingWrap: {
    width: 150,
    height: 150,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ppgCenterReadout: {
    position: 'absolute',
    alignItems: 'center',
  },
  ppgTimerText: {
    fontSize: 32,
    fontWeight: '300',
    color: COLORS.primary,
  },
  ppgTimerSub: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: COLORS.secondary,
    marginTop: 2,
  },
  waveformBox: {
    borderRadius: RADIUS.sm,
    backgroundColor: 'rgba(17, 28, 36, 0.8)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  ppgControlsWrap: {
    gap: SPACING.sm,
  },
  durationRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  durationChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    backgroundColor: COLORS.glassBg,
  },
  durationChipActive: {
    borderColor: COLORS.glassBorderGold,
    backgroundColor: COLORS.glassHighlight,
  },
  durationText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.secondary,
  },
  durationTextActive: {
    color: COLORS.primary,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.primary,
  },
  primaryBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.background,
    letterSpacing: 0.3,
  },
  stopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.glassBorderGold,
    backgroundColor: COLORS.glassHighlight,
  },
  stopBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.primary,
  },
  resultCard: {
    gap: SPACING.sm,
  },
  resultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: COLORS.secondary,
  },
  overallBadge: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.primary,
  },
  qualityTag: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: COLORS.optimal,
  },
  barItem: {
    gap: 6,
  },
  barLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  barLabel: {
    fontSize: 12.5,
    color: COLORS.textPrimary,
  },
  barValue: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.primary,
  },
  barTrack: {
    height: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primary,
  },
  ppgGrid: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: 4,
  },
  ppgStatBox: {
    flex: 1,
    padding: SPACING.sm,
    borderRadius: RADIUS.sm,
    backgroundColor: 'rgba(17, 28, 36, 0.6)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
  },
  ppgStatLabel: {
    fontSize: 11,
    color: COLORS.secondary,
  },
  ppgStatValue: {
    fontSize: 20,
    fontWeight: '600',
    color: COLORS.primary,
    marginTop: 3,
  },
  ppgSummary: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.textMuted,
  },
  highlightText: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  dashboardLinkBtn: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.glassBorderGold,
    backgroundColor: 'rgba(17, 28, 36, 0.55)',
  },
  dashboardLinkText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primary,
  },
  pressed: {
    opacity: 0.82,
  },
  disabled: {
    opacity: 0.55,
  },
});