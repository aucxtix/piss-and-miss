import { describe, expect, it } from 'vitest';
import { DEFAULT_DRAG, DEFAULT_GRAVITY, GROUND_Y } from '../../src/physics/constants';
import { simulateShot } from '../../src/physics/simulator';
import { LiveStreamSession } from '../../src/physics/streamSim';
import { ObstacleConfig, PhysicsEnvironment, TargetConfig } from '../../src/types/game';

const basePlayer = { x: 140, y: GROUND_Y };

const basePhysics: PhysicsEnvironment = {
  gravity: DEFAULT_GRAVITY,
  windX: 0,
  windY: 0,
  airDrag: DEFAULT_DRAG,
};

const farTarget: TargetConfig = {
  id: 'target-main',
  x: 920,
  y: GROUND_Y - 26,
  width: 66,
  height: 52,
  bullseyeRadius: 14,
};

const dummyFarTarget: TargetConfig = {
  id: 'target-dummy',
  x: 1200,
  y: GROUND_Y - 26,
  width: 66,
  height: 52,
  bullseyeRadius: 14,
};

describe('Core Physics Engine — Mandatory 15 Simulation Tests', () => {
  it('1. Zero wind produces symmetric clean forward arc', () => {
    const res = simulateShot({
      playerPos: basePlayer,
      angleDeg: 45,
      pressure: 40,
      physics: basePhysics,
      obstacles: [],
      airflowZones: [],
      target: { ...dummyFarTarget, x: 3000 },
    });
    expect(res.landingPoint.x).toBeGreaterThan(basePlayer.x + 250);
    expect(res.landingPoint.y).toBeCloseTo(GROUND_Y, 1);
  });

  it('2. Positive wind (+windX) extends horizontal range', () => {
    const calm = simulateShot({
      playerPos: basePlayer,
      angleDeg: 45,
      pressure: 30,
      physics: basePhysics,
      obstacles: [],
      airflowZones: [],
      target: { ...dummyFarTarget, x: 3000 },
    });
    const tailwind = simulateShot({
      playerPos: basePlayer,
      angleDeg: 45,
      pressure: 30,
      physics: { ...basePhysics, windX: 220 },
      obstacles: [],
      airflowZones: [],
      target: { ...dummyFarTarget, x: 3000 },
    });
    expect(tailwind.landingPoint.x).toBeGreaterThan(calm.landingPoint.x + 120);
  });

  it('3. Negative wind (-windX) shortens horizontal range', () => {
    const calm = simulateShot({
      playerPos: basePlayer,
      angleDeg: 45,
      pressure: 45,
      physics: basePhysics,
      obstacles: [],
      airflowZones: [],
      target: { ...dummyFarTarget, x: 1260 },
    });
    const headwind = simulateShot({
      playerPos: basePlayer,
      angleDeg: 45,
      pressure: 45,
      physics: { ...basePhysics, windX: -220 },
      obstacles: [],
      airflowZones: [],
      target: { ...dummyFarTarget, x: 1260 },
    });
    expect(headwind.landingPoint.x).toBeLessThan(calm.landingPoint.x - 100);
  });

  it('4. Minimum pressure produces short range', () => {
    const minShot = simulateShot({
      playerPos: basePlayer,
      angleDeg: 45,
      pressure: 10,
      physics: basePhysics,
      obstacles: [],
      airflowZones: [],
      target: farTarget,
    });
    expect(minShot.landingPoint.x).toBeLessThan(basePlayer.x + 420);
    expect(minShot.hitTarget).toBe(false);
  });

  it('5. Maximum pressure produces significantly greater range than minimum', () => {
    const minShot = simulateShot({
      playerPos: basePlayer,
      angleDeg: 45,
      pressure: 10,
      physics: basePhysics,
      obstacles: [],
      airflowZones: [],
      target: { ...farTarget, x: 1250 },
    });
    const maxShot = simulateShot({
      playerPos: basePlayer,
      angleDeg: 45,
      pressure: 100,
      physics: basePhysics,
      obstacles: [],
      airflowZones: [],
      target: { ...farTarget, x: 1250 },
    });
    expect(maxShot.landingPoint.x).toBeGreaterThan(minShot.landingPoint.x + 600);
  });

  it('6. Low-angle shot has lower peak height and shorter flight time than high-angle shot', () => {
    const low = simulateShot({
      playerPos: basePlayer,
      angleDeg: 18,
      pressure: 65,
      physics: basePhysics,
      obstacles: [],
      airflowZones: [],
      target: { ...farTarget, x: 1250 },
    });
    const high = simulateShot({
      playerPos: basePlayer,
      angleDeg: 72,
      pressure: 65,
      physics: basePhysics,
      obstacles: [],
      airflowZones: [],
      target: { ...farTarget, x: 1250 },
    });
    const minYLow = Math.min(...low.trajectory.map((p) => p.y));
    const minYHigh = Math.min(...high.trajectory.map((p) => p.y));
    expect(minYHigh).toBeLessThan(minYLow - 150);
    expect(high.flightTimeSec).toBeGreaterThan(low.flightTimeSec);
  });

  it('7. High-angle shot clears a tall wall whereas low-angle shot gets blocked', () => {
    const wall: ObstacleConfig = {
      id: 'tall-wall',
      kind: 'wall',
      x: 380,
      y: GROUND_Y - 120,
      width: 30,
      height: 240,
    };
    const low = simulateShot({
      playerPos: basePlayer,
      angleDeg: 22,
      pressure: 65,
      physics: basePhysics,
      obstacles: [wall],
      airflowZones: [],
      target: farTarget,
    });
    const high = simulateShot({
      playerPos: basePlayer,
      angleDeg: 68,
      pressure: 75,
      physics: basePhysics,
      obstacles: [wall],
      airflowZones: [],
      target: farTarget,
    });
    expect(low.outcome).toBe('blocked');
    expect(low.blockedById).toBe('tall-wall');
    expect(high.blockedById).toBeUndefined();
  });

  it('8. Direct target hit is detected accurately', () => {
    // Sample where the descending primary arc crosses the bucket rim height (GROUND_Y - 45)
    const probe = simulateShot({
      playerPos: basePlayer,
      angleDeg: 45,
      pressure: 42,
      physics: basePhysics,
      obstacles: [],
      airflowZones: [],
      target: { ...farTarget, x: 3000 },
    });
    const firstBounceIdx = probe.trajectory.findIndex((p) => p.y >= GROUND_Y - 1);
    const primaryArc = firstBounceIdx > 0 ? probe.trajectory.slice(0, firstBounceIdx) : probe.trajectory;
    const rimCross = [...primaryArc].reverse().find((p) => p.y <= GROUND_Y - 40) ?? probe.landingPoint;
    const targetAtRim: TargetConfig = {
      id: 'bullseye-t',
      x: rimCross.x,
      y: GROUND_Y - 26,
      width: 68,
      height: 52,
      bullseyeRadius: 16,
    };
    const hitRes = simulateShot({
      playerPos: basePlayer,
      angleDeg: 45,
      pressure: 42,
      physics: basePhysics,
      obstacles: [],
      airflowZones: [],
      target: targetAtRim,
    });
    expect(hitRes.hitTarget).toBe(true);
    expect(hitRes.hitBullseye).toBe(true);
    expect(hitRes.scoreAwarded).toBeGreaterThanOrEqual(1000);
  });

  it('9. Solid thin wall stops high-speed stream with zero tunneling', () => {
    const thinWall: ObstacleConfig = {
      id: 'thin-wall',
      kind: 'barrier',
      x: 420,
      y: GROUND_Y - 180,
      width: 6, // Very thin wall to stress-test anti-tunneling
      height: 360,
    };
    const res = simulateShot({
      playerPos: basePlayer,
      angleDeg: 30,
      pressure: 100, // Max velocity
      physics: basePhysics,
      obstacles: [thinWall],
      airflowZones: [],
      target: farTarget,
    });
    expect(res.outcome).toBe('blocked');
    expect(res.blockedById).toBe('thin-wall');
    expect(res.landingPoint.x).toBeLessThanOrEqual(420);
  });

  it('10. Moving obstacle collides at its position at simulation time t', () => {
    const movingObs: ObstacleConfig = {
      id: 'mover',
      kind: 'moving-platform',
      x: 450,
      y: 420,
      width: 50,
      height: 160,
      moveAxis: 'y',
      moveRange: 140,
      moveSpeed: 3.0,
      movePhase: 0,
    };
    // Sample across the oscillation period: some timings are blocked by mover, others clear cleanly
    const runs = [0, 0.35, 0.7, 1.05, 1.4, 1.75].map((startTimeSec) =>
      simulateShot({
        playerPos: basePlayer,
        angleDeg: 34,
        pressure: 52,
        physics: basePhysics,
        obstacles: [movingObs],
        airflowZones: [],
        target: farTarget,
        startTimeSec,
      })
    );
    expect(runs.some((r) => r.blockedById === 'mover')).toBe(true);
    expect(runs.some((r) => r.blockedById === undefined)).toBe(true);
  });

  it('11. Target boundary collision distinguishes bullseye, normal hit, and rim near-miss', () => {
    const probe = simulateShot({
      playerPos: basePlayer,
      angleDeg: 45,
      pressure: 42,
      physics: basePhysics,
      obstacles: [],
      airflowZones: [],
      target: { ...farTarget, x: 3000 },
    });
    const firstBounceIdx = probe.trajectory.findIndex((p) => p.y >= GROUND_Y - 1);
    const primaryArc = firstBounceIdx > 0 ? probe.trajectory.slice(0, firstBounceIdx) : probe.trajectory;
    const rimCross = [...primaryArc].reverse().find((p) => p.y <= GROUND_Y - 40) ?? probe.landingPoint;

    const bullseyeRes = simulateShot({
      playerPos: basePlayer,
      angleDeg: 45,
      pressure: 42,
      physics: basePhysics,
      obstacles: [],
      airflowZones: [],
      target: { id: 't', x: rimCross.x, y: GROUND_Y - 26, width: 70, height: 52, bullseyeRadius: 15 },
    });
    expect(bullseyeRes.hitTarget).toBe(true);
    expect(bullseyeRes.hitBullseye).toBe(true);

    const edgeHit = simulateShot({
      playerPos: basePlayer,
      angleDeg: 45,
      pressure: 42,
      physics: basePhysics,
      obstacles: [],
      airflowZones: [],
      target: { id: 't', x: rimCross.x + 24, y: GROUND_Y - 26, width: 70, height: 52, bullseyeRadius: 12 },
    });
    expect(edgeHit.hitTarget).toBe(true);
    expect(edgeHit.hitBullseye).toBe(false);

    const rimGraze = simulateShot({
      playerPos: basePlayer,
      angleDeg: 45,
      pressure: 42,
      physics: basePhysics,
      obstacles: [],
      airflowZones: [],
      target: { id: 't', x: rimCross.x - 42, y: GROUND_Y - 26, width: 64, height: 52, bullseyeRadius: 12 },
    });
    expect(rimGraze.hitTarget).toBe(false);
    expect(rimGraze.outcome).toBe('near-miss');
  });

  it('12. Changing gravity (low gravity and reversed gravity) alters trajectory dramatically', () => {
    const normal = simulateShot({
      playerPos: basePlayer,
      angleDeg: 45,
      pressure: 34,
      physics: basePhysics,
      obstacles: [],
      airflowZones: [],
      target: { ...farTarget, x: 1260 },
    });
    const lowGrav = simulateShot({
      playerPos: basePlayer,
      angleDeg: 45,
      pressure: 34,
      physics: { ...basePhysics, gravity: 240 },
      obstacles: [],
      airflowZones: [],
      target: { ...farTarget, x: 1260 },
    });
    const reverseGrav = simulateShot({
      playerPos: basePlayer,
      angleDeg: 45,
      pressure: 34,
      physics: { ...basePhysics, gravity: -320 },
      obstacles: [],
      airflowZones: [],
      target: { ...farTarget, x: 1260 },
    });

    expect(lowGrav.landingPoint.x).toBeGreaterThan(normal.landingPoint.x + 200);
    expect(reverseGrav.landingPoint.y).toBeLessThan(0); // Accelerates upward out of top!
  });

  it('13. Frame-rate independence across 60Hz, 120Hz, and 240Hz steps', () => {
    const runAtDt = (dt: number) =>
      simulateShot({
        playerPos: basePlayer,
        angleDeg: 42,
        pressure: 44,
        physics: { ...basePhysics, windX: 65 },
        obstacles: [],
        airflowZones: [],
        target: { ...farTarget, x: 1260 },
        dt,
      });

    const r60 = runAtDt(1 / 60);
    const r120 = runAtDt(1 / 120);
    const r240 = runAtDt(1 / 240);

    expect(Math.abs(r60.landingPoint.x - r120.landingPoint.x)).toBeLessThan(12);
    expect(Math.abs(r120.landingPoint.x - r240.landingPoint.x)).toBeLessThan(6);

    // LiveStreamSession also accumulates fixed dt regardless of render frame delta
    const simSlowFrames = new LiveStreamSession();
    const simFastFrames = new LiveStreamSession();
    const cfg = {
      playerPos: basePlayer,
      angleDeg: 42,
      pressure: 62,
      physics: { ...basePhysics, windX: 65 },
      obstacles: [],
      airflowZones: [],
      target: { ...farTarget, x: 1250 },
      trickRings: [],
      startTimeSec: 0,
      shotsUsedBeforeThis: 0,
    };
    simSlowFrames.start(cfg);
    simFastFrames.start(cfg);

    let resSlow = null;
    for (let i = 0; i < 180 && !resSlow; i++) resSlow = simSlowFrames.update(1 / 30);

    let resFast = null;
    for (let i = 0; i < 864 && !resFast; i++) resFast = simFastFrames.update(1 / 144);

    expect(resSlow).not.toBeNull();
    expect(resFast).not.toBeNull();
    expect(Math.abs(resSlow!.landingPoint.x - resFast!.landingPoint.x)).toBeLessThan(0.01);
  });

  it('14. Multiple successive shots remain 100% deterministic with zero state leakage', () => {
    const input = {
      playerPos: basePlayer,
      angleDeg: 47,
      pressure: 58,
      physics: { ...basePhysics, windX: -40 },
      obstacles: [],
      airflowZones: [],
      target: farTarget,
    };
    const first = simulateShot(input);
    const second = simulateShot(input);
    const third = simulateShot(input);

    expect(first.landingPoint).toEqual(second.landingPoint);
    expect(second.landingPoint).toEqual(third.landingPoint);
    expect(first.trajectory.length).toBe(third.trajectory.length);
  });

  it('15. Restarting LiveStreamSession mid-flight cleanly cancels old droplets', () => {
    const session = new LiveStreamSession();
    session.start({
      playerPos: basePlayer,
      angleDeg: 45,
      pressure: 80,
      physics: basePhysics,
      obstacles: [],
      airflowZones: [],
      target: farTarget,
      trickRings: [],
      startTimeSec: 0,
      shotsUsedBeforeThis: 0,
    });
    session.update(0.25);
    expect(session.droplets.length).toBeGreaterThan(1);
    expect(session.active).toBe(true);

    // Mid-flight restart
    session.reset();
    expect(session.droplets.length).toBe(0);
    expect(session.active).toBe(false);
    expect(session.elapsedSec).toBe(0);
    expect(session.finished).toBe(false);
  });

  it('16. Aiming high at the Sun detects hitSun and awards bonus points', () => {
    // Sweep high-pressure angles to verify Sun at (1090, 120) is physically hittable
    let foundSunHit = false;
    for (let angle = 38; angle <= 56; angle += 1) {
      const res = simulateShot({
        playerPos: basePlayer,
        angleDeg: angle,
        pressure: 98,
        physics: basePhysics,
        obstacles: [],
        airflowZones: [],
        target: farTarget,
        checkSun: true,
      });
      if (res.hitSun) {
        foundSunHit = true;
        expect(res.scoreAwarded).toBeGreaterThanOrEqual(250);
        break;
      }
    }
    expect(foundSunHit).toBe(true);
  });

  it('17. AirflowZone fan meaningfully lifts and deflects stream trajectory', () => {
    const calm = simulateShot({
      playerPos: basePlayer,
      angleDeg: 40,
      pressure: 28,
      physics: basePhysics,
      obstacles: [],
      airflowZones: [],
      target: { ...farTarget, x: 3000 },
    });
    const withUpdraftFan = simulateShot({
      playerPos: basePlayer,
      angleDeg: 40,
      pressure: 28,
      physics: basePhysics,
      obstacles: [],
      airflowZones: [
        {
          id: 'fan-test',
          x: 360,
          y: 440,
          width: 220,
          height: 300,
          forceX: 120,
          forceY: -420,
        },
      ],
      target: { ...farTarget, x: 3000 },
    });
    expect(withUpdraftFan.landingPoint.x).toBeGreaterThan(calm.landingPoint.x + 150);
  });

  it('18. Bouncy-ball stream physics bounces off ground up to MAX_BOUNCES and can bounce into a bucket', () => {
    const shortShot = simulateShot({
      playerPos: basePlayer,
      angleDeg: 52,
      pressure: 45,
      physics: basePhysics,
      obstacles: [],
      airflowZones: [],
      target: { ...farTarget, x: 3000 },
    });
    expect(shortShot.bouncesCount).toBeGreaterThanOrEqual(2);

    // Find the descending crossing of bucket rim height (GROUND_Y - 52) after the 1st ground bounce!
    const firstGroundIdx = shortShot.trajectory.findIndex((p) => p.y >= GROUND_Y - 1);
    expect(firstGroundIdx).toBeGreaterThan(0);
    const afterFirstBounce = shortShot.trajectory.slice(firstGroundIdx + 1);
    let bounceCatchX = 0;
    for (let i = 1; i < afterFirstBounce.length; i++) {
      if (afterFirstBounce[i - 1].y < GROUND_Y - 52 && afterFirstBounce[i].y >= GROUND_Y - 52) {
        bounceCatchX = afterFirstBounce[i].x;
        break;
      }
    }
    expect(bounceCatchX).toBeGreaterThan(shortShot.trajectory[firstGroundIdx].x + 30);

    const bounceHit = simulateShot({
      playerPos: basePlayer,
      angleDeg: 52,
      pressure: 45,
      physics: basePhysics,
      obstacles: [],
      airflowZones: [],
      target: {
        id: 'bounce-bucket',
        x: bounceCatchX,
        y: GROUND_Y - 26,
        width: 78,
        height: 52,
        bullseyeRadius: 16,
      },
    });
    expect(bounceHit.bouncesCount).toBeGreaterThanOrEqual(1);
    expect(bounceHit.hitTarget).toBe(true);
  });
});
