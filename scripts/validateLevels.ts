import { CAMPAIGN_LEVELS } from '../src/levels/campaign';
import { validateCampaign } from '../src/levels/validator';
import { simulateLevelWithInput } from '../src/physics/simulator';
import { LevelConfig } from '../src/types/game';

function findBestAngleAndPressure(level: LevelConfig): {
  angleDeg: number;
  pressure: number;
  startTimeSec: number;
  bullseye: boolean;
} | null {
  const isReverseFacing = level.playerPos.x > level.target.x;
  const angleMin = isReverseFacing ? 95 : -10;
  const angleMax = isReverseFacing ? 170 : 84;
  const phases = [0, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8, 2.2, 2.6, 3.0];

  let fallbackHit: { angleDeg: number; pressure: number; startTimeSec: number; bullseye: boolean } | null = null;

  for (let angle = angleMin; angle <= angleMax; angle += 1) {
    for (let pressure = 15; pressure <= 100; pressure += 1) {
      if (level.parPressureMax && pressure > level.parPressureMax) continue;
      for (const t of phases) {
        const res = simulateLevelWithInput(level, angle, pressure, t);
        if (res.hitTarget) {
          if (res.hitBullseye) {
            return { angleDeg: angle, pressure, startTimeSec: t, bullseye: true };
          }
          if (!fallbackHit) {
            fallbackHit = { angleDeg: angle, pressure, startTimeSec: t, bullseye: false };
          }
        }
      }
    }
  }
  return fallbackHit;
}

const report = validateCampaign(CAMPAIGN_LEVELS);
if (report.valid) {
  console.log(`ALL ${CAMPAIGN_LEVELS.length} LEVELS VALIDATED SUCCESSFULLY!`);
  process.exit(0);
} else {
  console.log(`Found ${report.issues.length} validation issues:`);
  for (const issue of report.issues) {
    const lvl = CAMPAIGN_LEVELS.find((l) => l.id === issue.levelId);
    let suggestion = '';
    if (lvl && issue.message.includes('verifiedSolution')) {
      const best = findBestAngleAndPressure(lvl);
      suggestion = best
        ? ` -> SUGGESTED SOLUTION: { angleDeg: ${best.angleDeg}, pressure: ${best.pressure} } (t=${best.startTimeSec}, bullseye=${best.bullseye})`
        : ' -> NO SOLUTION FOUND IN SWEEP! Check geometry/obstacles!';
    }
    console.log(`[Level ${issue.levelId}] (${issue.severity}) ${issue.message}${suggestion}`);
  }
  process.exit(1);
}
