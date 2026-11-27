import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
  CheckCircle2,
  Clock,
  Crown,
  ExternalLink,
  ImagePlus,
  Package,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  XCircle,
} from 'lucide-react-native';

import { fetchRemoteEntitlement } from '../api/cloudSync';
import { PaymentMethod, submitPaymentReceipt } from '../api/payments';
import { GlassCard } from '../components/GlassCard';
import {
  computeBarrierRisk,
  PaymentVerificationStatus,
  useHealthStore,
} from '../store/useHealthStore';
import { COLORS, RADIUS, resolveBiologicalSeason, SPACING } from '../theme/theme';

type ReplenishCadence = 'single' | '60d' | '90d';

interface SkincareKit {
  id: string;
  tag: string;
  name: string;
  subtitle: string;
  basePriceUsd: number;
  recommendedWhen: 'optimal' | 'vulnerable';
  highlights: string[];
  checkoutUrl: string;
}

// Replace checkoutUrl values with your live Shopify / Stripe / web storefront URLs
const SKINCARE_KITS: SkincareKit[] = [
  {
    id: 'recovery-booster',
    tag: 'BARRIER RECOVERY · TARGETED',
    name: 'Targeted Recovery Booster Serum',
    subtitle: '3-Step Essential Kit + Ceramide & Niacinamide Cortisol Shield',
    basePriceUsd: 48,
    recommendedWhen: 'vulnerable',
    highlights: [
      'Formulated for cortisol-triggered barrier dehydration',
      'Balances sebum reactivity during Inner Autumn',
      'Ships across Addis Ababa & major regional hubs',
    ],
    checkoutUrl: 'https://ifia.store/checkout/recovery-booster',
  },
  {
    id: 'essential-3-step',
    tag: 'FOUNDATION · MINIMALIST',
    name: '3-Step Essential Barrier Kit',
    subtitle: 'Gentle Cleanser · Barrier Hydrator · Sheer Mineral SPF',
    basePriceUsd: 32,
    recommendedWhen: 'optimal',
    highlights: [
      'Low-friction daily routine for balanced biological cycles',
      'Zero unnecessary actives when your barrier is optimal',
      'Keeps monthly skincare spend lean and predictable',
    ],
    checkoutUrl: 'https://ifia.store/checkout/essential-kit',
  },
];

// Replace account numbers with your live business Telebirr & CBE details before production release
const PAYMENT_ACCOUNTS: Record<
  PaymentMethod,
  { label: string; account: string; holder: string }
> = {
  telebirr: {
    label: 'Telebirr',
    account: '+251 9XX XXX XXX',
    holder: 'Ifia Wellness Ethiopia',
  },
  cbe: {
    label: 'CBE Mobile',
    account: '1000XXXXXXXXX',
    holder: 'Ifia Wellness PLC',
  },
};

export const StoreScreen: React.FC = () => {
  const userName = useHealthStore((s) => s.userName);
  const isPremium = useHealthStore((s) => s.isPremium);
  const paymentStatus = useHealthStore((s) => s.paymentStatus);
  const cycleDay = useHealthStore((s) => s.cycleDay);
  const rolling30Day = useHealthStore((s) => s.rolling30Day);
  const setPaymentStatus = useHealthStore((s) => s.setPaymentStatus);

  // Storefront state
  const [cadence, setCadence] = useState<ReplenishCadence>('60d');
  const [checkoutNotice, setCheckoutNotice] = useState<string | null>(null);

  // Manual receipt upload & live verification state
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('telebirr');
  const [transactionRef, setTransactionRef] = useState('');
  const [receiptUri, setReceiptUri] = useState<string | null>(null);
  const [receiptBase64, setReceiptBase64] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [uploadFeedback, setUploadFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const barrierEval = computeBarrierRisk(rolling30Day);
  const season = resolveBiologicalSeason(cycleDay);
  const isVulnerable = barrierEval.status === 'vulnerable';
  const statusColor = isVulnerable ? COLORS.vulnerable : COLORS.optimal;

  // Sort kits so the contextually recommended product always renders first
  const orderedKits = [...SKINCARE_KITS].sort((a, b) => {
    const aMatch = a.recommendedWhen === barrierEval.status ? 0 : 1;
    const bMatch = b.recommendedWhen === barrierEval.status ? 0 : 1;
    return aMatch - bMatch;
  });

  const formatKitPrice = (basePrice: number) => {
    const discountRate = isPremium ? 0.15 : cadence !== 'single' ? 0.1 : 0;
    const finalPrice = Math.round(basePrice * (1 - discountRate));
    return { finalPrice, discountPct: Math.round(discountRate * 100) };
  };

  const handleOpenExternalCheckout = async (kit: SkincareKit) => {
    setCheckoutNotice(null);
    const url = `${kit.checkoutUrl}?cadence=${cadence}&member=${
      isPremium ? 'premium' : 'standard'
    }`;
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        setCheckoutNotice(`Checkout link ready: ${url}`);
      }
    } catch {
      setCheckoutNotice(
        'Could not open browser. Verify your storefront URL in StoreScreen.tsx.'
      );
    }
  };

  const handlePickReceipt = async () => {
    setUploadFeedback(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setUploadFeedback({
        ok: false,
        text: 'Gallery permission is required to attach your Telebirr or CBE receipt.',
      });
      return;
    }

    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 0.72,
      base64: true,
    });

    if (!picked.canceled && picked.assets.length > 0) {
      const asset = picked.assets[0];
      setReceiptUri(asset.uri);
      setReceiptBase64(asset.base64 ?? null);
    }
  };

  const handleSubmitReceipt = async () => {
    if (!receiptUri) {
      setUploadFeedback({
        ok: false,
        text: 'Select your payment confirmation screenshot before submitting.',
      });
      return;
    }

    setIsSubmitting(true);
    setUploadFeedback(null);

    const result = await submitPaymentReceipt({
      imageUri: receiptUri,
      base64: receiptBase64,
      paymentMethod,
      transactionRef,
      amountLabel: '$3.00 / mo',
      userLabel: userName,
    });

    setIsSubmitting(false);
    setUploadFeedback({ ok: result.success, text: result.message });

    if (result.success) {
      setPaymentStatus('pending');
      setTransactionRef('');
      setReceiptUri(null);
      setReceiptBase64(null);
    }
  };

  const handleRefreshEntitlement = async () => {
    setIsCheckingStatus(true);
    setUploadFeedback(null);

    const remote = await fetchRemoteEntitlement();
    setIsCheckingStatus(false);

    if (!remote.synced) {
      setUploadFeedback({
        ok: false,
        text: 'Could not reach Supabase. Check your internet connection or .env keys.',
      });
      return;
    }

    setPaymentStatus(remote.paymentStatus);
    setUploadFeedback({
      ok: remote.isPremium || remote.paymentStatus === 'pending',
      text: remote.isPremium
        ? 'Ifia Premium is now active on your account.'
        : remote.paymentStatus === 'pending'
        ? 'Your receipt is still in review. Check back shortly.'
        : remote.paymentStatus === 'rejected'
        ? 'Previous receipt was declined. Please upload a clearer transfer screenshot.'
        : 'No verified subscription found yet.',
    });
  };

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {/* 1. Dynamic 30-Day Barrier Recommendation Banner */}
      <GlassCard variant="highlighted" style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.inlineRow}>
            {isVulnerable ? (
              <ShieldAlert size={17} color={statusColor} />
            ) : (
              <ShieldCheck size={17} color={statusColor} />
            )}
            <Text style={[styles.eyebrow, { color: statusColor }]}>
              MONTHLY BARRIER STATUS · {isVulnerable ? 'VULNERABLE' : 'OPTIMAL'}
            </Text>
          </View>
          <View style={styles.riskChip}>
            <Text style={styles.riskChipText}>Risk {barrierEval.riskScore}%</Text>
          </View>
        </View>

        <Text style={styles.bannerTitle}>{barrierEval.recommendedKit}</Text>
        <Text style={styles.bodyText}>{barrierEval.message}</Text>

        {season.key === 'autumn' && (
          <View style={styles.autumnStrip}>
            <Sparkles size={14} color={COLORS.primary} />
            <Text style={styles.autumnText}>
              Inner Autumn (Day {cycleDay}) active — barrier-calming formulas prioritized.
            </Text>
          </View>
        )}
      </GlassCard>

      {/* 2. Replenishment Cadence Toggle */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>CURATED PHYSICAL KITS</Text>
        <Text style={styles.sectionSub}>
          {isPremium ? '15% Premium Savings Applied' : 'Auto-Replenish Saves 10%'}
        </Text>
      </View>

      <View style={styles.cadenceBar}>
        {(
          [
            { key: 'single', label: 'Single Order' },
            { key: '60d', label: '60-Day Refill' },
            { key: '90d', label: '90-Day Refill' },
          ] as const
        ).map((item) => {
          const active = cadence === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => setCadence(item.key)}
              style={[styles.cadenceBtn, active && styles.cadenceBtnActive]}
            >
              <Text style={[styles.cadenceText, active && styles.cadenceTextActive]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* 3. Physical Skincare Product Cards */}
      {orderedKits.map((kit, index) => {
        const isRecommended = index === 0;
        const { finalPrice, discountPct } = formatKitPrice(kit.basePriceUsd);

        return (
          <GlassCard
            key={kit.id}
            variant={isRecommended ? 'highlighted' : 'default'}
            style={styles.card}
          >
            <View style={styles.rowBetween}>
              <Text style={styles.eyebrow}>{kit.tag}</Text>
              {isRecommended && (
                <View style={styles.recBadge}>
                  <Text style={styles.recBadgeText}>MATCHED TO YOU</Text>
                </View>
              )}
            </View>

            <View style={styles.productRow}>
              <View style={styles.bottleVisual}>
                <Package size={26} color={COLORS.primary} strokeWidth={1.6} />
              </View>
              <View style={styles.productInfo}>
                <Text style={styles.productName}>{kit.name}</Text>
                <Text style={styles.productSub}>{kit.subtitle}</Text>
              </View>
            </View>

            <View style={styles.highlightsList}>
              {kit.highlights.map((line) => (
                <View key={line} style={styles.highlightItem}>
                  <View style={styles.bulletDot} />
                  <Text style={styles.highlightText}>{line}</Text>
                </View>
              ))}
            </View>

            <View style={styles.priceRow}>
              <View>
                <Text style={styles.priceValue}>
                  ${finalPrice}
                  {discountPct > 0 && (
                    <Text style={styles.strikePrice}> ${kit.basePriceUsd}</Text>
                  )}
                </Text>
                <Text style={styles.priceMeta}>
                  {cadence === 'single'
                    ? 'One-time physical dispatch'
                    : `Auto-replenish every ${cadence === '60d' ? '60' : '90'} days`}
                </Text>
              </View>

              {discountPct > 0 && (
                <View style={styles.discountPill}>
                  <Text style={styles.discountPillText}>SAVE {discountPct}%</Text>
                </View>
              )}
            </View>

            <Pressable
              onPress={() => handleOpenExternalCheckout(kit)}
              style={({ pressed }) => [
                isRecommended ? styles.primaryBtn : styles.secondaryBtn,
                pressed && styles.pressed,
              ]}
            >
              <Text style={isRecommended ? styles.primaryBtnText : styles.secondaryBtnText}>
                Order Physical Kit
              </Text>
              <ExternalLink
                size={15}
                color={isRecommended ? COLORS.background : COLORS.primary}
              />
            </Pressable>
          </GlassCard>
        );
      })}

      {checkoutNotice && (
        <View style={styles.noticeBox}>
          <Text style={styles.noticeText}>{checkoutNotice}</Text>
        </View>
      )}

      {/* 4. Digital Premium Subscription ($3/mo) & Manual Receipt Verification */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>IFIA PREMIUM · $3.00 / MO</Text>
        <Text style={styles.sectionSub}>Telebirr & CBE Verification</Text>
      </View>

      <GlassCard variant="highlighted" style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.inlineRow}>
            <Crown size={18} color={COLORS.primary} />
            <Text style={styles.cardTitle}>Executive Membership</Text>
          </View>
          <StatusBadge status={paymentStatus} isPremium={isPremium} />
        </View>

        <Text style={styles.bodyText}>
          Unlock continuous Dual Bio-Scan surface tracking, full 30-day barrier forecasting, and 15%
          off every skincare replenishment kit.
        </Text>

        {/* Payment Method Selector */}
        <View style={styles.methodRow}>
          {(['telebirr', 'cbe'] as const).map((method) => {
            const active = paymentMethod === method;
            return (
              <Pressable
                key={method}
                onPress={() => setPaymentMethod(method)}
                style={[styles.methodChip, active && styles.methodChipActive]}
              >
                <Text style={[styles.methodText, active && styles.methodTextActive]}>
                  {PAYMENT_ACCOUNTS[method].label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Transfer Instructions */}
        <View style={styles.accountBox}>
          <Text style={styles.accountLabel}>
            TRANSFER TO ({PAYMENT_ACCOUNTS[paymentMethod].label.toUpperCase()})
          </Text>
          <Text style={styles.accountNumber}>{PAYMENT_ACCOUNTS[paymentMethod].account}</Text>
          <Text style={styles.accountHolder}>
            Account Name: {PAYMENT_ACCOUNTS[paymentMethod].holder} · Monthly Fee: $3.00 (ETB
            equivalent)
          </Text>
        </View>

        {/* Transaction Reference Input */}
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>TRANSACTION REFERENCE / RECEIPT ID</Text>
          <TextInput
            value={transactionRef}
            onChangeText={setTransactionRef}
            placeholder="e.g. FT26331A9K2P"
            placeholderTextColor="rgba(249, 246, 240, 0.35)"
            autoCapitalize="characters"
            autoCorrect={false}
            style={styles.textInput}
          />
        </View>

        {/* Dashed Metallic Gold Receipt Dropzone */}
        <Pressable
          onPress={handlePickReceipt}
          style={({ pressed }) => [styles.dropzone, pressed && styles.pressed]}
        >
          {receiptUri ? (
            <View style={styles.previewWrap}>
              <Image source={{ uri: receiptUri }} style={styles.receiptPreview} />
              <View style={styles.changeReceiptOverlay}>
                <RefreshCw size={13} color={COLORS.primary} />
                <Text style={styles.changeReceiptText}>Tap to replace screenshot</Text>
              </View>
            </View>
          ) : (
            <View style={styles.dropzoneEmpty}>
              <ImagePlus size={26} color={COLORS.primary} strokeWidth={1.6} />
              <Text style={styles.dropzoneTitle}>Attach Payment Screenshot</Text>
              <Text style={styles.dropzoneSub}>
                Upload your Telebirr or CBE transfer confirmation image
              </Text>
            </View>
          )}
        </Pressable>

        {uploadFeedback && (
          <View
            style={[
              styles.feedbackBox,
              {
                borderColor: uploadFeedback.ok
                  ? 'rgba(110, 231, 183, 0.45)'
                  : 'rgba(224, 122, 95, 0.5)',
              },
            ]}
          >
            <Text style={styles.feedbackText}>{uploadFeedback.text}</Text>
          </View>
        )}

        <Pressable
          onPress={handleSubmitReceipt}
          disabled={isSubmitting || isCheckingStatus}
          style={({ pressed }) => [
            styles.primaryBtn,
            pressed && styles.pressed,
            (isSubmitting || isCheckingStatus) && styles.disabled,
          ]}
        >
          {isSubmitting ? (
            <ActivityIndicator size="small" color={COLORS.background} />
          ) : (
            <>
              <UploadCloud size={16} color={COLORS.background} strokeWidth={2.3} />
              <Text style={styles.primaryBtnText}>Submit Receipt for Verification</Text>
            </>
          )}
        </Pressable>

        <Pressable
          onPress={handleRefreshEntitlement}
          disabled={isCheckingStatus || isSubmitting}
          style={({ pressed }) => [
            styles.secondaryBtn,
            pressed && styles.pressed,
            (isCheckingStatus || isSubmitting) && styles.disabled,
          ]}
        >
          {isCheckingStatus ? (
            <ActivityIndicator size="small" color={COLORS.primary} />
          ) : (
            <>
              <RefreshCw size={15} color={COLORS.primary} />
              <Text style={styles.secondaryBtnText}>Check Approval Status</Text>
            </>
          )}
        </Pressable>
      </GlassCard>
    </ScrollView>
  );
};

// ============================================================================
// STATUS BADGE SUB-COMPONENT
// ============================================================================

const StatusBadge: React.FC<{
  status: PaymentVerificationStatus;
  isPremium: boolean;
}> = ({ status, isPremium }) => {
  if (isPremium || status === 'approved') {
    return (
      <View style={[styles.statusPill, styles.statusApproved]}>
        <CheckCircle2 size={12} color={COLORS.optimal} />
        <Text style={[styles.statusText, { color: COLORS.optimal }]}>ACTIVE</Text>
      </View>
    );
  }
  if (status === 'pending') {
    return (
      <View style={[styles.statusPill, styles.statusPending]}>
        <Clock size={12} color={COLORS.primary} />
        <Text style={[styles.statusText, { color: COLORS.primary }]}>IN REVIEW</Text>
      </View>
    );
  }
  if (status === 'rejected') {
    return (
      <View style={[styles.statusPill, styles.statusRejected]}>
        <XCircle size={12} color={COLORS.vulnerable} />
        <Text style={[styles.statusText, { color: COLORS.vulnerable }]}>RETRY</Text>
      </View>
    );
  }
  return (
    <View style={styles.statusPill}>
      <Text style={[styles.statusText, { color: COLORS.secondary }]}>FREE</Text>
    </View>
  );
};

// ============================================================================
// STYLES
// ============================================================================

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
  card: {
    gap: SPACING.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  eyebrow: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: COLORS.secondary,
  },
  riskChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(17, 28, 36, 0.72)',
    borderWidth: 1,
    borderColor: COLORS.glassBorderGold,
  },
  riskChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  bannerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.primary,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: COLORS.primary,
  },
  bodyText: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textMuted,
  },
  autumnStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: SPACING.sm,
    borderRadius: RADIUS.sm,
    backgroundColor: 'rgba(238, 216, 197, 0.08)',
    borderLeftWidth: 2,
    borderLeftColor: COLORS.primary,
  },
  autumnText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    marginBottom: -4,
  },
  sectionTitle: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: COLORS.secondary,
  },
  sectionSub: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  cadenceBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.glassBg,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    padding: 4,
    gap: 4,
  },
  cadenceBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
  },
  cadenceBtnActive: {
    backgroundColor: COLORS.primary,
  },
  cadenceText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.secondary,
  },
  cadenceTextActive: {
    color: COLORS.background,
    fontWeight: '700',
  },
  recBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primary,
  },
  recBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: COLORS.background,
  },
  productRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: 2,
  },
  bottleVisual: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(238, 216, 197, 0.1)',
    borderWidth: 1,
    borderColor: COLORS.glassBorderGold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  productInfo: {
    flex: 1,
  },
  productName: {
    fontSize: 16.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  productSub: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.secondary,
    marginTop: 2,
  },
  highlightsList: {
    gap: 6,
    marginTop: 2,
  },
  highlightItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bulletDot: {
    width: 5,
    height: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primary,
  },
  highlightText: {
    flex: 1,
    fontSize: 12.5,
    color: COLORS.textMuted,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.glassBorder,
  },
  priceValue: {
    fontSize: 22,
    fontWeight: '600',
    color: COLORS.primary,
  },
  strikePrice: {
    fontSize: 14,
    color: COLORS.textMuted,
    textDecorationLine: 'line-through',
  },
  priceMeta: {
    fontSize: 11,
    color: COLORS.secondary,
    marginTop: 2,
  },
  discountPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(238, 216, 197, 0.14)',
    borderWidth: 1,
    borderColor: COLORS.glassBorderGold,
  },
  discountPillText: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: COLORS.primary,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.primary,
    marginTop: 4,
  },
  primaryBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.background,
    letterSpacing: 0.3,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.glassBorderGold,
    backgroundColor: COLORS.glassHighlight,
    marginTop: 4,
  },
  secondaryBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.primary,
  },
  noticeBox: {
    padding: SPACING.sm,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.glassBg,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
  },
  noticeText: {
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  methodRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  methodChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    backgroundColor: 'rgba(17, 28, 36, 0.5)',
  },
  methodChipActive: {
    borderColor: COLORS.glassBorderGold,
    backgroundColor: COLORS.glassHighlight,
  },
  methodText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.secondary,
  },
  methodTextActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  accountBox: {
    padding: SPACING.sm,
    borderRadius: RADIUS.sm,
    backgroundColor: 'rgba(17, 28, 36, 0.65)',
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    gap: 3,
  },
  accountLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.3,
    color: COLORS.secondary,
  },
  accountNumber: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.primary,
  },
  accountHolder: {
    fontSize: 11.5,
    color: COLORS.textMuted,
  },
  inputGroup: {
    gap: 6,
  },
  inputLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.3,
    color: COLORS.secondary,
  },
  textInput: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    backgroundColor: 'rgba(17, 28, 36, 0.7)',
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.6,
  },
  dropzone: {
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: COLORS.secondary,
    backgroundColor: 'rgba(238, 216, 197, 0.04)',
    overflow: 'hidden',
  },
  dropzoneEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    paddingHorizontal: SPACING.md,
    gap: 6,
  },
  dropzoneTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.primary,
  },
  dropzoneSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  previewWrap: {
    height: 180,
    width: '100%',
  },
  receiptPreview: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  changeReceiptOverlay: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(17, 28, 36, 0.86)',
    borderWidth: 1,
    borderColor: COLORS.glassBorderGold,
  },
  changeReceiptText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.primary,
  },
  feedbackBox: {
    padding: SPACING.sm,
    borderRadius: RADIUS.sm,
    backgroundColor: 'rgba(17, 28, 36, 0.72)',
    borderWidth: 1,
  },
  feedbackText: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textPrimary,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    backgroundColor: 'rgba(17, 28, 36, 0.65)',
  },
  statusApproved: {
    borderColor: 'rgba(110, 231, 183, 0.5)',
    backgroundColor: 'rgba(110, 231, 183, 0.12)',
  },
  statusPending: {
    borderColor: COLORS.glassBorderGold,
    backgroundColor: COLORS.glassHighlight,
  },
  statusRejected: {
    borderColor: 'rgba(224, 122, 95, 0.55)',
    backgroundColor: 'rgba(224, 122, 95, 0.12)',
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  pressed: {
    opacity: 0.82,
  },
  disabled: {
    opacity: 0.55,
  },
});