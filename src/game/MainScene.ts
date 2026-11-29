import Phaser from 'phaser';
import { audioManager } from '../audio/audioManager';
import { WORLD_THEMES } from '../levels/worlds';
import {
  DEFAULT_ANGLE_DEG,
  GROUND_Y,
  MAX_ANGLE_DEG,
  MAX_PRESSURE,
  MIN_ANGLE_DEG,
  MIN_PRESSURE,
  SUN_POS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../physics/constants';
import { clamp, getObstacleStateAtTime, getTargetStateAtTime } from '../physics/geometry';
import {
  ActiveChaosModifiers,
  computeLaunchVelocity,
  getEffectiveGlobalWind,
  getNozzlePosition,
  stepPhysicsParticle,
} from '../physics/simulator';
import { LiveStreamSession } from '../physics/streamSim';
import { computeLevelStars } from '../systems/achievements';
import {
  GraphicsProfile,
  resolveGraphicsProfile,
  resolveResolutionScale,
} from '../systems/quality';
import { CharacterExpression, LevelConfig, ShotResult, TrajectoryPoint } from '../types/game';
import { gameBridge } from './GameBridge';

interface SplashParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: number;
  radius: number;
}

interface Cloud {
  x: number;
  y: number;
  scale: number;
  speed: number;
}

function hexToNum(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}

export class MainScene extends Phaser.Scene {
  private bgGraphics!: Phaser.GameObjects.Graphics;
  private staticWorldGraphics!: Phaser.GameObjects.Graphics;
  private worldGraphics!: Phaser.GameObjects.Graphics;
  private characterGraphics!: Phaser.GameObjects.Graphics;
  private streamGraphics!: Phaser.GameObjects.Graphics;
  private fxGraphics!: Phaser.GameObjects.Graphics;

  private level: LevelConfig | null = null;
  private levelTimeSec = 0;
  private angleDeg = DEFAULT_ANGLE_DEG;
  private pressure = 50;
  private chargeStartTimeMs = 0;
  private isCharging = false;
  private isShooting = false;
  private levelCompleted = false;
  private shotsUsed = 0;
  private totalScore = 0;
  private expression: CharacterExpression = 'aiming';
  private expressionTimerSec = 0;
  private activeChaosBanner: string | null = null;
  private activeChaosModifiers: ActiveChaosModifiers = {};
  private chaosTimerSec = 0;
  private chargeSoundCooldown = 0;
  private bounceSoundCooldown = 0;
  private targetWobbleTimer = 0;
  private secretCollectedThisRun = false;
  private isNight = false;

  private streamSim = new LiveStreamSession();
  private splashes: SplashParticle[] = [];
  private clouds: Cloud[] = [
    { x: 180, y: 95, scale: 1.0, speed: 14 },
    { x: 540, y: 140, scale: 0.8, speed: 10 },
    { x: 940, y: 80, scale: 1.15, speed: 16 },
  ];

  private heldKeys = new Set<string>();
  private keyDownHandler?: (e: KeyboardEvent) => void;
  private keyUpHandler?: (e: KeyboardEvent) => void;
  private isPointerAiming = false;
  private lastEmittedStateKey = '';
  private cachedAimKey = '';
  private cachedAimPoints: { x: number; y: number }[] = [];
  private lastCharDrawKey = '';
  private quality: GraphicsProfile = resolveGraphicsProfile(gameBridge.settings);
  private resScale = resolveResolutionScale(gameBridge.settings);

  constructor() {
    super('MainScene');
  }

  public create(): void {
    this.bgGraphics = this.add.graphics();
    this.staticWorldGraphics = this.add.graphics();
    this.worldGraphics = this.add.graphics();
    this.characterGraphics = this.add.graphics();
    this.streamGraphics = this.add.graphics();
    this.fxGraphics = this.add.graphics();

    this.keyDownHandler = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', ' '].includes(e.key) || e.code === 'Space') {
        e.preventDefault();
      }
      if (e.key === 'r' || e.key === 'R') {
        if (!gameBridge.paused && !e.repeat) {
          gameBridge.restartLevel();
        }
        return;
      }
      if (e.code === 'Space' && !e.repeat) {
        this.beginCharge();
      }
      this.heldKeys.add(e.code || e.key);
    };

    this.keyUpHandler = (e: KeyboardEvent) => {
      this.heldKeys.delete(e.code || e.key);
      if (e.code === 'Space') {
        this.fireShot();
      }
    };

    window.addEventListener('keydown', this.keyDownHandler, { passive: false });
    window.addEventListener('keyup', this.keyUpHandler);

    // Pointer aiming on canvas (world coordinates account for EXPAND camera scroll)
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (gameBridge.paused || this.levelCompleted || this.isShooting || !this.level) return;
      this.isPointerAiming = true;
      this.aimTowardPointer(pointer.worldX, pointer.worldY);
    });
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!this.isPointerAiming || gameBridge.paused || this.levelCompleted || this.isShooting) return;
      this.aimTowardPointer(pointer.worldX, pointer.worldY);
    });
    this.input.on('pointerup', () => {
      this.isPointerAiming = false;
    });

    this.updateCameraViewport();
    this.scale.on('resize', this.updateCameraViewport, this);

    gameBridge.registerSceneHandlers({
      loadLevel: (lvl) => this.setupLevel(lvl),
      restartLevel: () => {
        if (this.level) this.setupLevel(this.level);
      },
      setPaused: (paused) => {
        if (paused) {
          this.isCharging = false;
        }
      },
      nudgeAim: (deltaDeg) => this.adjustAngle(deltaDeg),
      setAim: (angleDeg) => {
        if (gameBridge.paused || this.isShooting || this.levelCompleted) return;
        this.angleDeg = clamp(angleDeg, MIN_ANGLE_DEG, MAX_ANGLE_DEG);
        this.emitStateIfChanged(true);
      },
      startCharge: () => this.beginCharge(),
      releaseShot: () => this.fireShot(),
      updateConfig: () => {
        this.applyDisplaySettings();
      },
    });

    this.applyDisplaySettings(true);

    if (gameBridge.level) {
      this.setupLevel(gameBridge.level);
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', this.updateCameraViewport, this);
      if (this.keyDownHandler) window.removeEventListener('keydown', this.keyDownHandler);
      if (this.keyUpHandler) window.removeEventListener('keyup', this.keyUpHandler);
      this.heldKeys.clear();
      gameBridge.clearSceneHandlers();
      this.streamSim.reset();
    });
  }

  private applyDisplaySettings(initial = false): void {
    this.quality = resolveGraphicsProfile(gameBridge.settings);
    const nextRes = resolveResolutionScale(gameBridge.settings);
    const resChanged = nextRes !== this.resScale;
    this.resScale = nextRes;

    const targetW = Math.round(WORLD_WIDTH * this.resScale);
    const targetH = Math.round(WORLD_HEIGHT * this.resScale);
    const cfg = this.game.config as unknown as { width: number; height: number };
    if (cfg.width !== targetW || cfg.height !== targetH || resChanged) {
      cfg.width = targetW;
      cfg.height = targetH;
      if (!initial) {
        this.scale.setGameSize(targetW, targetH);
        this.scale.refresh();
      }
    }

    this.game.loop.targetFps = this.quality.targetFps;
    this.updateCameraViewport();

    if (!initial && this.level) {
      this.lastCharDrawKey = '';
      this.drawBackground();
      this.drawStaticWorld();
    }
  }

  private updateCameraViewport(): void {
    const cam = this.cameras?.main;
    if (!cam) return;
    cam.setZoom(this.resScale);
    cam.centerOn(WORLD_WIDTH / 2, WORLD_HEIGHT / 2);
    cam.setRoundPixels(this.quality.roundPixels);
  }

  private setupLevel(level: LevelConfig): void {
    this.updateCameraViewport();
    this.level = level;
    this.levelTimeSec = 0;
    this.angleDeg = level.playerPos.x > level.target.x ? 135 : DEFAULT_ANGLE_DEG;
    this.pressure = 50;
    this.chargeStartTimeMs = 0;
    this.isCharging = false;
    this.isShooting = false;
    this.levelCompleted = false;
    this.shotsUsed = 0;
    this.totalScore = 0;
    this.expression = 'aiming';
    this.expressionTimerSec = 0;
    this.activeChaosBanner = null;
    this.activeChaosModifiers = {};
    this.chaosTimerSec = 0;
    this.targetWobbleTimer = 0;
    this.secretCollectedThisRun = false;
    this.isNight = false;
    this.splashes = [];
    this.cachedAimKey = '';
    this.cachedAimPoints = [];
    this.lastCharDrawKey = '';
    this.streamSim.reset();
    this.drawBackground();
    this.drawStaticWorld();
    this.emitStateIfChanged(true);
  }

  private aimTowardPointer(px: number, py: number): void {
    if (!this.level) return;
    const nozzle = getNozzlePosition(this.level.playerPos, this.angleDeg);
    const dx = px - nozzle.x;
    const dy = nozzle.y - py;
    const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
    this.angleDeg = clamp(deg, MIN_ANGLE_DEG, MAX_ANGLE_DEG);
    this.emitStateIfChanged();
  }

  private adjustAngle(deltaDeg: number): void {
    if (gameBridge.paused || this.isShooting || this.levelCompleted || !this.level) return;
    const dir = this.level.physics.reversedControls ? -1 : 1;
    this.angleDeg = clamp(this.angleDeg + deltaDeg * dir, MIN_ANGLE_DEG, MAX_ANGLE_DEG);
    this.emitStateIfChanged();
  }

  private beginCharge(): void {
    if (
      gameBridge.paused ||
      this.isShooting ||
      this.levelCompleted ||
      this.isCharging ||
      !this.level ||
      this.shotsUsed >= this.level.maxShots
    ) {
      return;
    }
    audioManager.unlock();
    this.isCharging = true;
    this.chargeStartTimeMs = performance.now();
    this.pressure = MIN_PRESSURE;
    this.expression = 'charging';
    this.emitStateIfChanged(true);
  }

  private computeChargePressureNow(): number {
    const elapsedSec = Math.max(0, (performance.now() - this.chargeStartTimeMs) / 1000);
    const span = MAX_PRESSURE - MIN_PRESSURE; // 90
    const rate = 72; // % per second
    const dist = elapsedSec * rate;
    const cycle = Math.floor(dist / span);
    const rem = dist % span;
    return cycle % 2 === 0 ? MIN_PRESSURE + rem : MAX_PRESSURE - rem;
  }

  private fireShot(): void {
    if (!this.isCharging || !this.level || this.isShooting || this.levelCompleted) return;
    this.pressure = this.computeChargePressureNow();
    this.isCharging = false;
    this.isShooting = true;
    this.expression = 'shooting';
    this.expressionTimerSec = 0;

    if (this.pressure < 22) {
      audioManager.triggerVoice('lowPressure');
    } else if (this.pressure > 92) {
      audioManager.triggerVoice('highPressure');
    }

    audioManager.playSfx('shoot');

    this.streamSim.start({
      playerPos: this.level.playerPos,
      angleDeg: this.angleDeg,
      pressure: this.pressure,
      physics: this.level.physics,
      obstacles: this.level.obstacles,
      airflowZones: this.level.airflowZones,
      target: this.level.target,
      secretTarget: this.secretCollectedThisRun ? undefined : this.level.secretTarget,
      trickRings: this.level.trickRings,
      startTimeSec: this.levelTimeSec,
      shotsUsedBeforeThis: this.shotsUsed,
      parPressureMax: this.level.parPressureMax,
      chaosModifiers: this.activeChaosModifiers,
      sunActive: !this.isNight,
      maxDroplets: this.quality.maxDroplets,
    });

    this.shotsUsed++;
    this.emitStateIfChanged(true);
  }

  public update(_time: number, deltaMs: number): void {
    if (!this.level) return;
    const rawDt = Math.min(deltaMs / 1000, 0.25);
    const dt = Math.min(rawDt, 0.1);

    if (gameBridge.paused) {
      this.renderFrame();
      return;
    }

    this.levelTimeSec += dt;

    // Cloud movement
    if (!gameBridge.settings?.reducedMotion) {
      for (const c of this.clouds) {
        c.x += c.speed * dt;
        if (c.x > WORLD_WIDTH + 120) c.x = -120;
      }
    }

    // Chaos timer countdown
    if (this.chaosTimerSec > 0) {
      this.chaosTimerSec -= dt;
      if (this.chaosTimerSec <= 0) {
        this.activeChaosModifiers = {};
        this.activeChaosBanner = null;
        this.emitStateIfChanged(true);
      }
    }

    // Expression reset timer
    if (this.expressionTimerSec > 0) {
      this.expressionTimerSec -= dt;
      if (this.expressionTimerSec <= 0 && !this.isCharging && !this.isShooting && !this.levelCompleted) {
        this.expression = 'aiming';
        this.emitStateIfChanged();
      }
    }

    if (this.targetWobbleTimer > 0) {
      this.targetWobbleTimer = Math.max(0, this.targetWobbleTimer - dt);
    }

    // Keyboard aim + charge (from reliable window key state)
    if (!this.isShooting && !this.levelCompleted) {
      const fastStep = 54 * dt;
      const fineStep = 24 * dt;
      if (this.heldKeys.has('ArrowLeft')) this.adjustAngle(fastStep);
      if (this.heldKeys.has('ArrowRight')) this.adjustAngle(-fastStep);
      if (this.heldKeys.has('ArrowUp')) this.adjustAngle(fineStep);
      if (this.heldKeys.has('ArrowDown')) this.adjustAngle(-fineStep);
    }

    if (this.isCharging) {
      this.pressure = this.computeChargePressureNow();
      this.expression = this.pressure > 80 ? 'strain' : 'charging';
      this.chargeSoundCooldown -= dt;
      if (this.chargeSoundCooldown <= 0) {
        this.chargeSoundCooldown = 0.09;
        audioManager.playSfx('chargeTick', this.pressure / MAX_PRESSURE);
      }
      this.emitStateIfChanged();
    }

    if (this.bounceSoundCooldown > 0) {
      this.bounceSoundCooldown = Math.max(0, this.bounceSoundCooldown - dt);
    }

    // Step live physics stream
    if (this.isShooting) {
      const prevRings = this.streamSim.ringsPassed.size;
      const result = this.streamSim.update(dt);

      if (this.streamSim.ringsPassed.size > prevRings) {
        audioManager.playSfx('ring');
        audioManager.triggerVoice('trickRing');
        for (const rId of this.streamSim.ringsPassed) {
          gameBridge.emitTrickRing(rId);
        }
      }

      for (const sp of this.streamSim.splashEvents) {
        this.spawnSplash(sp.x, sp.y, sp.kind);
        if (sp.kind === 'hit') audioManager.playSfx('splashBucket');
        else if (sp.kind === 'bounce') {
          if (this.bounceSoundCooldown <= 0) {
            this.bounceSoundCooldown = 0.08;
            audioManager.playSfx('bounce', 0.9 + Math.random() * 0.35);
          }
        } else if (sp.kind === 'sun') {
          if (!this.isNight) {
            this.isNight = true;
            this.expression = 'shocked';
            this.expressionTimerSec = 1.6;
            this.drawBackground();
            audioManager.playSfx('chaos');
            audioManager.triggerVoice('sunNight', true);
            gameBridge.emitSunExtinguished();
            this.emitStateIfChanged(true);
          }
        } else if (sp.kind === 'secret') {
          audioManager.playSfx('secret');
          audioManager.triggerVoice('secret', true);
          this.secretCollectedThisRun = true;
          gameBridge.emitSecretFound();
        } else if (sp.kind === 'block') audioManager.playSfx('splashWall');
        else audioManager.playSfx('splashGround');
      }

      if (result) {
        this.handleShotFinished(result);
      }
    }

    // Update splash particles
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const p = this.splashes[i];
      p.life -= dt;
      p.vy += 450 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) {
        this.splashes.splice(i, 1);
      }
    }

    this.renderFrame();
  }

  private handleShotFinished(result: ShotResult): void {
    if (!this.level) return;
    this.isShooting = false;
    this.totalScore += result.scoreAwarded;

    // Save previous attempt ghost trajectory
    gameBridge.previousGhost = result.trajectory;

    if (result.hitTarget) {
      this.levelCompleted = true;
      this.expression = 'celebrate';
      this.targetWobbleTimer = 1.2;
      const stars = computeLevelStars(this.level, result, this.shotsUsed);

      if (result.hitBullseye) {
        audioManager.playSfx('bullseye');
        audioManager.triggerVoice('perfect', true);
      } else {
        audioManager.playSfx('splashBucket');
        audioManager.triggerVoice('hit', true);
      }

      this.spawnConfetti(result.landingPoint.x, result.landingPoint.y);
      this.emitStateIfChanged(true);
      gameBridge.emitShotComplete(result, stars, this.shotsUsed, this.totalScore);
      return;
    }

    // Missed or blocked
    this.expression = 'embarrassed';
    this.expressionTimerSec = 1.5;

    if (result.outcome === 'near-miss') {
      audioManager.triggerVoice('nearMiss', true);
    } else if (result.outcome === 'blocked') {
      audioManager.triggerVoice('blocked');
    } else {
      audioManager.triggerVoice('miss');
    }

    // Check chaos triggers after miss
    if (this.level.chaosEvents && this.shotsUsed < this.level.maxShots) {
      for (const ce of this.level.chaosEvents) {
        if (ce.triggerAfterShots === this.shotsUsed) {
          this.activateChaosEvent(ce.type, ce.durationSec, ce.magnitude, ce.warningText);
          break;
        }
      }
    }

    // Check failure
    if (this.shotsUsed >= this.level.maxShots) {
      audioManager.playSfx('fail');
      audioManager.triggerVoice('fail', true);
      this.emitStateIfChanged(true);
      gameBridge.emitLevelFail(this.shotsUsed);
      return;
    }

    this.emitStateIfChanged(true);
  }

  private activateChaosEvent(
    type: string,
    durationSec: number,
    magnitude: number,
    warningText: string
  ): void {
    this.chaosTimerSec = durationSec;
    this.activeChaosBanner = warningText;
    this.expression = 'shocked';
    this.expressionTimerSec = 1.4;
    if (type === 'gust' || type === 'fan-surge') {
      this.activeChaosModifiers = { extraWindX: magnitude };
    } else if (type === 'gravity-flip') {
      this.activeChaosModifiers = { gravityMultiplier: magnitude };
    } else if (type === 'platform-spin') {
      this.activeChaosModifiers = { extraObstacleSpinDegPerSec: magnitude };
    }
    audioManager.playSfx('chaos');
    audioManager.triggerVoice('chaos');
    gameBridge.emitChaosEvent(warningText);
    this.emitStateIfChanged(true);
  }

  private spawnSplash(
    x: number,
    y: number,
    kind: 'hit' | 'block' | 'ground' | 'secret' | 'sun' | 'bounce'
  ): void {
    if (gameBridge.settings?.reducedMotion) return;
    const streamHex = gameBridge.cosmetic?.streamColor ?? '#ffd60a';
    const baseColor =
      kind === 'sun'
        ? 0xe0fbfc
        : kind === 'hit'
        ? 0x2ec4b6
        : kind === 'secret'
        ? 0xffbe0b
        : hexToNum(streamHex);
    const rawCount =
      kind === 'sun' ? 24 : kind === 'hit' || kind === 'secret' ? 12 : kind === 'bounce' ? 3 : 5;
    const count =
      this.quality.tier === 'low'
        ? Math.max(2, Math.ceil(rawCount * 0.55))
        : this.quality.tier === 'medium'
        ? Math.max(2, Math.ceil(rawCount * 0.8))
        : rawCount;
    for (let i = 0; i < count; i++) {
      if (this.splashes.length >= this.quality.maxSplashes) {
        this.splashes.shift();
      }
      const ang = kind === 'sun' ? Math.random() * Math.PI * 2 : -Math.PI * Math.random();
      const spd =
        kind === 'sun'
          ? 70 + Math.random() * 210
          : kind === 'bounce'
          ? 40 + Math.random() * 90
          : 75 + Math.random() * 175;
      this.splashes.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (kind === 'sun' ? 0 : 40),
        life: kind === 'sun' ? 0.7 + Math.random() * 0.4 : kind === 'bounce' ? 0.24 : 0.4 + Math.random() * 0.28,
        maxLife: 1.1,
        color: baseColor,
        radius: kind === 'sun' ? 5.5 + Math.random() * 5 : kind === 'bounce' ? 2.1 : 2.6 + Math.random() * 2.4,
      });
    }
  }

  private spawnConfetti(x: number, y: number): void {
    if (gameBridge.settings?.reducedMotion) return;
    const colors = [0xffbe0b, 0xff006e, 0x00b4d8, 0x2ec4b6, 0x8338ec];
    const count = this.quality.confettiCount;
    for (let i = 0; i < count; i++) {
      if (this.splashes.length >= this.quality.maxSplashes) {
        this.splashes.shift();
      }
      const ang = -Math.PI + Math.random() * Math.PI * 2;
      const spd = 120 + Math.random() * 280;
      this.splashes.push({
        x,
        y: y - 10,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 160,
        life: 0.9 + Math.random() * 0.6,
        maxLife: 1.5,
        color: colors[i % colors.length],
        radius: 4 + Math.random() * 3,
      });
    }
  }

  private emitStateIfChanged(force = false): void {
    if (!this.level) return;
    const shotsRemaining = Math.max(0, this.level.maxShots - this.shotsUsed);
    const liveWind = getEffectiveGlobalWind(this.levelTimeSec, this.level.physics, this.activeChaosModifiers);
    const windRounded = Math.round(liveWind.x);
    const key = `${this.angleDeg.toFixed(1)}|${this.pressure.toFixed(0)}|${this.isCharging}|${this.isShooting}|${this.shotsUsed}|${this.totalScore}|${this.expression}|${this.activeChaosBanner}|${this.isNight}|${windRounded}`;
    if (!force && key === this.lastEmittedStateKey) return;
    this.lastEmittedStateKey = key;
    gameBridge.emitState({
      angleDeg: this.angleDeg,
      pressure: this.pressure,
      isCharging: this.isCharging,
      isShooting: this.isShooting,
      shotsUsed: this.shotsUsed,
      shotsRemaining,
      totalScore: this.totalScore,
      expression: this.expression,
      activeChaosBanner: this.activeChaosBanner,
      isNight: this.isNight,
      currentWindX: windRounded,
    });
  }

  // ================= CARTOON RENDERING =================
  private drawBackground(): void {
    if (!this.level) return;
    const theme = WORLD_THEMES[this.level.worldId];
    const g = this.bgGraphics;
    g.clear();

    const extLeft = -1000;
    const extWidth = WORLD_WIDTH + 2000;

    // Sky vertical gradient via crisp bands extending above & horizontally for EXPAND fullscreen
    const skyTopHex = this.isNight ? '#070b1e' : theme.skyTop;
    const skyBotHex = this.isNight ? '#1b264f' : theme.skyBottom;
    const top = Phaser.Display.Color.HexStringToColor(skyTopHex);
    const bot = Phaser.Display.Color.HexStringToColor(skyBotHex);
    g.fillStyle(top.color, 1);
    g.fillRect(extLeft, -1000, extWidth, 1002);

    const bands = this.quality.skyBands;
    const bandH = Math.ceil(GROUND_Y / bands);
    for (let i = 0; i < bands; i++) {
      const t = i / (bands - 1);
      const col = Phaser.Display.Color.Interpolate.ColorWithColor(top, bot, 100, t * 100);
      const hex = Phaser.Display.Color.GetColor(col.r, col.g, col.b);
      g.fillStyle(hex, 1);
      g.fillRect(extLeft, i * bandH, extWidth, bandH + 2);
    }

    // Starfield in Night Mode across full extended sky
    if (this.isNight) {
      const starCount = this.quality.starCount;
      for (let i = 0; i < starCount; i++) {
        const sx = ((i * 197 + 43) % (WORLD_WIDTH + 800)) - 400;
        const sy = ((i * 113 + 29) % (GROUND_Y - 120)) - 120;
        const sr = i % 4 === 0 ? 2.8 : 1.7;
        g.fillStyle(0xfff3b0, i % 3 === 0 ? 0.95 : 0.7);
        g.fillCircle(sx, sy, sr);
      }
    }

    // World-specific horizon scenery (extended left & right for full-screen monitors)
    if (this.level.worldId <= 2) {
      g.fillStyle(this.isNight ? 0x1b4332 : 0x40916c, this.isNight ? 0.65 : 0.35);
      g.fillCircle(-180, GROUND_Y + 60, 230);
      g.fillCircle(240, GROUND_Y + 60, 220);
      g.fillCircle(720, GROUND_Y + 80, 260);
      g.fillCircle(1140, GROUND_Y + 50, 200);
      g.fillCircle(1560, GROUND_Y + 60, 240);
      g.fillStyle(this.isNight ? 0x4a3b32 : 0x8d6e63, this.isNight ? 0.45 : 0.28);
      for (let x = -500; x < WORLD_WIDTH + 500; x += 48) {
        g.fillRect(x, GROUND_Y - 34, 14, 34);
      }
      g.fillRect(extLeft, GROUND_Y - 22, extWidth, 6);
    } else {
      g.fillStyle(this.isNight ? 0x0f172a : hexToNum(theme.buildingColor), this.isNight ? 0.65 : 0.24);
      for (let i = -4; i < 16; i++) {
        const bx = i * 115 + 10;
        const bh = 80 + ((Math.abs(i) * 53 + this.level.worldId * 29) % 130);
        g.fillRect(bx, GROUND_Y - bh, 92, bh);
        if (this.isNight) {
          g.fillStyle(0xffd166, 0.7);
          for (let wy = GROUND_Y - bh + 16; wy < GROUND_Y - 20; wy += 28) {
            g.fillRect(bx + 18, wy, 12, 14);
            g.fillRect(bx + 54, wy, 12, 14);
          }
          g.fillStyle(0x0f172a, 0.65);
        }
      }
    }

    // Sun (Day) or Crescent Moon (Night!)
    if (this.isNight) {
      g.fillStyle(0xcbd5e1, 0.2);
      g.fillCircle(SUN_POS.x, SUN_POS.y, 58);
      g.fillStyle(0xf8fafc, 0.96);
      g.fillCircle(SUN_POS.x, SUN_POS.y, 34);
      g.fillStyle(0x0b122b, 1);
      g.fillCircle(SUN_POS.x + 14, SUN_POS.y - 8, 28);
    } else {
      g.fillStyle(hexToNum(theme.accentColor), 0.35);
      g.fillCircle(SUN_POS.x, SUN_POS.y, 62);
      g.fillStyle(hexToNum(theme.accentColor), 0.9);
      g.fillCircle(SUN_POS.x, SUN_POS.y, 38);
    }

    // Ground & grass strip extending full-screen edge to edge
    g.fillStyle(this.isNight ? 0x1b4332 : hexToNum(theme.groundColor), 1);
    g.fillRect(extLeft, GROUND_Y, extWidth, WORLD_HEIGHT - GROUND_Y + 1000);
    g.lineStyle(4, 0x1e1b2e, 1);
    g.lineBetween(extLeft, GROUND_Y, extLeft + extWidth, GROUND_Y);
  }

  private isObstacleStatic(obs: LevelConfig['obstacles'][number]): boolean {
    return (
      !(obs.moveRange && obs.moveSpeed) &&
      !obs.rotationSpeedDeg &&
      !obs.togglePeriodSec
    );
  }

  private drawStaticWorld(): void {
    const sg = this.staticWorldGraphics;
    sg.clear();
    if (!this.level) return;
    const theme = WORLD_THEMES[this.level.worldId];

    for (const obs of this.level.obstacles) {
      if (!this.isObstacleStatic(obs)) continue;
      const rotRad = ((obs.rotationDeg ?? 0) * Math.PI) / 180;
      const baseHex =
        obs.kind === 'rotating-bar'
          ? 0xe76f51
          : obs.kind === 'moving-platform'
          ? 0x0077b6
          : obs.kind === 'barrier'
          ? 0xff4d6d
          : hexToNum(theme.buildingColor);

      this.drawRotatedRect(sg, obs.x, obs.y, obs.width, obs.height, rotRad, baseHex, 1);

      if (obs.kind === 'building' && obs.width >= 48 && obs.height >= 90) {
        sg.fillStyle(0xffe9a8, 0.75);
        const cols = Math.max(1, Math.floor((obs.width - 16) / 26));
        const rows = Math.max(1, Math.floor((obs.height - 24) / 36));
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const wx = obs.x - (cols - 1) * 12 + c * 24 - 6;
            const wy = obs.y - obs.height / 2 + 16 + r * 32;
            sg.fillRoundedRect(wx, wy, 12, 16, 3);
          }
        }
      }
    }
  }

  private renderFrame(): void {
    if (!this.level) return;
    const theme = WORLD_THEMES[this.level.worldId];
    const wg = this.worldGraphics;
    wg.clear();

    // 1. Drifting cartoon clouds + Global Wind Streaks
    wg.fillStyle(0xffffff, 0.72);
    for (const c of this.clouds) {
      wg.fillCircle(c.x, c.y, 24 * c.scale);
      wg.fillCircle(c.x + 22 * c.scale, c.y - 8 * c.scale, 20 * c.scale);
      wg.fillCircle(c.x + 42 * c.scale, c.y + 2 * c.scale, 18 * c.scale);
    }

    const globalWind = getEffectiveGlobalWind(this.levelTimeSec, this.level.physics, this.activeChaosModifiers);
    if (Math.abs(globalWind.x) > 12) {
      const dirSign = globalWind.x > 0 ? 1 : -1;
      const windSpeed = clamp(Math.abs(globalWind.x) * 0.85, 60, 420);
      const streakCount = this.quality.windStreaks;
      wg.lineStyle(2.5, this.isNight ? 0x90e0ef : 0xffffff, 0.45);
      for (let i = 0; i < streakCount; i++) {
        const rawX = ((this.levelTimeSec * windSpeed * dirSign + i * 175) % (WORLD_WIDTH + 140) + WORLD_WIDTH + 140) % (WORLD_WIDTH + 140) - 70;
        const wy = 90 + (i % 4) * 95;
        const len = 32 + (Math.abs(globalWind.x) / 20);
        wg.lineBetween(rawX, wy, rawX + len * dirSign, wy);
        // Tiny wind tip arrow
        wg.lineBetween(rawX + len * dirSign, wy, rawX + (len - 6) * dirSign, wy - 4);
        wg.lineBetween(rawX + len * dirSign, wy, rawX + (len - 6) * dirSign, wy + 4);
      }
    }

    // 2. Airflow & fan zones (with crisp directional arrows & pulsing fan blades)
    for (const zone of this.level.airflowZones) {
      const x0 = zone.x - zone.width / 2;
      const y0 = zone.y - zone.height / 2;
      const pulseScale =
        zone.pulsing && zone.pulsePeriodSec && zone.pulsePeriodSec > 0
          ? 0.45 + 0.55 * Math.sin((2 * Math.PI * this.levelTimeSec) / zone.pulsePeriodSec)
          : 1;
      wg.fillStyle(0x00b4d8, 0.1 + 0.1 * pulseScale);
      wg.fillRoundedRect(x0, y0, zone.width, zone.height, 14);
      wg.lineStyle(2.5, 0x00b4d8, 0.35 + 0.35 * pulseScale);
      wg.strokeRoundedRect(x0, y0, zone.width, zone.height, 14);

      const mag = Math.hypot(zone.forceX, zone.forceY) || 1;
      const ux = zone.forceX / mag;
      const uy = zone.forceY / mag;
      const pxPerp = -uy;
      const pyPerp = ux;
      wg.lineStyle(3, 0xe0fbfc, 0.65 + 0.3 * pulseScale);
      for (let s = 0; s < 5; s++) {
        const phase = ((this.levelTimeSec * (1.2 + 0.8 * pulseScale) + s * 0.2) % 1) - 0.5;
        const sx = zone.x + ((s - 2) * zone.width * 0.16) + ux * phase * 46;
        const sy = zone.y + ((s % 2 === 0 ? -1 : 1) * zone.height * 0.16) + uy * phase * 46;
        const tipX = sx + ux * 16;
        const tipY = sy + uy * 16;
        wg.lineBetween(sx - ux * 14, sy - uy * 14, tipX, tipY);
        // Arrowhead showing true force direction
        wg.lineBetween(tipX, tipY, tipX - ux * 7 + pxPerp * 5, tipY - uy * 7 + pyPerp * 5);
        wg.lineBetween(tipX, tipY, tipX - ux * 7 - pxPerp * 5, tipY - uy * 7 - pyPerp * 5);
      }

      // Cartoon 4-blade fan hub icon
      const fanY = zone.y + zone.height / 2 - 16;
      wg.fillStyle(0x1e1b2e, 0.9);
      wg.fillCircle(zone.x, fanY, 13);
      const bladeAngle = this.levelTimeSec * (7 + 5 * pulseScale);
      wg.lineStyle(3, 0xffbe0b, 1);
      wg.lineBetween(
        zone.x - Math.cos(bladeAngle) * 10,
        fanY - Math.sin(bladeAngle) * 10,
        zone.x + Math.cos(bladeAngle) * 10,
        fanY + Math.sin(bladeAngle) * 10
      );
      wg.lineBetween(
        zone.x - Math.cos(bladeAngle + Math.PI / 2) * 10,
        fanY - Math.sin(bladeAngle + Math.PI / 2) * 10,
        zone.x + Math.cos(bladeAngle + Math.PI / 2) * 10,
        fanY + Math.sin(bladeAngle + Math.PI / 2) * 10
      );
    }

    // 3. Ghost trajectories (Rival Best = Gold dashed, Previous Attempt = Blue dashed)
    if (gameBridge.rivalGhost.length > 1) {
      this.drawDashedTrajectory(wg, gameBridge.rivalGhost, 0xffbe0b, 0.45);
    }
    if (gameBridge.previousGhost.length > 1) {
      this.drawDashedTrajectory(wg, gameBridge.previousGhost, 0x00b4d8, 0.45);
    }

    // 4. Short aiming preview arc while aiming/charging
    if (!this.isShooting && !this.levelCompleted && gameBridge.settings?.showTrajectoryHint !== false) {
      this.drawAimPreview(wg);
    }

    // 5. Trick rings
    for (const ring of this.level.trickRings) {
      const passed = this.streamSim.ringsPassed.has(ring.id);
      wg.lineStyle(5, passed ? 0x2ec4b6 : 0xffbe0b, 0.95);
      wg.strokeCircle(ring.x, ring.y, ring.radius);
      wg.lineStyle(2, 0x1e1b2e, 0.8);
      wg.strokeCircle(ring.x, ring.y, ring.radius + 3);
    }

    // 6. Dynamic Obstacles (static obstacles live in staticWorldGraphics)
    for (const obs of this.level.obstacles) {
      if (this.isObstacleStatic(obs)) continue;
      const dyn = getObstacleStateAtTime(obs, this.levelTimeSec);
      const extraSpin =
        obs.rotationSpeedDeg && this.activeChaosModifiers.extraObstacleSpinDegPerSec
          ? this.levelTimeSec * this.activeChaosModifiers.extraObstacleSpinDegPerSec
          : 0;
      const rotRad = ((dyn.rotationDeg + extraSpin) * Math.PI) / 180;

      const baseHex =
        obs.kind === 'rotating-bar'
          ? 0xe76f51
          : obs.kind === 'moving-platform'
          ? 0x0077b6
          : obs.kind === 'barrier'
          ? 0xff4d6d
          : hexToNum(theme.buildingColor);

      const alpha = dyn.active ? 1 : 0.18;
      this.drawRotatedRect(wg, dyn.x, dyn.y, dyn.width, dyn.height, rotRad, baseHex, alpha);

      // Decorative windows on buildings
      if (obs.kind === 'building' && dyn.width >= 48 && dyn.height >= 90) {
        wg.fillStyle(0xffe9a8, 0.75);
        const cols = Math.max(1, Math.floor((dyn.width - 16) / 26));
        const rows = Math.max(1, Math.floor((dyn.height - 24) / 36));
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const wx = dyn.x - (cols - 1) * 12 + c * 24 - 6;
            const wy = dyn.y - dyn.height / 2 + 16 + r * 32;
            wg.fillRoundedRect(wx, wy, 12, 16, 3);
          }
        }
      }

      if (obs.kind === 'rotating-bar') {
        wg.fillStyle(0xffbe0b, 1);
        wg.fillCircle(dyn.x, dyn.y, 8);
        wg.lineStyle(2, 0x1e1b2e, 1);
        wg.strokeCircle(dyn.x, dyn.y, 8);
      }
    }

    // 7. Secret Target (golden pot)
    if (this.level.secretTarget && !this.secretCollectedThisRun) {
      this.drawBucket(wg, this.level.secretTarget, true);
    }

    // 8. Primary Target Bucket
    this.drawBucket(wg, this.level.target, false);

    // 9. Character ("Chintu")
    this.drawCharacter();

    // 10. Live stream & splash particles
    this.drawStream();
    this.drawSplashes();
  }

  private drawRotatedRect(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    w: number,
    h: number,
    rad: number,
    fillColor: number,
    alpha: number
  ): void {
    const hw = w / 2;
    const hh = h / 2;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const pts = [
      { x: cx + (-hw * cos - -hh * sin), y: cy + (-hw * sin + -hh * cos) },
      { x: cx + (hw * cos - -hh * sin), y: cy + (hw * sin + -hh * cos) },
      { x: cx + (hw * cos - hh * sin), y: cy + (hw * sin + hh * cos) },
      { x: cx + (-hw * cos - hh * sin), y: cy + (-hw * sin + hh * cos) },
    ];
    g.fillStyle(fillColor, alpha);
    g.fillPoints(pts, true);
    g.lineStyle(3, 0x1e1b2e, alpha);
    g.strokePoints(pts, true);
  }

  private drawBucket(
    g: Phaser.GameObjects.Graphics,
    target: LevelConfig['target'],
    isSecret: boolean
  ): void {
    const dyn = getTargetStateAtTime(target, this.levelTimeSec);
    const wobble =
      !isSecret && this.targetWobbleTimer > 0
        ? Math.sin(this.targetWobbleTimer * 24) * 5 * this.targetWobbleTimer
        : 0;
    const x = dyn.x + wobble;
    const y = dyn.y;
    const topY = y - dyn.height / 2;
    const botY = y + dyn.height / 2;
    const halfTop = dyn.width / 2;
    const halfBot = dyn.width * 0.37;

    const bodyPts = [
      { x: x - halfTop, y: topY },
      { x: x + halfTop, y: topY },
      { x: x + halfBot, y: botY },
      { x: x - halfBot, y: botY },
    ];
    g.fillStyle(isSecret ? 0xffbe0b : 0xff4d6d, 1);
    g.fillPoints(bodyPts, true);

    // Center white arcade stripe
    g.fillStyle(0xffffff, 0.92);
    g.fillRect(x - dyn.width * 0.14, topY + 6, dyn.width * 0.28, dyn.height - 12);

    g.lineStyle(3, 0x1e1b2e, 1);
    g.strokePoints(bodyPts, true);

    // Top rim
    g.fillStyle(isSecret ? 0xffe066 : 0xffffff, 1);
    g.fillRoundedRect(x - halfTop - 4, topY - 5, dyn.width + 8, 10, 5);
    g.strokeRoundedRect(x - halfTop - 4, topY - 5, dyn.width + 8, 10, 5);

    // Bullseye zone marker inside rim
    g.fillStyle(0x2ec4b6, 0.95);
    g.fillRoundedRect(x - dyn.bullseyeRadius, topY - 3, dyn.bullseyeRadius * 2, 6, 3);
  }

  private drawDashedTrajectory(
    g: Phaser.GameObjects.Graphics,
    pts: TrajectoryPoint[],
    color: number,
    alpha: number
  ): void {
    g.fillStyle(color, alpha);
    for (let i = 0; i < pts.length; i += 2) {
      g.fillCircle(pts[i].x, pts[i].y, 3);
    }
  }

  private drawAimPreview(g: Phaser.GameObjects.Graphics): void {
    if (!this.level) return;
    const isDynamicWind =
      Boolean(this.level.physics.gustPeriodSec) ||
      this.level.airflowZones.some((z) => z.pulsing);
    const timeBucket = isDynamicWind ? Math.floor(this.levelTimeSec * 12) : 0;
    const key = `${this.level.id}|${this.angleDeg.toFixed(2)}|${this.pressure.toFixed(1)}|${this.activeChaosBanner ?? ''}|${timeBucket}`;

    if (key !== this.cachedAimKey) {
      this.cachedAimKey = key;
      const nozzle = getNozzlePosition(this.level.playerPos, this.angleDeg);
      const vel = computeLaunchVelocity(this.angleDeg, this.pressure);
      let sim = { x: nozzle.x, y: nozzle.y, vx: vel.x, vy: vel.y };
      const pts: { x: number; y: number }[] = [];
      const steps = 28;
      const stepDt = 1 / 60;
      for (let i = 1; i <= steps; i++) {
        sim = stepPhysicsParticle(
          sim,
          this.levelTimeSec + i * stepDt,
          stepDt,
          this.level.physics,
          this.level.airflowZones,
          this.activeChaosModifiers
        );
        if (i % 3 === 0) {
          pts.push({ x: sim.x, y: sim.y });
        }
      }
      this.cachedAimPoints = pts;
    }

    const total = this.cachedAimPoints.length;
    for (let i = 0; i < total; i++) {
      const pt = this.cachedAimPoints[i];
      const alpha = 0.85 * (1 - (i + 1) / (total + 2));
      g.fillStyle(0x1e1b2e, alpha);
      g.fillCircle(pt.x, pt.y, 4.2);
      g.fillStyle(0xffbe0b, alpha);
      g.fillCircle(pt.x, pt.y, 2.5);
    }
  }

  private drawCharacter(): void {
    if (!this.level) return;
    const animated =
      this.isShooting || this.expression === 'strain' || this.expression === 'celebrate';
    const cos = gameBridge.cosmetic ?? {
      shirtColor: '#111827',
      hatColor: '#111827',
      streamColor: '#ffd60a',
    };
    if (!animated) {
      const drawKey = `${this.level.id}|${this.angleDeg.toFixed(2)}|${this.pressure.toFixed(0)}|${this.expression}|${this.levelCompleted}|${cos.shirtColor}|${cos.hatColor}`;
      if (drawKey === this.lastCharDrawKey) return;
      this.lastCharDrawKey = drawKey;
    } else {
      this.lastCharDrawKey = '';
    }

    const cg = this.characterGraphics;
    cg.clear();
    const stickColor = hexToNum(cos.shirtColor);
    const hairColor = hexToNum(cos.hatColor);

    const px = this.level.playerPos.x;
    const py = this.level.playerPos.y;
    const facingLeft = this.angleDeg > 90;
    const dir = facingLeft ? -1 : 1;

    // Upper body lean responds directly to aim angle
    const normElev = facingLeft ? 180 - this.angleDeg : this.angleDeg;
    const leanRad = (42 - normElev) * 0.005 * dir;
    const jitterX = this.expression === 'strain' ? Math.sin(this.levelTimeSec * 45) * 2.5 : 0;
    const bounceY =
      this.expression === 'celebrate' ? Math.abs(Math.sin(this.levelTimeSec * 10)) * -18 : 0;

    const baseX = px + jitterX;
    const baseY = py + bounceY;

    // Ground shadow
    cg.fillStyle(0x1e1b2e, 0.22);
    cg.fillEllipse(px, py + 2, 58, 10);

    // Bigger Stickman Proportions (~1.42x larger!)
    const hipX = baseX;
    const hipY = baseY - 28;
    const shoulderX = baseX + Math.sin(leanRad) * 34;
    const shoulderY = baseY - 78;
    const neckX = baseX + Math.sin(leanRad) * 42;
    const neckY = baseY - 90;

    // Stick legs (splayed like the sketch)
    cg.lineStyle(5, stickColor, 1);
    cg.lineBetween(hipX, hipY, baseX - 22, baseY);
    cg.lineBetween(hipX, hipY, baseX + 22, baseY);

    // Vertical stick spine
    cg.lineBetween(hipX, hipY, neckX, neckY);

    // Back arm angled down-back
    cg.lineBetween(shoulderX, shoulderY, shoulderX - 27 * dir, shoulderY + 32);

    // Nozzle / Stick pointer anchored near lower torso & pointing along angleDeg
    const nozzle = getNozzlePosition(this.level.playerPos, this.angleDeg);
    const rad = (this.angleDeg * Math.PI) / 180;
    const ux = Math.cos(rad);
    const uy = -Math.sin(rad);
    const shootPump = this.isShooting ? Math.sin(this.levelTimeSec * 26) * 5 : 0;
    const nozzleRootX = baseX + Math.sin(leanRad) * 10;
    const nozzleRootY = baseY - 40;
    const nozzleTipX = nozzle.x + ux * shootPump;
    const nozzleTipY = nozzle.y + uy * shootPump * 0.5;

    cg.lineStyle(5, stickColor, 1);
    cg.lineBetween(nozzleRootX, nozzleRootY, nozzleTipX, nozzleTipY);

    // Front Aiming Arm & Moving Hand (moves with aim angle AND animates actively while firing!)
    const handOscX = this.isShooting ? Math.sin(this.levelTimeSec * 26) * 6 * dir : 0;
    const handOscY = this.isShooting ? Math.cos(this.levelTimeSec * 26) * 5 : 0;
    const gripX = nozzleRootX + (nozzleTipX - nozzleRootX) * 0.78 + handOscX;
    const gripY = nozzleRootY + (nozzleTipY - nozzleRootY) * 0.78 + handOscY;
    const elbowX = (shoulderX + gripX) * 0.5 + 10 * dir;
    const elbowY = (shoulderY + gripY) * 0.5 + 4;

    cg.lineStyle(4.8, stickColor, 1);
    cg.lineBetween(shoulderX, shoulderY, elbowX, elbowY);
    cg.lineBetween(elbowX, elbowY, gripX, gripY);
    cg.fillStyle(stickColor, 1);
    cg.fillCircle(gripX, gripY, 5);

    // Bigger Round Stickman Head (white fill with bold black outline)
    const headR = 25;
    const headX = neckX + Math.sin(leanRad) * 10;
    const headY = neckY - headR;
    cg.fillStyle(0xffffff, 0.98);
    cg.fillCircle(headX, headY, headR);
    cg.lineStyle(4.8, stickColor, 1);
    cg.strokeCircle(headX, headY, headR);

    // Flat-top swept-back pompadour hair matching the uploaded sketch
    const hairTopY = headY - headR - 15;
    const hairBaseY = headY - headR + 5;
    const backX = headX - 20 * dir;
    const topBackX = headX - 24 * dir;
    const tipHairX = headX + 34 * dir;
    const frontCurveX = headX + 16 * dir;

    cg.fillStyle(0xffffff, 0.96);
    const hairPoly = [
      { x: backX, y: hairBaseY },
      { x: topBackX, y: hairTopY },
      { x: tipHairX, y: hairTopY },
      { x: frontCurveX, y: hairBaseY },
    ];
    cg.fillPoints(hairPoly, true);
    cg.lineStyle(4.2, hairColor, 1);
    cg.strokePoints(hairPoly, true);
    for (let s = -2; s <= 1; s++) {
      const hx = headX + s * 8.5 * dir;
      cg.lineBetween(hx, hairTopY + 2, hx + 2 * dir, hairBaseY - 2);
    }

    // Stickman Face (2 round eyes, vertical line nose, expressive mouth)
    const leftEyeX = headX - 8.5;
    const rightEyeX = headX + 8.5;
    const eyeY = headY - 5;
    cg.lineStyle(3.2, stickColor, 1);

    if (this.expression === 'embarrassed') {
      cg.lineBetween(leftEyeX - 4, eyeY - 4, leftEyeX + 4, eyeY + 4);
      cg.lineBetween(leftEyeX + 4, eyeY - 4, leftEyeX - 4, eyeY + 4);
      cg.lineBetween(rightEyeX - 4, eyeY - 4, rightEyeX + 4, eyeY + 4);
      cg.lineBetween(rightEyeX + 4, eyeY - 4, rightEyeX - 4, eyeY + 4);
    } else if (this.expression === 'strain' || this.expression === 'shocked') {
      cg.strokeCircle(leftEyeX, eyeY, 5.5);
      cg.strokeCircle(rightEyeX, eyeY, 5.5);
      cg.fillStyle(0x00b4d8, 1);
      cg.fillCircle(headX - 21 * dir, headY - 8, 3.6);
    } else {
      cg.strokeCircle(leftEyeX, eyeY, 4.4);
      cg.strokeCircle(rightEyeX, eyeY, 4.4);
    }

    // Small vertical nose line in the middle
    cg.lineStyle(3.2, stickColor, 1);
    cg.lineBetween(headX, headY + 1, headX, headY + 7);

    // Smile or O-mouth
    if (this.expression === 'strain' || this.expression === 'shocked') {
      cg.strokeCircle(headX, headY + 14, 4.6);
    } else if (this.expression === 'embarrassed') {
      cg.lineBetween(headX - 8, headY + 15, headX + 8, headY + 12);
    } else {
      cg.beginPath();
      cg.arc(headX, headY + 8, 10.5, 0.25, Math.PI - 0.25, false);
      cg.strokePath();
    }

    // Bold Cartoon Aiming Arrow (scales & color-shifts with pressure!)
    if (!this.isShooting && !this.levelCompleted) {
      const arrowLen = 54 + (this.pressure / 100) * 68;
      const shaftEndLen = arrowLen - 18;
      const tipX = nozzle.x + ux * arrowLen;
      const tipY = nozzle.y + uy * arrowLen;
      const baseTipX = nozzle.x + ux * shaftEndLen;
      const baseTipY = nozzle.y + uy * shaftEndLen;
      const perpX = -uy;
      const perpY = ux;

      const arrowColor =
        this.pressure > 80 ? 0xff4d6d : this.pressure > 45 ? 0xffbe0b : 0x00b4d8;

      cg.lineStyle(10, 0x1e1b2e, 1);
      cg.lineBetween(nozzle.x, nozzle.y, baseTipX, baseTipY);
      cg.lineStyle(5, arrowColor, 1);
      cg.lineBetween(nozzle.x, nozzle.y, baseTipX, baseTipY);

      const headPts = [
        { x: tipX, y: tipY },
        { x: baseTipX + perpX * 12, y: baseTipY + perpY * 12 },
        { x: baseTipX - perpX * 12, y: baseTipY - perpY * 12 },
      ];
      cg.fillStyle(arrowColor, 1);
      cg.fillPoints(headPts, true);
      cg.lineStyle(3, 0x1e1b2e, 1);
      cg.strokePoints(headPts, true);
    }
  }

  private drawStream(): void {
    const sg = this.streamGraphics;
    sg.clear();
    if (!this.streamSim.active && this.streamSim.droplets.length === 0) return;

    const streamHex = gameBridge.cosmetic?.streamColor ?? '#ffd60a';
    const color = hexToNum(streamHex);
    const droplets = this.streamSim.droplets;
    if (droplets.length === 0) return;

    const nozzle = this.level ? getNozzlePosition(this.level.playerPos, this.angleDeg) : null;
    const pressureFactor = 0.85 + (this.pressure / 100) * 0.32;

    // 1. Thick flowing water stream: outer translucent wet sheen + pulsing tapered liquid segments
    let prevX = 0;
    let prevY = 0;
    let prevId = -1;
    let hasPrev = false;

    for (let i = droplets.length - 1; i >= 0; i--) {
      const drop = droplets[i];
      if (!drop.alive || drop.bounces > 0) {
        hasPrev = false;
        continue;
      }

      const x = drop.state.x;
      const y = drop.state.y;
      const speed = Math.hypot(drop.state.vx, drop.state.vy) || 1;
      const ux = drop.state.vx / speed;
      const uy = drop.state.vy / speed;

      // Natural fluid pulse + gentle tapering along flight (thicker at origin, beading toward tip)
      const pulse = Math.sin(drop.id * 1.15 - this.levelTimeSec * 26) * 1.05;
      const taper = clamp(1 - drop.ageSec * 0.34, 0.48, 1.0);
      const thick = clamp((7.4 * taper + pulse) * pressureFactor, 3.2, 10.2);

      // Anchor smoothly to nozzle only while the newest droplet is still right at the tip
      if (!hasPrev && nozzle && (x - nozzle.x) * (x - nozzle.x) + (y - nozzle.y) * (y - nozzle.y) <= 44 * 44) {
        sg.lineStyle(thick + 3.2, color, 0.25);
        sg.lineBetween(nozzle.x, nozzle.y, x, y);
        sg.lineStyle(thick * 0.92, color, 0.88);
        sg.lineBetween(nozzle.x, nozzle.y, x, y);
        // Minimal pressurized mist fleck right at nozzle emission
        if (this.quality.tier !== 'low') {
          const jitter = Math.sin(this.levelTimeSec * 38 + drop.id) * 5;
          sg.fillStyle(color, 0.55);
          sg.fillCircle(nozzle.x + ux * 12 - uy * jitter, nozzle.y + uy * 12 + ux * jitter, 1.6);
        }
      }

      // Join cohesive liquid body (break near the leading 4 droplets so the front beads into drops)
      const isBreakingTip = i <= 3;
      if (hasPrev && !isBreakingTip) {
        const distSq = (x - prevX) * (x - prevX) + (y - prevY) * (y - prevY);
        if (Math.abs(prevId - drop.id) <= 2 && distSq <= 48 * 48) {
          // Soft translucent outer liquid edge
          sg.lineStyle(thick + 3.0, color, 0.24);
          sg.lineBetween(prevX, prevY, x, y);
          // Thick liquid core
          sg.lineStyle(thick * 0.88, color, 0.9);
          sg.lineBetween(prevX, prevY, x, y);
          // Organic swollen liquid bead at joint so stream reads as thick fluid, not a flat pipe
          sg.fillStyle(color, 0.92);
          sg.fillCircle(x, y, thick * 0.48);

          // Intermittent flowing water glint (not a continuous rigid center line)
          if (drop.id % 3 === 0) {
            sg.lineStyle(Math.max(1.4, thick * 0.28), 0xfffce8, 0.65);
            sg.lineBetween(prevX, prevY - thick * 0.14, x, y - thick * 0.14);
          }
        }
      } else {
        // Beading front / detaching liquid droplets
        const beadR = clamp(thick * 0.48, 2.2, 4.6);
        const tail = clamp(speed * 0.013, 3, 10);
        sg.lineStyle(beadR * 1.35, color, 0.45);
        sg.lineBetween(x - ux * tail, y - uy * tail, x, y);
        sg.fillStyle(color, 0.92);
        sg.fillCircle(x, y, beadR);
        sg.fillStyle(0xfffbe6, 0.72);
        sg.fillCircle(x - beadR * 0.25, y - beadR * 0.25, beadR * 0.34);
      }

      prevX = x;
      prevY = y;
      prevId = drop.id;
      hasPrev = true;
    }

    // 2. Bounced liquid spray & tapering velocity-stretched beads
    for (let i = 0; i < droplets.length; i++) {
      const drop = droplets[i];
      if (!drop.alive || drop.bounces === 0) continue;

      const x = drop.state.x;
      const y = drop.state.y;
      const bounceAge = drop.ageSec - (drop.bouncedAtSec ?? drop.ageSec);
      const fade = i === 0 ? 0.9 : clamp(1 - bounceAge / 0.58, 0.12, 0.92);
      const r = clamp(3.6 - drop.bounces * 0.75, 1.7, 3.6) * (0.55 + 0.45 * fade);
      const speed = Math.hypot(drop.state.vx, drop.state.vy);
      if (speed > 65) {
        const stretch = clamp(speed * 0.015, 2, 9);
        const ux = drop.state.vx / speed;
        const uy = drop.state.vy / speed;
        sg.lineStyle(r * 1.45, color, 0.65 * fade);
        sg.lineBetween(x - ux * stretch, y - uy * stretch, x, y);
      }
      sg.fillStyle(color, 0.9 * fade);
      sg.fillCircle(x, y, r);
      sg.fillStyle(0xfff9db, 0.75 * fade);
      sg.fillCircle(x - r * 0.25, y - r * 0.25, r * 0.36);
    }
  }

  private drawSplashes(): void {
    const fg = this.fxGraphics;
    fg.clear();
    for (const p of this.splashes) {
      const alpha = clamp(p.life / p.maxLife, 0, 1);
      fg.fillStyle(p.color, alpha);
      fg.fillCircle(p.x, p.y, p.radius);
    }
  }
}
