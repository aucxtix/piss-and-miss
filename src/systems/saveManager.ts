import { GameSettings, SaveData } from '../types/game';

const STORAGE_KEY = 'piss_and_miss_save_v1';
export const CURRENT_SAVE_VERSION = 1;

export function createDefaultSettings(): GameSettings {
  return {
    masterVolume: 0.8,
    sfxVolume: 0.85,
    voiceVolume: 0.9,
    muted: false,
    subtitlesEnabled: true,
    reducedMotion: false,
    showTrajectoryHint: true,
    graphicsQuality: 'auto',
    resolutionScale: 'auto',
  };
}

export function createDefaultSave(): SaveData {
  return {
    version: CURRENT_SAVE_VERSION,
    unlockedLevel: 1,
    levels: {},
    achievements: [],
    unlockedCosmetics: ['classic-chintu'],
    selectedCosmetic: 'classic-chintu',
    stats: {
      totalShots: 0,
      totalHits: 0,
      totalBullseyes: 0,
      consecutiveHits: 0,
      bestConsecutiveHits: 0,
      secretsFound: 0,
      ringsPassed: 0,
      totalScore: 0,
      speedrunBestMs: null,
      endlessBestWave: 0,
      dailyCompletedDates: [],
    },
    settings: createDefaultSettings(),
  };
}

export function migrateSave(raw: unknown): SaveData {
  const defaults = createDefaultSave();
  if (!raw || typeof raw !== 'object') return defaults;

  const obj = raw as Partial<SaveData>;
  return {
    version: CURRENT_SAVE_VERSION,
    unlockedLevel:
      typeof obj.unlockedLevel === 'number' && obj.unlockedLevel >= 1 && obj.unlockedLevel <= 100
        ? Math.floor(obj.unlockedLevel)
        : defaults.unlockedLevel,
    levels: obj.levels && typeof obj.levels === 'object' ? obj.levels : {},
    achievements: Array.isArray(obj.achievements)
      ? obj.achievements.filter((a): a is string => typeof a === 'string')
      : [],
    unlockedCosmetics:
      Array.isArray(obj.unlockedCosmetics) && obj.unlockedCosmetics.length > 0
        ? Array.from(new Set(['classic-chintu', ...obj.unlockedCosmetics]))
        : defaults.unlockedCosmetics,
    selectedCosmetic:
      typeof obj.selectedCosmetic === 'string' ? obj.selectedCosmetic : defaults.selectedCosmetic,
    stats: {
      ...defaults.stats,
      ...(obj.stats && typeof obj.stats === 'object' ? obj.stats : {}),
      dailyCompletedDates: Array.isArray(obj.stats?.dailyCompletedDates)
        ? obj.stats.dailyCompletedDates
        : [],
    },
    settings: {
      ...defaults.settings,
      ...(obj.settings && typeof obj.settings === 'object' ? obj.settings : {}),
    },
  };
}

export function loadSaveData(): SaveData {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createDefaultSave();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw);
    return migrateSave(parsed);
  } catch {
    return createDefaultSave();
  }
}

export function persistSaveData(save: SaveData): boolean {
  if (typeof window === 'undefined' || !window.localStorage) {
    return false;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

export function resetSaveData(): SaveData {
  const fresh = createDefaultSave();
  persistSaveData(fresh);
  return fresh;
}
