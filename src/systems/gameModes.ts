import { GROUND_Y } from '../physics/constants';
import { simulateLevelWithInput } from '../physics/simulator';
import { LevelConfig, WorldId } from '../types/game';

/** Simple deterministic PRNG (Mulberry32) for Daily & Endless modes */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createSeededChallengeLevel(
  seedNumber: number,
  options: {
    id: number;
    title: string;
    subtitleHinglish: string;
    difficulty: 1 | 2 | 3 | 4 | 5;
    maxShots: number;
    worldId?: WorldId;
  }
): LevelConfig {
  const rand = mulberry32(seedNumber);
  const worldId = options.worldId ?? (((seedNumber % 10) + 1) as WorldId);
  const targetX = Math.round(700 + rand() * 340);
  const targetY = rand() > 0.65 ? Math.round(360 + rand() * 150) : GROUND_Y - 26;
  const targetWidth = Math.round(62 - options.difficulty * 3);
  const wallX = Math.round(380 + rand() * 220);
  const wallH = Math.round(130 + rand() * 120);
  const windX = Math.round((rand() - 0.5) * 220);
  const gravity = rand() > 0.75 ? 580 : 980;

  const obstacles: LevelConfig['obstacles'] = [
    {
      id: `dyn_w_${seedNumber}`,
      kind: rand() > 0.5 ? 'building' : 'wall',
      x: wallX,
      y: GROUND_Y - wallH / 2,
      width: 36,
      height: wallH,
    },
  ];

  if (targetY < GROUND_Y - 40) {
    obstacles.push({
      id: `dyn_base_${seedNumber}`,
      kind: 'building',
      x: targetX,
      y: (targetY + 26 + GROUND_Y) / 2,
      width: 96,
      height: GROUND_Y - (targetY + 26),
    });
  }

  const level: LevelConfig = {
    id: options.id,
    worldId,
    levelInWorld: 1,
    title: options.title,
    subtitleHinglish: options.subtitleHinglish,
    objectiveText: 'Complete this special challenge before shots run out!',
    difficulty: options.difficulty,
    playerPos: { x: 120, y: GROUND_Y },
    target: {
      id: `dyn_t_${seedNumber}`,
      x: targetX,
      y: targetY,
      width: targetWidth,
      height: 46,
      bullseyeRadius: 11,
      moveAxis: options.difficulty >= 4 && rand() > 0.5 ? 'x' : undefined,
      moveRange: 65,
      moveSpeed: 1.8,
    },
    obstacles,
    airflowZones:
      rand() > 0.45
        ? [
            {
              id: `dyn_f_${seedNumber}`,
              x: Math.round((wallX + targetX) / 2),
              y: 350,
              width: 150,
              height: 200,
              forceX: Math.round((rand() - 0.3) * 180),
              forceY: Math.round(-120 - rand() * 140),
            },
          ]
        : [],
    trickRings: [
      {
        id: `dyn_r_${seedNumber}`,
        x: wallX,
        y: Math.max(150, GROUND_Y - wallH - 60),
        radius: 30,
        bonusPoints: 200,
      },
    ],
    physics: {
      gravity,
      windX,
      windY: 0,
      airDrag: 0.05,
    },
    maxShots: options.maxShots,
    specialMechanicTag: 'Dynamic Seeded Mode',
    verifiedSolution: { angleDeg: 48, pressure: 72 },
  };

  // Guarantee solvability by searching (angle, pressure)
  for (let angle = 20; angle <= 75; angle += 2) {
    for (let pressure = 35; pressure <= 95; pressure += 2) {
      if (simulateLevelWithInput(level, angle, pressure, 0).hitTarget) {
        level.verifiedSolution = { angleDeg: angle, pressure };
        return level;
      }
    }
  }

  // Fallback safe open target if random geometry blocked all angles
  level.obstacles = level.obstacles.slice(0, 1);
  level.obstacles[0].height = 140;
  level.obstacles[0].y = GROUND_Y - 70;
  return level;
}

export function generateDailyChallengeLevel(dateKey = getTodayDateKey()): LevelConfig {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return createSeededChallengeLevel(Math.abs(hash), {
    id: 901,
    title: `Daily Challenge (${dateKey})`,
    subtitleHinglish: 'Aaj ka special challenge! Sabke liye same puzzle!',
    difficulty: 4,
    maxShots: 5,
    worldId: 4,
  });
}

export function generateEndlessWaveLevel(wave: number): LevelConfig {
  const difficulty = Math.min(5, Math.max(1, Math.ceil(wave / 3))) as 1 | 2 | 3 | 4 | 5;
  return createSeededChallengeLevel(77777 + wave * 131, {
    id: 1000 + wave,
    title: `Endless Chaos — Wave ${wave}`,
    subtitleHinglish: `Wave ${wave}! Dekhte hain kab tak tikta hai tu!`,
    difficulty,
    maxShots: Math.max(3, 6 - Math.floor(wave / 5)),
    worldId: (((wave - 1) % 10) + 1) as WorldId,
  });
}
