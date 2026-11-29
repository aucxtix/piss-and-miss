export type GameMode = 'campaign' | 'speedrun' | 'endless' | 'daily' | 'precision';

export type ScreenName =
  | 'menu'
  | 'worlds'
  | 'levels'
  | 'playing'
  | 'achievements'
  | 'progress'
  | 'settings';

export type WorldId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export interface Vec2 {
  x: number;
  y: number;
}

export type ObstacleKind =
  | 'wall'
  | 'building'
  | 'window-frame'
  | 'moving-platform'
  | 'rotating-bar'
  | 'barrier'
  | 'fan-housing';

export interface ObstacleConfig {
  id: string;
  kind: ObstacleKind;
  x: number; // center x
  y: number; // center y
  width: number;
  height: number;
  color?: string;
  label?: string;
  // Moving obstacle parameters
  moveAxis?: 'x' | 'y';
  moveRange?: number;
  moveSpeed?: number; // rad/s
  movePhase?: number;
  // Rotating obstacle parameters
  rotationDeg?: number;
  rotationSpeedDeg?: number; // deg/s
  // Temporary obstruction (blinking gate/door)
  togglePeriodSec?: number;
  toggleDuty?: number; // 0..1 open fraction
}

export interface AirflowZone {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  forceX: number; // px/s^2 acceleration
  forceY: number; // px/s^2 acceleration (- is updraft)
  label?: string;
  pulsing?: boolean;
  pulsePeriodSec?: number;
}

export interface TrickRing {
  id: string;
  x: number;
  y: number;
  radius: number;
  bonusPoints: number;
}

export interface TargetConfig {
  id: string;
  x: number;
  y: number;
  width: number; // bucket opening width
  height: number; // bucket height
  bullseyeRadius: number;
  moveAxis?: 'x' | 'y';
  moveRange?: number;
  moveSpeed?: number;
  movePhase?: number;
  isSecret?: boolean;
  label?: string;
}

export type ChaosEventType =
  | 'gust'
  | 'fan-surge'
  | 'gravity-flip'
  | 'target-sprint'
  | 'platform-spin'
  | 'commentator-roast';

export interface ChaosEventConfig {
  type: ChaosEventType;
  triggerAfterShots?: number;
  intervalSec?: number;
  durationSec: number;
  magnitude: number;
  warningText: string;
}

export interface PhysicsEnvironment {
  gravity: number; // px/s^2 (+ downward, - upward)
  windX: number; // global wind px/s^2 (+ right, - left)
  windY: number; // global vertical wind px/s^2
  airDrag: number; // linear drag coefficient (1/s)
  gustAmplitude?: number;
  gustPeriodSec?: number;
  reversedControls?: boolean;
  pressureSensitivity?: number; // multiplier on pressure jitter/spread
}

export interface LevelConfig {
  id: number; // 1..100
  worldId: WorldId;
  levelInWorld: number; // 1..10
  title: string;
  subtitleHinglish: string;
  objectiveText: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  playerPos: Vec2;
  target: TargetConfig;
  secretTarget?: TargetConfig;
  obstacles: ObstacleConfig[];
  airflowZones: AirflowZone[];
  trickRings: TrickRing[];
  physics: PhysicsEnvironment;
  maxShots: number; // e.g., 5..8, or 3 in precision levels
  parPressureMax?: number; // for precision bonus
  chaosEvents?: ChaosEventConfig[];
  specialMechanicTag: string;
  // Stored known-good solution (verified by automated level validator!)
  verifiedSolution: {
    angleDeg: number;
    pressure: number; // 0..100
  };
}

export interface WorldTheme {
  id: WorldId;
  name: string;
  hinglishTag: string;
  description: string;
  skyTop: string;
  skyBottom: string;
  groundColor: string;
  accentColor: string;
  buildingColor: string;
  badgeIcon: string;
}

export type CharacterExpression =
  | 'idle'
  | 'aiming'
  | 'charging'
  | 'strain'
  | 'shooting'
  | 'celebrate'
  | 'embarrassed'
  | 'shocked';

export type ShotOutcome =
  | 'bullseye'
  | 'hit'
  | 'near-miss'
  | 'miss'
  | 'blocked';

export interface TrajectoryPoint {
  x: number;
  y: number;
  t: number;
}

export interface ShotResult {
  outcome: ShotOutcome;
  hitTarget: boolean;
  hitBullseye: boolean;
  hitSecretTarget: boolean;
  hitSun?: boolean;
  bouncesCount?: number;
  ringsPassed: string[];
  blockedById?: string;
  closestDistanceToTarget: number;
  landingPoint: Vec2;
  trajectory: TrajectoryPoint[];
  scoreAwarded: number;
  oneShotClear: boolean;
  lowPressureBonus: boolean;
  obstacleRouteBonus: boolean;
  flightTimeSec: number;
}

export interface LevelProgress {
  completed: boolean;
  stars: 0 | 1 | 2 | 3;
  bestScore: number;
  bestAccuracyDist: number;
  secretFound: boolean;
  attempts: number;
  bestGhost?: TrajectoryPoint[];
}

export type GraphicsQualitySetting = 'auto' | 'low' | 'medium' | 'high';
export type ResolutionScaleSetting = 'auto' | 0.75 | 1 | 1.5 | 2;

export interface GameSettings {
  masterVolume: number; // 0..1
  sfxVolume: number; // 0..1
  voiceVolume: number; // 0..1
  muted: boolean;
  subtitlesEnabled: boolean;
  reducedMotion: boolean;
  showTrajectoryHint: boolean;
  graphicsQuality: GraphicsQualitySetting;
  resolutionScale: ResolutionScaleSetting;
}

export interface SaveData {
  version: number;
  unlockedLevel: number; // 1..100
  levels: Record<number, LevelProgress>;
  achievements: string[];
  unlockedCosmetics: string[];
  selectedCosmetic: string;
  stats: {
    totalShots: number;
    totalHits: number;
    totalBullseyes: number;
    consecutiveHits: number;
    bestConsecutiveHits: number;
    secretsFound: number;
    ringsPassed: number;
    totalScore: number;
    speedrunBestMs: number | null;
    endlessBestWave: number;
    dailyCompletedDates: string[];
  };
  settings: GameSettings;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  hinglishQuote: string;
  rewardCosmetic?: string;
}

export interface CosmeticDef {
  id: string;
  name: string;
  description: string;
  shirtColor: string;
  hatColor: string;
  streamColor: string;
}
