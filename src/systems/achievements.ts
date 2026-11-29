import { AchievementDef, CosmeticDef, LevelConfig, SaveData, ShotResult } from '../types/game';

export const COSMETICS: CosmeticDef[] = [
  {
    id: 'classic-chintu',
    name: 'Classic Black Stickman',
    description: 'OG ink-black stickman & bouncy golden stream.',
    shirtColor: '#111827',
    hatColor: '#111827',
    streamColor: '#ffd60a',
  },
  {
    id: 'sniper-sharma',
    name: 'Sniper Sharma',
    description: 'Unlocked on First Bullseye! Tactical green camo.',
    shirtColor: '#2d6a4f',
    hatColor: '#1b4332',
    streamColor: '#aacc00',
  },
  {
    id: 'turban-tornado',
    name: 'Wind Master Paaji',
    description: 'Unlocked by clearing World 7 Extreme Weather!',
    shirtColor: '#7209b7',
    hatColor: '#f72585',
    streamColor: '#4cc9f0',
  },
  {
    id: 'secret-khazana',
    name: 'Khazana Hunter',
    description: 'Unlocked by discovering a Secret Target!',
    shirtColor: '#ffb703',
    hatColor: '#023047',
    streamColor: '#ffee32',
  },
  {
    id: 'zero-g-astro',
    name: 'ISRO Astro Bro',
    description: 'Unlocked by reaching Level 50!',
    shirtColor: '#e63946',
    hatColor: '#f1faee',
    streamColor: '#00f5d4',
  },
  {
    id: 'golden-legend',
    name: 'Golden Bucket Legend',
    description: 'Unlocked by completing all 100 Levels!',
    shirtColor: '#ffd166',
    hatColor: '#ef476f',
    streamColor: '#fff3b0',
  },
];

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first-perfect',
    title: 'First Perfect Shot',
    description: 'Hit your very first Bullseye right in the center!',
    hinglishQuote: 'Bhai, pehla hi nishana seedha dil pe!',
    rewardCosmetic: 'sniper-sharma',
  },
  {
    id: 'consecutive-10',
    title: '10 Consecutive Hits',
    description: 'Land 10 target hits in a row without missing!',
    hinglishQuote: 'Lagatar 10 hit! Aankhein hain ya laser?',
  },
  {
    id: 'no-pressure',
    title: 'No Pressure Challenge',
    description: 'Clear a level with 40% pressure or less.',
    hinglishQuote: 'Bina zor lagaye hi kaam ho gaya!',
  },
  {
    id: 'secret-hunter',
    title: 'Secret Hunter',
    description: 'Find and hit a hidden Secret Golden Target!',
    hinglishQuote: 'Chhupa hua balti bhi dhoondh liya!',
    rewardCosmetic: 'secret-khazana',
  },
  {
    id: 'ring-master',
    title: 'Trick Shot Ustad',
    description: 'Pass through 5 Trick Rings across levels.',
    hinglishQuote: 'Style aur swag dono full marks!',
  },
  {
    id: 'wind-master',
    title: 'Wind Master',
    description: 'Complete Level 70 (Extreme Weather Boss).',
    hinglishQuote: 'Toofan bhi tera kuch nahi bigaad paya!',
    rewardCosmetic: 'turban-tornado',
  },
  {
    id: 'level-50-champ',
    title: 'Level 50 Champion',
    description: 'Conquer Level 50 Halfway Milestone Boss!',
    hinglishQuote: 'Aadha safar paar — ab toh Hero ban gaya!',
    rewardCosmetic: 'zero-g-astro',
  },
  {
    id: 'ultimate-accuracy',
    title: 'Ultimate Accuracy',
    description: 'Earn 30 Three-Star ratings across the campaign.',
    hinglishQuote: '30 levels pe 3 stars! Perfectionist nikla!',
  },
  {
    id: 'all-100',
    title: '100 Levels Completed',
    description: 'Defeat Level 100 THE GOLDEN BUCKET FINALE!',
    hinglishQuote: '100/100! PISS & MISS Ka Asli Maharaja!',
    rewardCosmetic: 'golden-legend',
  },
];

export function computeLevelStars(
  level: LevelConfig,
  shot: ShotResult,
  shotsUsedThisRun: number
): 1 | 2 | 3 {
  if (!shot.hitTarget) return 1;
  let stars: 1 | 2 | 3 = 1;
  // Two stars: accurate hit (within 65% of bucket half-width or <= 2 shots)
  if (shot.closestDistanceToTarget <= level.target.width * 0.35 || shotsUsedThisRun <= 2) {
    stars = 2;
  }
  // Three stars: Bullseye OR One-shot clear + trick/bonus
  if (
    shot.hitBullseye ||
    (shot.oneShotClear && (level.trickRings.length === 0 || shot.ringsPassed.length > 0)) ||
    (shot.lowPressureBonus && shotsUsedThisRun <= 2)
  ) {
    stars = 3;
  }
  return stars;
}

export function evaluateNewAchievements(
  save: SaveData,
  levelId: number,
  pressure: number,
  shot: ShotResult
): { newlyUnlocked: AchievementDef[]; unlockedCosmetics: string[] } {
  const already = new Set(save.achievements);
  const newlyUnlocked: AchievementDef[] = [];
  const unlockedCosmetics: string[] = [];

  const grant = (id: string) => {
    if (already.has(id)) return;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) return;
    already.add(id);
    newlyUnlocked.push(def);
    if (def.rewardCosmetic && !save.unlockedCosmetics.includes(def.rewardCosmetic)) {
      unlockedCosmetics.push(def.rewardCosmetic);
    }
  };

  if (shot.hitBullseye) grant('first-perfect');
  if (save.stats.bestConsecutiveHits >= 10) grant('consecutive-10');
  if (shot.hitTarget && pressure <= 40) grant('no-pressure');
  if (shot.hitSecretTarget || save.stats.secretsFound >= 1) grant('secret-hunter');
  if (save.stats.ringsPassed >= 5) grant('ring-master');
  if (shot.hitTarget && levelId >= 70 && save.levels[70]?.completed) grant('wind-master');
  if (shot.hitTarget && levelId >= 50 && save.levels[50]?.completed) grant('level-50-champ');
  if (shot.hitTarget && levelId === 100 && save.levels[100]?.completed) grant('all-100');

  const threeStarCount = Object.values(save.levels).filter((l) => l.stars === 3).length;
  if (threeStarCount >= 30) grant('ultimate-accuracy');

  return { newlyUnlocked, unlockedCosmetics };
}
