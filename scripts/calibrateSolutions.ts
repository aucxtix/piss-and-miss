import fs from 'node:fs';
import path from 'node:path';
import { CAMPAIGN_LEVELS } from '../src/levels/campaign';
import { simulateLevelWithInput } from '../src/physics/simulator';
import { LevelConfig } from '../src/types/game';

function findNaturalSolution(level: LevelConfig): { angleDeg: number; pressure: number } {
  const isReverseFacing = level.playerPos.x > level.target.x;
  const isReverseGrav = level.physics.gravity < 0;

  const angleMin = isReverseFacing ? 105 : isReverseGrav ? 4 : 18;
  const angleMax = isReverseFacing ? 160 : isReverseGrav ? 35 : 68;
  const phases = [0, 0.4, 0.8, 1.2, 1.8, 2.5];

  let best: { angleDeg: number; pressure: number; score: number } | null = null;

  for (let angle = angleMin; angle <= angleMax; angle += 1) {
    for (let pressure = 20; pressure <= 92; pressure += 1) {
      if (level.parPressureMax && pressure > level.parPressureMax) continue;
      for (const t of phases) {
        const res = simulateLevelWithInput(level, angle, pressure, t);
        if (res.hitTarget) {
          const idealAngle = isReverseFacing ? 132 : isReverseGrav ? 14 : 45;
          const idealPressure = 58;
          const penalty =
            Math.abs(angle - idealAngle) * 1.2 +
            Math.abs(pressure - idealPressure) * 0.8 +
            (res.hitBullseye ? 0 : 100) +
            (res.ringsPassed.length > 0 ? -30 : 0);
          if (!best || penalty < best.score) {
            best = { angleDeg: angle, pressure, score: penalty };
          }
        }
      }
    }
  }

  if (best) return { angleDeg: best.angleDeg, pressure: best.pressure };

  // Wider fallback
  for (let angle = -15; angle <= 170; angle += 1) {
    for (let pressure = 15; pressure <= 100; pressure += 1) {
      for (const t of phases) {
        if (simulateLevelWithInput(level, angle, pressure, t).hitTarget) {
          return { angleDeg: angle, pressure };
        }
      }
    }
  }

  throw new Error(`No solution found for level ${level.id}`);
}

const solutions = new Map<number, { angleDeg: number; pressure: number }>();
for (const lvl of CAMPAIGN_LEVELS) {
  solutions.set(lvl.id, findNaturalSolution(lvl));
}

function patchFile(filePath: string) {
  let src = fs.readFileSync(filePath, 'utf8');
  // Match each level block by `id: N,` and its `verifiedSolution: { angleDeg: X, pressure: Y }`
  src = src.replace(
    /id:\s*(\d+),[\s\S]*?verifiedSolution:\s*\{\s*angleDeg:\s*-?\d+,\s*pressure:\s*\d+\s*\}/g,
    (match: string, idStr: string) => {
      const id = Number(idStr);
      const sol = solutions.get(id);
      if (!sol) return match;
      return match.replace(
        /verifiedSolution:\s*\{\s*angleDeg:\s*-?\d+,\s*pressure:\s*\d+\s*\}/,
        `verifiedSolution: { angleDeg: ${sol.angleDeg}, pressure: ${sol.pressure} }`
      );
    }
  );
  fs.writeFileSync(filePath, src, 'utf8');
}

patchFile(path.resolve('src/levels/worldData1to5.ts'));
patchFile(path.resolve('src/levels/worldData6to10.ts'));
console.log('Calibrated verifiedSolution for all 100 levels.');
