export const COLORS = {
  // Core Brand Tokens
  background: '#111C24',          // Deep Twilight Blue
  backgroundElevated: '#172530',  // Subtle elevated surface
  primary: '#EED8C5',             // Luminous Champagne Gold
  secondary: '#C29F84',           // Warm Sand / Rose Gold
  textPrimary: '#F9F6F0',         // Soft Alabaster White
  textMuted: 'rgba(249, 246, 240, 0.65)',
  textSubtle: 'rgba(194, 159, 132, 0.75)',

  // Glassmorphism Surfaces
  glassBg: 'rgba(255, 255, 255, 0.035)',
  glassHighlight: 'rgba(238, 216, 197, 0.07)',
  glassBorder: 'rgba(255, 255, 255, 0.09)',
  glassBorderGold: 'rgba(238, 216, 197, 0.32)',

  // Semantic Status Tokens (Muted to match luxury palette)
  optimal: '#6EE7B7',
  warning: '#EED8C5',
  vulnerable: '#E07A5F',

  // Biological Seasons
  seasonWinter: '#C29F84',
  seasonSpring: '#EED8C5',
  seasonSummer: '#F9F6F0',
  seasonAutumn: '#4A5D66',
} as const;

export const SPACING = {
  xs: 6,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 28,
} as const;

export const RADIUS = {
  sm: 12,
  md: 18,
  lg: 24,
  pill: 999,
} as const;

export type BiologicalSeasonKey = 'winter' | 'spring' | 'summer' | 'autumn';

export interface BiologicalSeasonInfo {
  key: BiologicalSeasonKey;
  name: string;
  phase: string;
  dayRange: string;
  accentColor: string;
  hormoneMultiplier: number;
  skinContext: string;
  nudge: string;
}

export const BIOLOGICAL_SEASONS: Record<BiologicalSeasonKey, BiologicalSeasonInfo> = {
  winter: {
    key: 'winter',
    name: 'Inner Winter',
    phase: 'Menstrual Phase',
    dayRange: 'Days 1–5',
    accentColor: COLORS.seasonWinter,
    hormoneMultiplier: 0.85,
    skinContext: 'Hormones at baseline. Overnight cellular barrier repair is paramount.',
    nudge: 'Prioritize deep rest and gentle moisture sealing tonight to protect cellular repair.',
  },
  spring: {
    key: 'spring',
    name: 'Inner Spring',
    phase: 'Follicular Phase',
    dayRange: 'Days 6–11',
    accentColor: COLORS.seasonSpring,
    hormoneMultiplier: 1.0,
    skinContext: 'Rising estrogen boosts natural collagen synthesis and stress resilience.',
    nudge: 'Your biological stress resilience is climbing—ideal window for high-output work.',
  },
  summer: {
    key: 'summer',
    name: 'Inner Summer',
    phase: 'Ovulatory Phase',
    dayRange: 'Days 12–19',
    accentColor: COLORS.seasonSummer,
    hormoneMultiplier: 1.0,
    skinContext: 'Peak estrogen maximizes natural skin luminosity and barrier clarity.',
    nudge: 'Schedule high-stakes presentations while your natural glow and confidence peak.',
  },
  autumn: {
    key: 'autumn',
    name: 'Inner Autumn',
    phase: 'Luteal Phase',
    dayRange: 'Days 20–28',
    accentColor: COLORS.seasonAutumn,
    hormoneMultiplier: 0.85,
    skinContext: 'Progesterone dominates, heightening cortisol sensitivity and sebum reactivity.',
    nudge: 'Hormonal sensitivity detected. Stick to low-friction cleansing and deep focused work.',
  },
};

export function resolveBiologicalSeason(cycleDay: number): BiologicalSeasonInfo {
  const normalizedDay = Math.max(1, cycleDay);
  if (normalizedDay <= 5) return BIOLOGICAL_SEASONS.winter;
  if (normalizedDay <= 11) return BIOLOGICAL_SEASONS.spring;
  if (normalizedDay <= 19) return BIOLOGICAL_SEASONS.summer;
  return BIOLOGICAL_SEASONS.autumn;
}