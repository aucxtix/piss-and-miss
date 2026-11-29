import {
  AirflowZone,
  ObstacleConfig,
  PhysicsEnvironment,
  ShotResult,
  TargetConfig,
  TrickRing,
  Vec2,
} from '../types/game';
import {
  BOUNCE_RESTITUTION,
  FIXED_DT,
  GROUND_Y,
  MAX_BOUNCES,
  MAX_SIM_TIME,
  SUN_POS,
  SUN_RADIUS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './constants';
import {
  clamp,
  getObstacleStateAtTime,
  getTargetStateAtTime,
  segmentIntersectsBox,
  segmentIntersectsCircle,
} from './geometry';
import {
  ActiveChaosModifiers,
  calculateShotScore,
  computeLaunchVelocity,
  evaluateTargetIntersection,
  getNozzlePosition,
  ParticleStepState,
  reflectParticleOnBounce,
  stepPhysicsParticle,
} from './simulator';

export interface LiveDroplet {
  id: number;
  state: ParticleStepState;
  prevX: number;
  prevY: number;
  alive: boolean;
  ageSec: number;
  bounces: number;
  bouncedAtSec?: number;
  trail: Vec2[];
}

export interface StreamSimConfig {
  playerPos: Vec2;
  angleDeg: number;
  pressure: number;
  physics: PhysicsEnvironment;
  obstacles: ObstacleConfig[];
  airflowZones: AirflowZone[];
  target: TargetConfig;
  secretTarget?: TargetConfig;
  trickRings: TrickRing[];
  startTimeSec: number;
  shotsUsedBeforeThis: number;
  parPressureMax?: number;
  chaosModifiers?: ActiveChaosModifiers;
  sunActive?: boolean;
  maxDroplets?: number;
}

/**
 * Real-time fixed-timestep stream simulator for Phaser rendering.
 * Uses the exact same `stepPhysicsParticle` and swept segment collisions
 * as the deterministic `simulateShot` solver, accumulated in `FIXED_DT` steps
 * so gameplay physics are 100% frame-rate independent.
 */
export class LiveStreamSession {
  public readonly droplets: LiveDroplet[] = [];
  public readonly ringsPassed = new Set<string>();
  public active = false;
  public finished = false;
  public elapsedSec = 0;
  public hitTarget = false;
  public hitBullseye = false;
  public hitSecretTarget = false;
  public hitSun = false;
  public rimHit = false;
  public blockedById?: string;
  public closestDist = Infinity;
  public landingPoint: Vec2 = { x: 0, y: 0 };
  public splashEvents: {
    x: number;
    y: number;
    kind: 'hit' | 'block' | 'ground' | 'secret' | 'sun' | 'bounce';
  }[] = [];

  private accumulatorSec = 0;
  private spawnTimerSec = 0;
  private spawnedCount = 0;
  private maxDroplets = 26;
  private leadFirstImpact = false;
  private leadEnded = false;
  private postLeadTimerSec = 0;
  private nextId = 1;
  private config: StreamSimConfig | null = null;
  private leadTrajectory: { x: number; y: number; t: number }[] = [];

  public start(config: StreamSimConfig): void {
    this.reset();
    this.config = config;
    this.active = true;
    this.maxDroplets = config.maxDroplets ?? 56;
    this.spawnDroplet();
  }

  public reset(): void {
    this.droplets.length = 0;
    this.ringsPassed.clear();
    this.active = false;
    this.finished = false;
    this.elapsedSec = 0;
    this.accumulatorSec = 0;
    this.spawnTimerSec = 0;
    this.spawnedCount = 0;
    this.leadFirstImpact = false;
    this.leadEnded = false;
    this.postLeadTimerSec = 0;
    this.hitTarget = false;
    this.hitBullseye = false;
    this.hitSecretTarget = false;
    this.hitSun = false;
    this.rimHit = false;
    this.blockedById = undefined;
    this.closestDist = Infinity;
    this.landingPoint = { x: 0, y: 0 };
    this.splashEvents.length = 0;
    this.leadTrajectory.length = 0;
    this.config = null;
  }

  private spawnDroplet(): void {
    if (!this.config || this.spawnedCount >= this.maxDroplets) return;
    const nozzle = getNozzlePosition(this.config.playerPos, this.config.angleDeg);
    const vel = computeLaunchVelocity(this.config.angleDeg, this.config.pressure);

    const drop: LiveDroplet = {
      id: this.nextId++,
      state: { x: nozzle.x, y: nozzle.y, vx: vel.x, vy: vel.y },
      prevX: nozzle.x,
      prevY: nozzle.y,
      alive: true,
      ageSec: 0,
      bounces: 0,
      trail: [{ x: nozzle.x, y: nozzle.y }],
    };
    this.droplets.push(drop);
    if (this.spawnedCount === 0) {
      this.leadTrajectory.push({ x: nozzle.x, y: nozzle.y, t: 0 });
    }
    this.spawnedCount++;
  }

  private applyLiquidBounce(
    drop: LiveDroplet,
    isLead: boolean,
    hitPoint: Vec2,
    normal: Vec2
  ): void {
    drop.bounces++;
    drop.bouncedAtSec = drop.ageSec;
    if (isLead) {
      drop.state = reflectParticleOnBounce(drop.state, hitPoint, normal, BOUNCE_RESTITUTION);
      return;
    }
    // Realistic fluid splash dispersion for visual stream droplets:
    // progressive energy loss + slight radial droplet breakup along surface tangent
    const bounceDecay = drop.bounces === 1 ? 0.72 : drop.bounces === 2 ? 0.48 : 0.3;
    const restitution = BOUNCE_RESTITUTION * bounceDecay * (0.82 + ((drop.id % 5) - 2) * 0.07);
    const vn = Math.min(0, drop.state.vx * normal.x + drop.state.vy * normal.y);
    const vnx = vn * normal.x;
    const vny = vn * normal.y;
    const vtx = drop.state.vx - vnx;
    const vty = drop.state.vy - vny;
    const tx = -normal.y;
    const ty = normal.x;
    const sprayBias = ((drop.id * 7) % 11) - 5; // -5..+5 natural fan spread
    const tangentialSpeed = Math.hypot(vtx, vty);
    const sprayJitter = (tangentialSpeed < 95 ? 28 : 13) * sprayBias;
    const slip = 0.84;
    drop.state = {
      x: hitPoint.x + normal.x * 2,
      y: hitPoint.y + normal.y * 2,
      vx: vtx * slip - vnx * restitution + tx * sprayJitter,
      vy: vty * slip - vny * restitution + ty * sprayJitter - (normal.y < -0.5 ? ((drop.id % 3) - 1) * 18 : 0),
    };
  }

  public update(deltaSec: number): ShotResult | null {
    if (!this.active || !this.config || this.finished) return null;

    // Clamp delta to prevent spiral of death when tab loses focus
    const safeDelta = Math.min(deltaSec, 0.1);
    this.accumulatorSec += safeDelta;
    this.splashEvents.length = 0;

    while (this.accumulatorSec >= FIXED_DT) {
      this.stepFixed(FIXED_DT);
      this.accumulatorSec -= FIXED_DT;
      if (this.finished) break;
    }

    if (this.finished) {
      return this.buildResult();
    }
    return null;
  }

  private stepFixed(dt: number): void {
    if (!this.config) return;
    this.elapsedSec += dt;
    const simTime = this.config.startTimeSec + this.elapsedSec;

    this.spawnTimerSec += dt;
    // Keep spawning continuous stream droplets until lead droplet makes its first impact
    if (!this.leadFirstImpact && !this.leadEnded && this.spawnTimerSec >= 0.015 && this.spawnedCount < this.maxDroplets) {
      this.spawnTimerSec = 0;
      this.spawnDroplet();
    }
    if (this.leadEnded) {
      this.postLeadTimerSec += dt;
    }

    let anyAlive = false;
    for (let i = 0; i < this.droplets.length; i++) {
      const drop = this.droplets[i];
      if (!drop.alive) continue;
      anyAlive = true;

      drop.prevX = drop.state.x;
      drop.prevY = drop.state.y;
      drop.state = stepPhysicsParticle(
        drop.state,
        simTime,
        dt,
        this.config.physics,
        this.config.airflowZones,
        this.config.chaosModifiers
      );
      drop.ageSec += dt;

      if (i === 0 && Math.round(drop.ageSec / dt) % 2 === 0) {
        this.leadTrajectory.push({ x: drop.state.x, y: drop.state.y, t: this.elapsedSec });
      }
      if (drop.trail.length < 16 && Math.round(drop.ageSec / dt) % 2 === 0) {
        drop.trail.push({ x: drop.state.x, y: drop.state.y });
      } else if (drop.trail.length >= 16 && Math.round(drop.ageSec / dt) % 2 === 0) {
        drop.trail.shift();
        drop.trail.push({ x: drop.state.x, y: drop.state.y });
      }

      const dynTarget = getTargetStateAtTime(this.config.target, simTime);
      const dist = Math.hypot(
        drop.state.x - dynTarget.x,
        drop.state.y - (dynTarget.y - dynTarget.height / 2)
      );
      if (dist < this.closestDist) this.closestDist = dist;

      // Trick rings
      for (const ring of this.config.trickRings) {
        if (!this.ringsPassed.has(ring.id)) {
          if (
            segmentIntersectsCircle(
              drop.prevX,
              drop.prevY,
              drop.state.x,
              drop.state.y,
              ring.x,
              ring.y,
              ring.radius
            )
          ) {
            this.ringsPassed.add(ring.id);
          }
        }
      }

      // Easter egg: Sun hit turns day into night!
      if (
        this.config.sunActive !== false &&
        segmentIntersectsCircle(
          drop.prevX,
          drop.prevY,
          drop.state.x,
          drop.state.y,
          SUN_POS.x,
          SUN_POS.y,
          SUN_RADIUS
        )
      ) {
        this.hitSun = true;
        if (i === 0) {
          this.leadEnded = true;
          this.landingPoint = { x: drop.state.x, y: drop.state.y };
        }
        drop.alive = false;
        this.splashEvents.push({ x: SUN_POS.x, y: SUN_POS.y, kind: 'sun' });
        continue;
      }

      // Secret target
      if (this.config.secretTarget) {
        const sCheck = evaluateTargetIntersection(
          drop.prevX,
          drop.prevY,
          drop.state.x,
          drop.state.y,
          this.config.secretTarget,
          simTime
        );
        if (sCheck.hit) {
          this.hitSecretTarget = true;
          drop.alive = false;
          this.splashEvents.push({ x: sCheck.point.x, y: sCheck.point.y, kind: 'secret' });
          continue;
        }
      }

      // Primary target
      const tCheck = evaluateTargetIntersection(
        drop.prevX,
        drop.prevY,
        drop.state.x,
        drop.state.y,
        this.config.target,
        simTime
      );
      if (tCheck.hit) {
        this.hitTarget = true;
        if (tCheck.bullseye) this.hitBullseye = true;
        this.closestDist = Math.min(this.closestDist, tCheck.distToCenter);
        this.landingPoint = tCheck.point;
        drop.alive = false;
        this.splashEvents.push({ x: tCheck.point.x, y: tCheck.point.y, kind: 'hit' });
        if (i === 0) {
          this.leadEnded = true;
          this.leadTrajectory.push({ x: tCheck.point.x, y: tCheck.point.y, t: this.elapsedSec });
        }
        continue;
      }
      if (tCheck.rimHit) {
        this.rimHit = true;
        if (i === 0) {
          this.leadEnded = true;
          this.landingPoint = tCheck.point;
        }
        drop.alive = false;
        this.splashEvents.push({ x: tCheck.point.x, y: tCheck.point.y, kind: 'block' });
        continue;
      }

      // Obstacles
      let blocked = false;
      for (const obs of this.config.obstacles) {
        const dynObs = getObstacleStateAtTime(obs, simTime);
        if (!dynObs.active) continue;
        const extraSpin =
          obs.rotationSpeedDeg && this.config.chaosModifiers?.extraObstacleSpinDegPerSec
            ? simTime * this.config.chaosModifiers.extraObstacleSpinDegPerSec
            : 0;
        const hit = segmentIntersectsBox(
          drop.prevX,
          drop.prevY,
          drop.state.x,
          drop.state.y,
          dynObs.x,
          dynObs.y,
          dynObs.width,
          dynObs.height,
          dynObs.rotationDeg + extraSpin
        );
        if (hit.hit) {
          if (i === 0) {
            this.leadFirstImpact = true;
            if (!this.blockedById) this.blockedById = obs.id;
          }
          const speed = Math.hypot(drop.state.vx, drop.state.vy);
          if (drop.bounces < MAX_BOUNCES && speed > 90) {
            this.applyLiquidBounce(drop, i === 0, hit.point, hit.normal);
            if (i === 0) {
              this.leadTrajectory.push({ x: hit.point.x, y: hit.point.y, t: this.elapsedSec });
              this.splashEvents.push({ x: hit.point.x, y: hit.point.y, kind: 'bounce' });
            }
            blocked = true;
            break;
          }
          if (i === 0) {
            this.leadEnded = true;
            this.landingPoint = hit.point;
            this.leadTrajectory.push({ x: hit.point.x, y: hit.point.y, t: this.elapsedSec });
          }
          drop.alive = false;
          this.splashEvents.push({ x: hit.point.x, y: hit.point.y, kind: 'block' });
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      // Ground (realistic fluid ricochet)
      if (drop.state.y >= GROUND_Y) {
        const ratio = (GROUND_Y - drop.prevY) / (drop.state.y - drop.prevY || 1);
        const gx = drop.prevX + (drop.state.x - drop.prevX) * clamp(ratio, 0, 1);
        const groundPt = { x: gx, y: GROUND_Y };
        if (i === 0) this.leadFirstImpact = true;
        const speed = Math.hypot(drop.state.vx, drop.state.vy);
        if (drop.bounces < MAX_BOUNCES && speed > 90) {
          this.applyLiquidBounce(drop, i === 0, groundPt, { x: 0, y: -1 });
          if (i === 0) {
            this.leadTrajectory.push({ x: gx, y: GROUND_Y, t: this.elapsedSec });
            this.splashEvents.push({ x: gx, y: GROUND_Y, kind: 'bounce' });
          }
          continue;
        }
        if (i === 0) {
          this.leadEnded = true;
          this.landingPoint = groundPt;
          this.leadTrajectory.push({ x: gx, y: GROUND_Y, t: this.elapsedSec });
        }
        drop.alive = false;
        this.splashEvents.push({ x: gx, y: GROUND_Y, kind: 'ground' });
        continue;
      }

      // Visual bounced droplets fade into fine spray after ~0.58s
      if (i > 0 && drop.bounces > 0 && drop.ageSec - (drop.bouncedAtSec ?? drop.ageSec) > 0.58) {
        drop.alive = false;
        continue;
      }

      // Bounds
      if (
        drop.state.x < -80 ||
        drop.state.x > WORLD_WIDTH + 80 ||
        drop.state.y < -480 ||
        drop.state.y > WORLD_HEIGHT + 80
      ) {
        if (i === 0) {
          this.leadEnded = true;
          this.landingPoint = { x: drop.state.x, y: drop.state.y };
        }
        drop.alive = false;
      }
    }

    if (
      !anyAlive ||
      (this.leadEnded && this.postLeadTimerSec >= 0.14) ||
      this.elapsedSec >= MAX_SIM_TIME
    ) {
      this.finished = true;
      this.active = false;
      this.droplets.forEach((d) => {
        d.alive = false;
      });
    }
  }

  private buildResult(): ShotResult {
    const cfg = this.config!;
    const outcome = this.hitTarget
      ? this.hitBullseye
        ? 'bullseye'
        : 'hit'
      : this.rimHit || this.closestDist <= cfg.target.width * 0.85
      ? 'near-miss'
      : this.blockedById
      ? 'blocked'
      : 'miss';

    const oneShotClear = cfg.shotsUsedBeforeThis === 0 && this.hitTarget;
    const lowPressureBonus =
      this.hitTarget &&
      cfg.parPressureMax !== undefined &&
      cfg.pressure <= cfg.parPressureMax;
    const obstacleRouteBonus = this.hitTarget && cfg.obstacles.length >= 2;

    const scoreAwarded = calculateShotScore({
      outcome,
      hitBullseye: this.hitBullseye,
      hitSecretTarget: this.hitSecretTarget,
      hitSun: this.hitSun,
      ringsPassed: this.ringsPassed.size,
      oneShotClear,
      lowPressureBonus,
      obstacleRouteBonus,
    });

    return {
      outcome,
      hitTarget: this.hitTarget,
      hitBullseye: this.hitBullseye,
      hitSecretTarget: this.hitSecretTarget,
      hitSun: this.hitSun,
      ringsPassed: Array.from(this.ringsPassed),
      blockedById: this.blockedById,
      closestDistanceToTarget: this.closestDist,
      landingPoint: this.landingPoint,
      trajectory: this.leadTrajectory,
      scoreAwarded,
      oneShotClear,
      lowPressureBonus,
      obstacleRouteBonus,
      flightTimeSec: this.elapsedSec,
    };
  }
}
