import { GameSettings } from '../types/game';

export type ResolvedQualityTier = 'low' | 'medium' | 'high';

export interface GraphicsProfile {
  tier: ResolvedQualityTier;
  skyBands: number;
  starCount: number;
  windStreaks: number;
  maxDroplets: number;
  maxSplashes: number;
  confettiCount: number;
  targetFps: number;
  antialias: boolean;
  roundPixels: boolean;
}

export function detectLowEndHardware(): boolean {
  if (typeof navigator === 'undefined') return false;
  const cores = navigator.hardwareConcurrency ?? 8;
  const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 8;
  return cores <= 4 || mem <= 4;
}

export function resolveQualityTier(settings?: GameSettings | null): ResolvedQualityTier {
  const pref = settings?.graphicsQuality ?? 'auto';
  if (pref !== 'auto') return pref;
  return detectLowEndHardware() ? 'low' : 'high';
}

export function resolveGraphicsProfile(settings?: GameSettings | null): GraphicsProfile {
  const tier = resolveQualityTier(settings);
  const reducedMotion = Boolean(settings?.reducedMotion);

  if (tier === 'low') {
    return {
      tier,
      skyBands: 8,
      starCount: 24,
      windStreaks: 4,
      maxDroplets: 36,
      maxSplashes: 28,
      confettiCount: 16,
      targetFps: 45,
      antialias: false,
      roundPixels: true,
    };
  }

  if (tier === 'medium') {
    return {
      tier,
      skyBands: 12,
      starCount: 44,
      windStreaks: 6,
      maxDroplets: 46,
      maxSplashes: 50,
      confettiCount: 24,
      targetFps: 60,
      antialias: true,
      roundPixels: true,
    };
  }

  // High-end default: full quality with zero compromise
  return {
    tier,
    skyBands: 18,
    starCount: 64,
    windStreaks: 8,
    maxDroplets: reducedMotion ? 44 : 60,
    maxSplashes: 80,
    confettiCount: 36,
    targetFps: 60,
    antialias: true,
    roundPixels: false,
  };
}

export function resolveResolutionScale(settings?: GameSettings | null): number {
  const pref = settings?.resolutionScale ?? 'auto';
  if (pref !== 'auto') {
    return pref;
  }
  if (detectLowEndHardware()) {
    return 1;
  }
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  // Crisp native/HiDPI rendering up to 2x on high-end displays, at least 1x on standard desktops
  return Math.min(2, Math.max(1, dpr >= 1.5 ? Math.round(dpr * 2) / 2 : 1));
}
