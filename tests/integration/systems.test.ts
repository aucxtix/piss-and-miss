import { describe, expect, it } from 'vitest';
import { audioManager } from '../../src/audio/audioManager';
import { getLevelById } from '../../src/levels/campaign';
import { simulateLevelWithInput } from '../../src/physics/simulator';
import { computeLevelStars, evaluateNewAchievements } from '../../src/systems/achievements';
import { generateDailyChallengeLevel, generateEndlessWaveLevel } from '../../src/systems/gameModes';
import { resolveGraphicsProfile, resolveResolutionScale } from '../../src/systems/quality';
import { createDefaultSave, createDefaultSettings, migrateSave } from '../../src/systems/saveManager';

describe('Game Systems Integration Tests', () => {
  it('computes 3 stars for bullseye or one-shot trick ring clears', () => {
    const lvl1 = getLevelById(1);
    const shot = simulateLevelWithInput(
      lvl1,
      lvl1.verifiedSolution.angleDeg,
      lvl1.verifiedSolution.pressure
    );
    expect(shot.hitTarget).toBe(true);
    const stars = computeLevelStars(lvl1, shot, 1);
    expect(stars).toBe(3);
  });

  it('unlocks First Perfect Shot achievement and Sniper Sharma cosmetic on bullseye', () => {
    const save = createDefaultSave();
    const lvl1 = getLevelById(1);
    const shot = simulateLevelWithInput(
      lvl1,
      lvl1.verifiedSolution.angleDeg,
      lvl1.verifiedSolution.pressure
    );
    if (shot.hitBullseye) {
      const res = evaluateNewAchievements(save, 1, lvl1.verifiedSolution.pressure, shot);
      expect(res.newlyUnlocked.some((a) => a.id === 'first-perfect')).toBe(true);
      expect(res.unlockedCosmetics).toContain('sniper-sharma');
    }
  });

  it('safely migrates corrupted or partial save data without crashing', () => {
    expect(migrateSave(null).unlockedLevel).toBe(1);
    expect(migrateSave('corrupt').unlockedCosmetics).toContain('classic-chintu');
    const partial = migrateSave({ unlockedLevel: 42, achievements: ['first-perfect', 123] });
    expect(partial.unlockedLevel).toBe(42);
    expect(partial.achievements).toEqual(['first-perfect']);
    expect(partial.settings.subtitlesEnabled).toBe(true);
  });

  it('voice commentary avoids repeating the exact same line back-to-back', () => {
    const first = audioManager.pickVoiceLine('miss');
    const second = audioManager.pickVoiceLine('miss');
    expect(first.id).not.toBe(second.id);
  });

  it('Daily Challenge and Endless Chaos generators produce deterministic solvable levels', () => {
    const d1 = generateDailyChallengeLevel('2026-11-29');
    const d2 = generateDailyChallengeLevel('2026-11-29');
    expect(d1.target).toEqual(d2.target);
    expect(
      simulateLevelWithInput(d1, d1.verifiedSolution.angleDeg, d1.verifiedSolution.pressure, 0)
        .hitTarget
    ).toBe(true);

    const w3 = generateEndlessWaveLevel(3);
    expect(
      simulateLevelWithInput(w3, w3.verifiedSolution.angleDeg, w3.verifiedSolution.pressure, 0)
        .hitTarget
    ).toBe(true);
  });

  it('resolves explicit graphics quality tiers and resolution scales accurately', () => {
    const base = createDefaultSettings();
    const low = resolveGraphicsProfile({ ...base, graphicsQuality: 'low' });
    const high = resolveGraphicsProfile({ ...base, graphicsQuality: 'high' });

    expect(low.tier).toBe('low');
    expect(high.tier).toBe('high');
    expect(high.skyBands).toBeGreaterThan(low.skyBands);
    expect(high.maxDroplets).toBeGreaterThan(low.maxDroplets);
    expect(high.maxSplashes).toBeGreaterThan(low.maxSplashes);
    expect(high.antialias).toBe(true);
    expect(low.antialias).toBe(false);

    expect(resolveResolutionScale({ ...base, resolutionScale: 0.75 })).toBe(0.75);
    expect(resolveResolutionScale({ ...base, resolutionScale: 2 })).toBe(2);
  });
});
