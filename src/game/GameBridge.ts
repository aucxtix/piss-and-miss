import {
  CharacterExpression,
  CosmeticDef,
  GameSettings,
  LevelConfig,
  ShotResult,
  TrajectoryPoint,
} from '../types/game';

export interface SceneSnapshot {
  angleDeg: number;
  pressure: number;
  isCharging: boolean;
  isShooting: boolean;
  shotsUsed: number;
  shotsRemaining: number;
  totalScore: number;
  expression: CharacterExpression;
  activeChaosBanner: string | null;
  isNight?: boolean;
  currentWindX?: number;
}

export interface BridgeCallbacks {
  onStateChange: (snapshot: SceneSnapshot) => void;
  onShotComplete: (result: ShotResult, stars: 1 | 2 | 3, shotsUsed: number, totalScore: number) => void;
  onLevelFail: (shotsUsed: number) => void;
  onChaosEvent: (warningText: string) => void;
  onTrickRing: (ringId: string) => void;
  onSecretFound: () => void;
  onSunExtinguished?: () => void;
}

export class GameBridge {
  public level: LevelConfig | null = null;
  public cosmetic: CosmeticDef | null = null;
  public settings: GameSettings | null = null;
  public previousGhost: TrajectoryPoint[] = [];
  public rivalGhost: TrajectoryPoint[] = [];
  public paused = false;

  private callbacks: BridgeCallbacks | null = null;
  private commandHandlers: {
    loadLevel?: (level: LevelConfig) => void;
    restartLevel?: () => void;
    setPaused?: (paused: boolean) => void;
    nudgeAim?: (deltaDeg: number) => void;
    setAim?: (angleDeg: number) => void;
    startCharge?: () => void;
    releaseShot?: () => void;
    updateConfig?: () => void;
  } = {};

  public setCallbacks(cb: BridgeCallbacks): void {
    this.callbacks = cb;
  }

  public registerSceneHandlers(handlers: typeof this.commandHandlers): void {
    this.commandHandlers = handlers;
  }

  public clearSceneHandlers(): void {
    this.commandHandlers = {};
  }

  public loadLevel(level: LevelConfig, previousGhost: TrajectoryPoint[] = [], rivalGhost: TrajectoryPoint[] = []): void {
    this.level = level;
    this.previousGhost = previousGhost;
    this.rivalGhost = rivalGhost;
    this.paused = false;
    this.commandHandlers.loadLevel?.(level);
  }

  public restartLevel(): void {
    this.paused = false;
    this.commandHandlers.restartLevel?.();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.commandHandlers.setPaused?.(paused);
  }

  public nudgeAim(deltaDeg: number): void {
    this.commandHandlers.nudgeAim?.(deltaDeg);
  }

  public setAim(angleDeg: number): void {
    this.commandHandlers.setAim?.(angleDeg);
  }

  public startCharge(): void {
    this.commandHandlers.startCharge?.();
  }

  public releaseShot(): void {
    this.commandHandlers.releaseShot?.();
  }

  public notifyConfigUpdated(): void {
    this.commandHandlers.updateConfig?.();
  }

  // Called by Phaser Scene
  public emitState(snapshot: SceneSnapshot): void {
    this.callbacks?.onStateChange(snapshot);
  }

  public emitShotComplete(
    result: ShotResult,
    stars: 1 | 2 | 3,
    shotsUsed: number,
    totalScore: number
  ): void {
    this.callbacks?.onShotComplete(result, stars, shotsUsed, totalScore);
  }

  public emitLevelFail(shotsUsed: number): void {
    this.callbacks?.onLevelFail(shotsUsed);
  }

  public emitChaosEvent(warningText: string): void {
    this.callbacks?.onChaosEvent(warningText);
  }

  public emitTrickRing(ringId: string): void {
    this.callbacks?.onTrickRing(ringId);
  }

  public emitSecretFound(): void {
    this.callbacks?.onSecretFound();
  }

  public emitSunExtinguished(): void {
    this.callbacks?.onSunExtinguished?.();
  }
}

export const gameBridge = new GameBridge();
