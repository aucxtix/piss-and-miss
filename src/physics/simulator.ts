import {
  AirflowZone,
  LevelConfig,
  ObstacleConfig,
  PhysicsEnvironment,
  ShotOutcome,
  ShotResult,
  TargetConfig,
  TrajectoryPoint,
  TrickRing,
  Vec2,
} from '../types/game';
import {
  AIRFLOW_ZONE_SCALE,
  BOUNCE_RESTITUTION,
  FIXED_DT,
  GLOBAL_WIND_SCALE,
  GROUND_Y,
  MAX_ANGLE_DEG,
  MAX_BOUNCES,
  MAX_LAUNCH_SPEED,
  MAX_PRESSURE,
  MAX_SIM_TIME,
  MIN_ANGLE_DEG,
  MIN_LAUNCH_SPEED,
  MIN_PRESSURE,
  NOZZLE_OFFSET_Y,
  NOZZLE_REACH,
  SUN_POS,
  SUN_RADIUS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './constants';
import {
  clamp,
  distancePointToPoint,
  getObstacleStateAtTime,
  getTargetStateAtTime,
  segmentIntersectsBox,
  segmentIntersectsCircle,
} from './geometry';

export interface ActiveChaosModifiers {
  extraWindX?: number;
  extraWindY?: number;
  gravityMultiplier?: number;
  extraObstacleSpinDegPerSec?: number;
}

export interface SimulationInput {
  playerPos: Vec2;
  angleDeg: number;
  pressure: number; // 10..100
  physics: PhysicsEnvironment;
  obstacles: ObstacleConfig[];
  airflowZones: AirflowZone[];
  target: TargetConfig;
  secretTarget?: TargetConfig;
  trickRings?: TrickRing[];
  startTimeSec?: number;
  shotsUsedBeforeThis?: number;
  parPressureMax?: number;
  chaosModifiers?: ActiveChaosModifiers;
  checkSun?: boolean;
  dt?: number; // allow overriding dt for frame-rate independence tests
  maxSimTime?: number;
}

export interface ParticleStepState {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export function pressureToSpeed(pressure: number): number {
  const clamped = clamp(pressure, MIN_PRESSURE, MAX_PRESSURE);
  const ratio = clamped / MAX_PRESSURE;
  return MIN_LAUNCH_SPEED + ratio * (MAX_LAUNCH_SPEED - MIN_LAUNCH_SPEED);
}

export function getNozzlePosition(playerPos: Vec2, angleDeg: number): Vec2 {
  const clampedAngle = clamp(angleDeg, MIN_ANGLE_DEG, MAX_ANGLE_DEG);
  const rad = (clampedAngle * Math.PI) / 180;
  return {
    x: playerPos.x + Math.cos(rad) * NOZZLE_REACH,
    y: playerPos.y + NOZZLE_OFFSET_Y - Math.sin(rad) * 10,
  };
}

export function computeLaunchVelocity(angleDeg: number, pressure: number): Vec2 {
  const clampedAngle = clamp(angleDeg, MIN_ANGLE_DEG, MAX_ANGLE_DEG);
  const rad = (clampedAngle * Math.PI) / 180;
  const speed = pressureToSpeed(pressure);
  return {
    x: speed * Math.cos(rad),
    y: -speed * Math.sin(rad),
  };
}

export function getEffectiveGlobalWind(
  timeSec: number,
  physics: PhysicsEnvironment,
  chaosModifiers?: ActiveChaosModifiers
): Vec2 {
  let wx = (physics.windX + (chaosModifiers?.extraWindX ?? 0)) * GLOBAL_WIND_SCALE;
  const wy = (physics.windY + (chaosModifiers?.extraWindY ?? 0)) * GLOBAL_WIND_SCALE;

  if (physics.gustAmplitude && physics.gustPeriodSec && physics.gustPeriodSec > 0) {
    wx +=
      Math.sin((2 * Math.PI * timeSec) / physics.gustPeriodSec) *
      physics.gustAmplitude *
      GLOBAL_WIND_SCALE;
  }

  return { x: wx, y: wy };
}

export function sampleWindAt(
  x: number,
  y: number,
  timeSec: number,
  physics: PhysicsEnvironment,
  airflowZones: AirflowZone[],
  chaosModifiers?: ActiveChaosModifiers
): Vec2 {
  const global = getEffectiveGlobalWind(timeSec, physics, chaosModifiers);
  let wx = global.x;
  let wy = global.y;

  for (const zone of airflowZones) {
    const halfW = zone.width / 2;
    const halfH = zone.height / 2;
    if (
      x >= zone.x - halfW &&
      x <= zone.x + halfW &&
      y >= zone.y - halfH &&
      y <= zone.y + halfH
    ) {
      let scale = AIRFLOW_ZONE_SCALE;
      if (zone.pulsing && zone.pulsePeriodSec && zone.pulsePeriodSec > 0) {
        scale *= 0.45 + 0.55 * Math.sin((2 * Math.PI * timeSec) / zone.pulsePeriodSec);
      }
      wx += zone.forceX * scale;
      wy += zone.forceY * scale;
    }
  }

  return { x: wx, y: wy };
}

/**
 * Advances a single stream droplet by `dt` using deterministic semi-implicit Euler.
 * Shared by both the offline unit-testable trajectory solver and the live Phaser stream renderer.
 */
export function stepPhysicsParticle(
  state: ParticleStepState,
  timeSec: number,
  dt: number,
  physics: PhysicsEnvironment,
  airflowZones: AirflowZone[],
  chaosModifiers?: ActiveChaosModifiers
): ParticleStepState {
  const wind = sampleWindAt(state.x, state.y, timeSec, physics, airflowZones, chaosModifiers);
  const gravity = physics.gravity * (chaosModifiers?.gravityMultiplier ?? 1);
  const drag = Math.max(0, physics.airDrag);

  const ax = wind.x - drag * state.vx;
  const ay = gravity + wind.y - drag * state.vy;

  const nextVx = state.vx + ax * dt;
  const nextVy = state.vy + ay * dt;
  const nextX = state.x + nextVx * dt;
  const nextY = state.y + nextVy * dt;

  return {
    x: nextX,
    y: nextY,
    vx: nextVx,
    vy: nextVy,
  };
}

export function evaluateTargetIntersection(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  target: TargetConfig,
  timeSec: number
): { hit: boolean; bullseye: boolean; rimHit: boolean; point: Vec2; distToCenter: number } {
  const dyn = getTargetStateAtTime(target, timeSec);
  const rimY = dyn.y - dyn.height / 2;

  // Catch zone: top opening mouth of the bucket (generous vertical catch thickness 18px)
  const mouthHit = segmentIntersectsBox(
    x1,
    y1,
    x2,
    y2,
    dyn.x,
    rimY + 8,
    dyn.width,
    20,
    0
  );

  // Also check interior bucket core in case stream enters cleanly from a steep or side arc
  const interiorHit = segmentIntersectsBox(
    x1,
    y1,
    x2,
    y2,
    dyn.x,
    dyn.y,
    Math.max(12, dyn.width - 10),
    dyn.height - 6,
    0
  );

  if (mouthHit.hit) {
    const distToCenter = Math.abs(mouthHit.point.x - dyn.x);
    return {
      hit: true,
      bullseye: distToCenter <= dyn.bullseyeRadius,
      rimHit: false,
      point: mouthHit.point,
      distToCenter,
    };
  }

  if (interiorHit.hit) {
    const distToCenter = Math.abs(interiorHit.point.x - dyn.x);
    return {
      hit: true,
      bullseye: distToCenter <= dyn.bullseyeRadius,
      rimHit: false,
      point: interiorHit.point,
      distToCenter,
    };
  }

  // Outer bucket shell (side/bottom bounce or rim graze = near miss!)
  const shellHit = segmentIntersectsBox(
    x1,
    y1,
    x2,
    y2,
    dyn.x,
    dyn.y + 4,
    dyn.width + 10,
    dyn.height + 4,
    0
  );

  const dist = distancePointToPoint(x2, y2, dyn.x, rimY);
  return {
    hit: false,
    bullseye: false,
    rimHit: shellHit.hit,
    point: shellHit.hit ? shellHit.point : { x: x2, y: y2 },
    distToCenter: dist,
  };
}

export function reflectParticleOnBounce(
  state: ParticleStepState,
  hitPoint: Vec2,
  normal: Vec2,
  restitution = BOUNCE_RESTITUTION
): ParticleStepState {
  const dot = state.vx * normal.x + state.vy * normal.y;
  if (dot >= 0) {
    return {
      x: hitPoint.x + normal.x * 2,
      y: hitPoint.y + normal.y * 2,
      vx: state.vx * 0.9,
      vy: state.vy * 0.9,
    };
  }
  const nvx = (state.vx - (1 + restitution) * dot * normal.x) * 0.9;
  const nvy = (state.vy - (1 + restitution) * dot * normal.y) * 0.96;
  return {
    x: hitPoint.x + normal.x * 2,
    y: hitPoint.y + normal.y * 2,
    vx: nvx,
    vy: nvy,
  };
}

export function calculateShotScore(params: {
  outcome: ShotOutcome;
  hitBullseye: boolean;
  hitSecretTarget: boolean;
  hitSun?: boolean;
  ringsPassed: number;
  oneShotClear: boolean;
  lowPressureBonus: boolean;
  obstacleRouteBonus: boolean;
}): number {
  let score = 0;
  if (params.outcome === 'bullseye') score += 1000;
  else if (params.outcome === 'hit') score += 700;
  else if (params.outcome === 'near-miss') score += 250;

  if (params.hitSecretTarget) score += 300;
  if (params.hitSun) score += 250;
  if ((params.outcome === 'bullseye' || params.outcome === 'hit') && params.oneShotClear) {
    score += 500;
  }
  if ((params.outcome === 'bullseye' || params.outcome === 'hit') && params.lowPressureBonus) {
    score += 200;
  }
  if ((params.outcome === 'bullseye' || params.outcome === 'hit') && params.obstacleRouteBonus) {
    score += 200;
  }
  score += params.ringsPassed * 200;
  return score;
}

export function simulateShot(input: SimulationInput): ShotResult {
  const dt = input.dt ?? FIXED_DT;
  const maxTime = input.maxSimTime ?? MAX_SIM_TIME;
  const startTime = input.startTimeSec ?? 0;

  const nozzle = getNozzlePosition(input.playerPos, input.angleDeg);
  const vel = computeLaunchVelocity(input.angleDeg, input.pressure);

  let state: ParticleStepState = {
    x: nozzle.x,
    y: nozzle.y,
    vx: vel.x,
    vy: vel.y,
  };

  const trajectory: TrajectoryPoint[] = [{ x: state.x, y: state.y, t: 0 }];
  const ringsPassedSet = new Set<string>();
  const rings = input.trickRings ?? [];

  let closestDist = Infinity;
  let hitTarget = false;
  let hitBullseye = false;
  let hitSecretTarget = false;
  let hitSun = false;
  let blockedById: string | undefined;
  let rimHit = false;
  let bouncesCount = 0;
  let landingPoint: Vec2 = { x: state.x, y: state.y };
  let flightTime = 0;

  const maxSteps = Math.ceil(maxTime / dt);
  // Sample trajectory points ~every 1/60s to keep ghost arrays light & consistent
  const sampleInterval = Math.max(1, Math.round(1 / 60 / dt));

  for (let step = 1; step <= maxSteps; step++) {
    const simTime = startTime + step * dt;
    flightTime = step * dt;
    const prevX = state.x;
    const prevY = state.y;

    state = stepPhysicsParticle(
      state,
      simTime,
      dt,
      input.physics,
      input.airflowZones,
      input.chaosModifiers
    );

    const dynTarget = getTargetStateAtTime(input.target, simTime);
    const dTarget = distancePointToPoint(state.x, state.y, dynTarget.x, dynTarget.y - dynTarget.height / 2);
    if (dTarget < closestDist) {
      closestDist = dTarget;
    }

    // 1. Check trick rings
    for (const ring of rings) {
      if (!ringsPassedSet.has(ring.id)) {
        if (segmentIntersectsCircle(prevX, prevY, state.x, state.y, ring.x, ring.y, ring.radius)) {
          ringsPassedSet.add(ring.id);
        }
      }
    }

    // 1b. Easter egg: Check Sun hit!
    if (
      input.checkSun &&
      !hitSun &&
      segmentIntersectsCircle(prevX, prevY, state.x, state.y, SUN_POS.x, SUN_POS.y, SUN_RADIUS)
    ) {
      hitSun = true;
      landingPoint = { x: state.x, y: state.y };
      trajectory.push({ x: landingPoint.x, y: landingPoint.y, t: flightTime });
      break;
    }

    // 2. Check secret target
    if (input.secretTarget && !hitSecretTarget) {
      const secretCheck = evaluateTargetIntersection(
        prevX,
        prevY,
        state.x,
        state.y,
        input.secretTarget,
        simTime
      );
      if (secretCheck.hit) {
        hitSecretTarget = true;
        landingPoint = secretCheck.point;
        trajectory.push({ x: landingPoint.x, y: landingPoint.y, t: flightTime });
        break;
      }
    }

    // 3. Check primary target
    const targetCheck = evaluateTargetIntersection(
      prevX,
      prevY,
      state.x,
      state.y,
      input.target,
      simTime
    );
    if (targetCheck.hit) {
      hitTarget = true;
      hitBullseye = targetCheck.bullseye;
      closestDist = targetCheck.distToCenter;
      landingPoint = targetCheck.point;
      trajectory.push({ x: landingPoint.x, y: landingPoint.y, t: flightTime });
      break;
    }
    if (targetCheck.rimHit) {
      rimHit = true;
      landingPoint = targetCheck.point;
      trajectory.push({ x: landingPoint.x, y: landingPoint.y, t: flightTime });
      break;
    }

    // 4. Check obstacles (solid walls, buildings, moving platforms, rotating bars)
    let earliestObsHit: { id: string; t: number; point: Vec2; normal: Vec2 } | null = null;
    for (const obs of input.obstacles) {
      const dynObs = getObstacleStateAtTime(obs, simTime);
      if (!dynObs.active) continue;
      const extraSpin =
        obs.rotationSpeedDeg && input.chaosModifiers?.extraObstacleSpinDegPerSec
          ? simTime * input.chaosModifiers.extraObstacleSpinDegPerSec
          : 0;
      const hit = segmentIntersectsBox(
        prevX,
        prevY,
        state.x,
        state.y,
        dynObs.x,
        dynObs.y,
        dynObs.width,
        dynObs.height,
        dynObs.rotationDeg + extraSpin
      );
      if (hit.hit && (!earliestObsHit || hit.t < earliestObsHit.t)) {
        earliestObsHit = { id: obs.id, t: hit.t, point: hit.point, normal: hit.normal };
      }
    }

    if (earliestObsHit) {
      if (!blockedById) blockedById = earliestObsHit.id;
      const speed = Math.hypot(state.vx, state.vy);
      if (bouncesCount < MAX_BOUNCES && speed > 90) {
        bouncesCount++;
        state = reflectParticleOnBounce(state, earliestObsHit.point, earliestObsHit.normal);
        trajectory.push({ x: earliestObsHit.point.x, y: earliestObsHit.point.y, t: flightTime });
        continue;
      }
      landingPoint = earliestObsHit.point;
      trajectory.push({ x: landingPoint.x, y: landingPoint.y, t: flightTime });
      break;
    }

    // 5. Ground & World bounds (bouncy-ball physics!)
    if (state.y >= GROUND_Y) {
      const ratio = (GROUND_Y - prevY) / (state.y - prevY || 1);
      const gx = prevX + (state.x - prevX) * clamp(ratio, 0, 1);
      const groundPt = { x: gx, y: GROUND_Y };
      const speed = Math.hypot(state.vx, state.vy);
      if (bouncesCount < MAX_BOUNCES && speed > 90) {
        bouncesCount++;
        state = reflectParticleOnBounce(state, groundPt, { x: 0, y: -1 });
        trajectory.push({ x: gx, y: GROUND_Y, t: flightTime });
        continue;
      }
      landingPoint = groundPt;
      trajectory.push({ x: landingPoint.x, y: landingPoint.y, t: flightTime });
      break;
    }

    if (
      state.x < -80 ||
      state.x > WORLD_WIDTH + 80 ||
      state.y < -480 ||
      state.y > WORLD_HEIGHT + 80
    ) {
      landingPoint = { x: state.x, y: state.y };
      trajectory.push({ x: landingPoint.x, y: landingPoint.y, t: flightTime });
      break;
    }

    if (step % sampleInterval === 0) {
      trajectory.push({ x: state.x, y: state.y, t: flightTime });
    }
  }

  let outcome: ShotOutcome = 'miss';
  if (hitTarget) {
    outcome = hitBullseye ? 'bullseye' : 'hit';
  } else if (rimHit || closestDist <= input.target.width * 1.05) {
    outcome = 'near-miss';
  } else if (blockedById) {
    outcome = 'blocked';
  }

  const oneShotClear = (input.shotsUsedBeforeThis ?? 0) === 0 && hitTarget;
  const lowPressureBonus =
    hitTarget &&
    input.parPressureMax !== undefined &&
    input.pressure <= input.parPressureMax;
  const obstacleRouteBonus = hitTarget && input.obstacles.length >= 2;

  const scoreAwarded = calculateShotScore({
    outcome,
    hitBullseye,
    hitSecretTarget,
    hitSun,
    ringsPassed: ringsPassedSet.size,
    oneShotClear,
    lowPressureBonus,
    obstacleRouteBonus,
  });

  return {
    outcome,
    hitTarget,
    hitBullseye,
    hitSecretTarget,
    hitSun,
    bouncesCount,
    ringsPassed: Array.from(ringsPassedSet),
    blockedById,
    closestDistanceToTarget: closestDist,
    landingPoint,
    trajectory,
    scoreAwarded,
    oneShotClear,
    lowPressureBonus,
    obstacleRouteBonus,
    flightTimeSec: flightTime,
  };
}

export function simulateLevelWithInput(
  level: LevelConfig,
  angleDeg: number,
  pressure: number,
  startTimeSec = 0
): ShotResult {
  return simulateShot({
    playerPos: level.playerPos,
    angleDeg,
    pressure,
    physics: level.physics,
    obstacles: level.obstacles,
    airflowZones: level.airflowZones,
    target: level.target,
    secretTarget: level.secretTarget,
    trickRings: level.trickRings,
    startTimeSec,
    parPressureMax: level.parPressureMax,
  });
}
