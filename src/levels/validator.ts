import { GROUND_Y, WORLD_HEIGHT, WORLD_WIDTH } from '../physics/constants';
import { simulateLevelWithInput } from '../physics/simulator';
import { LevelConfig, ObstacleConfig, TargetConfig, Vec2 } from '../types/game';

export interface LevelValidationIssue {
  levelId: number;
  severity: 'error' | 'warning';
  message: string;
}

export interface LevelValidationReport {
  valid: boolean;
  issues: LevelValidationIssue[];
}

function boxesOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
  padding = 4
): boolean {
  return (
    Math.abs(ax - bx) < (aw + bw) / 2 + padding &&
    Math.abs(ay - by) < (ah + bh) / 2 + padding
  );
}

function validateTargetBounds(levelId: number, target: TargetConfig, label: string, issues: LevelValidationIssue[]): void {
  if (target.x < 40 || target.x > WORLD_WIDTH - 40) {
    issues.push({ levelId, severity: 'error', message: `${label} X (${target.x}) out of world bounds` });
  }
  if (target.y < 60 || target.y > GROUND_Y - 10) {
    issues.push({ levelId, severity: 'error', message: `${label} Y (${target.y}) out of playable height` });
  }
  if (target.width < 24 || target.height < 20) {
    issues.push({ levelId, severity: 'error', message: `${label} dimensions too small` });
  }
}

function checkObstacleClearance(
  levelId: number,
  playerPos: Vec2,
  target: TargetConfig,
  obs: ObstacleConfig,
  issues: LevelValidationIssue[]
): void {
  const obsTop = obs.y - obs.height / 2;
  // Support platforms whose top surface is at or below player's feet are valid balconies/ledges
  const isPlayerSupportPlatform = obsTop >= playerPos.y - 6;
  if (
    !isPlayerSupportPlatform &&
    boxesOverlap(playerPos.x, playerPos.y - 36, 54, 68, obs.x, obs.y, obs.width, obs.height, 6)
  ) {
    issues.push({
      levelId,
      severity: 'error',
      message: `Obstacle ${obs.id} overlaps player spawn`,
    });
  }

  // Support pedestals whose top surface is at or below the bucket bottom are valid stands
  const isTargetSupportStand = obsTop >= target.y + target.height / 2 - 4;
  if (
    !obs.moveAxis &&
    !isTargetSupportStand &&
    boxesOverlap(target.x, target.y, target.width, target.height, obs.x, obs.y, obs.width, obs.height, 2)
  ) {
    issues.push({
      levelId,
      severity: 'error',
      message: `Static obstacle ${obs.id} overlaps target ${target.id}`,
    });
  }
}

export function findSolvableShot(
  level: LevelConfig
): { angleDeg: number; pressure: number; startTimeSec: number } | null {
  // First check the declared verifiedSolution across a few phase timings
  const phases = [0, 0.4, 0.8, 1.2, 1.8, 2.5];
  for (const t of phases) {
    const res = simulateLevelWithInput(
      level,
      level.verifiedSolution.angleDeg,
      level.verifiedSolution.pressure,
      t
    );
    if (res.hitTarget) {
      return {
        angleDeg: level.verifiedSolution.angleDeg,
        pressure: level.verifiedSolution.pressure,
        startTimeSec: t,
      };
    }
  }

  // Fallback coarse-to-fine search
  for (let angle = -10; angle <= 84; angle += 2) {
    for (let pressure = 15; pressure <= 100; pressure += 3) {
      for (const t of [0, 0.8, 1.6]) {
        const res = simulateLevelWithInput(level, angle, pressure, t);
        if (res.hitTarget) {
          return { angleDeg: angle, pressure, startTimeSec: t };
        }
      }
    }
  }

  return null;
}

export function validateLevel(level: LevelConfig): LevelValidationIssue[] {
  const issues: LevelValidationIssue[] = [];

  if (!level.title.trim()) {
    issues.push({ levelId: level.id, severity: 'error', message: 'Missing level title' });
  }
  if (!level.objectiveText.trim()) {
    issues.push({ levelId: level.id, severity: 'error', message: 'Missing objectiveText' });
  }
  if (level.playerPos.x < 40 || level.playerPos.x > WORLD_WIDTH - 40) {
    issues.push({ levelId: level.id, severity: 'error', message: 'Player X out of bounds' });
  }
  if (level.playerPos.y < 140 || level.playerPos.y > WORLD_HEIGHT - 20) {
    issues.push({ levelId: level.id, severity: 'error', message: 'Player Y out of bounds' });
  }

  validateTargetBounds(level.id, level.target, 'Primary target', issues);
  if (level.secretTarget) {
    validateTargetBounds(level.id, level.secretTarget, 'Secret target', issues);
  }

  for (const obs of level.obstacles) {
    checkObstacleClearance(level.id, level.playerPos, level.target, obs, issues);
  }

  // Verify declared solution directly hits the target
  const declaredWorks = [0, 0.4, 0.8, 1.2, 1.8, 2.5].some(
    (t) =>
      simulateLevelWithInput(
        level,
        level.verifiedSolution.angleDeg,
        level.verifiedSolution.pressure,
        t
      ).hitTarget
  );

  if (!declaredWorks) {
    issues.push({
      levelId: level.id,
      severity: 'error',
      message: `Declared verifiedSolution (angle=${level.verifiedSolution.angleDeg}, pressure=${level.verifiedSolution.pressure}) does not hit target`,
    });
  }

  return issues;
}

export function validateCampaign(levels: LevelConfig[]): LevelValidationReport {
  const issues: LevelValidationIssue[] = [];
  if (levels.length !== 100) {
    issues.push({
      levelId: 0,
      severity: 'error',
      message: `Expected 100 levels, found ${levels.length}`,
    });
  }

  const seenIds = new Set<number>();
  for (const level of levels) {
    if (seenIds.has(level.id)) {
      issues.push({
        levelId: level.id,
        severity: 'error',
        message: `Duplicate level id ${level.id}`,
      });
    }
    seenIds.add(level.id);
    issues.push(...validateLevel(level));
  }

  return {
    valid: issues.filter((i) => i.severity === 'error').length === 0,
    issues,
  };
}
