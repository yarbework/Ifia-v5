import React, { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { COLORS } from '../theme/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface RadianceRingProps {
  score: number;       // 0 to 100
  size?: number;
  strokeWidth?: number;
  subtitle?: string;
}

export const RadianceRing: React.FC<RadianceRingProps> = ({
  score,
  size = 216,
  strokeWidth = 14,
  subtitle = 'RADIANCE & VITALITY',
}) => {
  const clampedScore = Math.max(0, Math.min(100, score));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const [animatedProgress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(animatedProgress, {
      toValue: clampedScore,
      duration: 950,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [clampedScore, animatedProgress]);

  const strokeDashoffset = animatedProgress.interpolate({
    inputRange: [0, 100],
    outputRange: [circumference, 0],
  });

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      {/* Subtle Ambient Halo */}
      <View
        style={[
          styles.halo,
          {
            width: size * 0.82,
            height: size * 0.82,
            borderRadius: (size * 0.82) / 2,
          },
        ]}
      />

      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id="radianceGold" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={COLORS.primary} />
            <Stop offset="100%" stopColor={COLORS.secondary} />
          </LinearGradient>
        </Defs>

        {/* Background Track */}
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="rgba(238, 216, 197, 0.12)"
          strokeWidth={strokeWidth}
          fill="none"
        />

        {/* Animated Champagne Gold Arc */}
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="url(#radianceGold)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={strokeDashoffset}
          rotation="-90"
          origin={`${size / 2}, ${size / 2}`}
        />
      </Svg>

      {/* Center Readout */}
      <View style={styles.centerContent}>
        <Text style={styles.scoreText}>
          {clampedScore}
          <Text style={styles.percentSymbol}>%</Text>
        </Text>
        <Text style={styles.labelText}>{subtitle}</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    backgroundColor: 'rgba(238, 216, 197, 0.045)',
  },
  centerContent: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreText: {
    fontSize: 48,
    fontWeight: '300',
    color: COLORS.primary,
    letterSpacing: -1,
  },
  percentSymbol: {
    fontSize: 22,
    fontWeight: '400',
    color: COLORS.secondary,
  },
  labelText: {
    marginTop: 4,
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.8,
    color: COLORS.textMuted,
  },
});