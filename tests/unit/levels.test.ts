import { describe, expect, it } from 'vitest';
import { CAMPAIGN_LEVELS } from '../../src/levels/campaign';
import { validateCampaign } from '../../src/levels/validator';
import { WORLD_LIST } from '../../src/levels/worlds';
import { simulateLevelWithInput } from '../../src/physics/simulator';

describe('100-Level Campaign Validation & Solvability', () => {
  it('contains exactly 100 unique levels spanning Worlds 1..10 with 10 levels each', () => {
    expect(CAMPAIGN_LEVELS.length).toBe(100);
    expect(WORLD_LIST.length).toBe(10);

    for (let w = 1; w <= 10; w++) {
      const worldLevels = CAMPAIGN_LEVELS.filter((l) => l.worldId === w);
      expect(worldLevels.length).toBe(10);
    }

    const titles = new Set(CAMPAIGN_LEVELS.map((l) => l.title));
    expect(titles.size).toBe(100);
  });

  it('passes structural, clearance, and solvability checks for all 100 levels', () => {
    const report = validateCampaign(CAMPAIGN_LEVELS);
    if (!report.valid) {
      console.error(report.issues.slice(0, 15));
    }
    expect(report.valid).toBe(true);
    expect(report.issues.filter((i) => i.severity === 'error')).toHaveLength(0);
  });

  it('verifies Level 100 Final Boss is solvable and has boss mechanics', () => {
    const boss = CAMPAIGN_LEVELS[99];
    expect(boss.id).toBe(100);
    expect(boss.obstacles.length).toBeGreaterThanOrEqual(4);
    expect(boss.airflowZones.length).toBeGreaterThanOrEqual(1);
    expect(boss.secretTarget).toBeDefined();

    const solved = [0, 0.4, 0.8, 1.2, 1.8, 2.5].some(
      (t) =>
        simulateLevelWithInput(
          boss,
          boss.verifiedSolution.angleDeg,
          boss.verifiedSolution.pressure,
          t
        ).hitTarget
    );
    expect(solved).toBe(true);
  });
});
