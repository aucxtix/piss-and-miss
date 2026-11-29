import { LevelConfig, WorldId } from '../types/game';
import { LEVELS_1_TO_50 } from './worldData1to5';
import { LEVELS_51_TO_100 } from './worldData6to10';

export const CAMPAIGN_LEVELS: LevelConfig[] = [
  ...LEVELS_1_TO_50,
  ...LEVELS_51_TO_100,
];

export function getLevelById(id: number): LevelConfig {
  const found = CAMPAIGN_LEVELS.find((l) => l.id === id);
  return found ?? CAMPAIGN_LEVELS[0];
}

export function getLevelsByWorld(worldId: WorldId): LevelConfig[] {
  return CAMPAIGN_LEVELS.filter((l) => l.worldId === worldId);
}
