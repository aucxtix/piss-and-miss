import { ObstacleConfig, TargetConfig, Vec2 } from '../types/game';

export interface SegmentHit {
  hit: boolean;
  t: number; // 0..1 along segment
  point: Vec2;
  normal: Vec2;
}

export interface DynamicObstacleState {
  x: number;
  y: number;
  width: number;
  height: number;
  rotationDeg: number;
  active: boolean;
}

export interface DynamicTargetState {
  x: number;
  y: number;
  width: number;
  height: number;
  bullseyeRadius: number;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function getObstacleStateAtTime(
  obs: ObstacleConfig,
  timeSec: number
): DynamicObstacleState {
  let x = obs.x;
  let y = obs.y;
  if (obs.moveAxis && obs.moveRange && obs.moveSpeed) {
    const offset = Math.sin(timeSec * obs.moveSpeed + (obs.movePhase ?? 0)) * obs.moveRange;
    if (obs.moveAxis === 'x') x += offset;
    else y += offset;
  }

  let rotationDeg = obs.rotationDeg ?? 0;
  if (obs.rotationSpeedDeg) {
    rotationDeg = (rotationDeg + timeSec * obs.rotationSpeedDeg) % 360;
  }

  let active = true;
  if (obs.togglePeriodSec && obs.togglePeriodSec > 0) {
    const duty = obs.toggleDuty ?? 0.5;
    const phase = (timeSec % obs.togglePeriodSec) / obs.togglePeriodSec;
    // active means obstacle is CLOSED / blocking during [0, duty)
    active = phase < duty;
  }

  return {
    x,
    y,
    width: obs.width,
    height: obs.height,
    rotationDeg,
    active,
  };
}

export function getTargetStateAtTime(
  target: TargetConfig,
  timeSec: number
): DynamicTargetState {
  let x = target.x;
  let y = target.y;
  if (target.moveAxis && target.moveRange && target.moveSpeed) {
    const offset = Math.sin(timeSec * target.moveSpeed + (target.movePhase ?? 0)) * target.moveRange;
    if (target.moveAxis === 'x') x += offset;
    else y += offset;
  }
  return {
    x,
    y,
    width: target.width,
    height: target.height,
    bullseyeRadius: target.bullseyeRadius,
  };
}

/**
 * Swept line segment vs oriented bounding box (OBB) using slab intersection
 * in the box's local coordinate space. Prevents tunneling even at high velocities.
 */
export function segmentIntersectsBox(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cx: number,
  cy: number,
  width: number,
  height: number,
  rotationDeg = 0
): SegmentHit {
  const rad = (-rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const dx1 = x1 - cx;
  const dy1 = y1 - cy;
  const lx1 = dx1 * cos - dy1 * sin;
  const ly1 = dx1 * sin + dy1 * cos;

  const dx2 = x2 - cx;
  const dy2 = y2 - cy;
  const lx2 = dx2 * cos - dy2 * sin;
  const ly2 = dx2 * sin + dy2 * cos;

  const hw = width / 2;
  const hh = height / 2;

  const sdx = lx2 - lx1;
  const sdy = ly2 - ly1;

  let tMin = 0;
  let tMax = 1;
  let normalLocalX = 0;
  let normalLocalY = 0;

  // X slab
  if (Math.abs(sdx) < 1e-8) {
    if (lx1 < -hw || lx1 > hw) {
      return { hit: false, t: 1, point: { x: x2, y: y2 }, normal: { x: 0, y: 0 } };
    }
  } else {
    let t1 = (-hw - lx1) / sdx;
    let t2 = (hw - lx1) / sdx;
    let nx = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      nx = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      normalLocalX = nx;
      normalLocalY = 0;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) {
      return { hit: false, t: 1, point: { x: x2, y: y2 }, normal: { x: 0, y: 0 } };
    }
  }

  // Y slab
  if (Math.abs(sdy) < 1e-8) {
    if (ly1 < -hh || ly1 > hh) {
      return { hit: false, t: 1, point: { x: x2, y: y2 }, normal: { x: 0, y: 0 } };
    }
  } else {
    let t1 = (-hh - ly1) / sdy;
    let t2 = (hh - ly1) / sdy;
    let ny = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      ny = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      normalLocalX = 0;
      normalLocalY = ny;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) {
      return { hit: false, t: 1, point: { x: x2, y: y2 }, normal: { x: 0, y: 0 } };
    }
  }

  // Transform contact point and normal back to world coordinates
  const hitX = x1 + (x2 - x1) * tMin;
  const hitY = y1 + (y2 - y1) * tMin;
  const invCos = Math.cos(-rad);
  const invSin = Math.sin(-rad);
  const worldNx = normalLocalX * invCos - normalLocalY * invSin;
  const worldNy = normalLocalX * invSin + normalLocalY * invCos;

  return {
    hit: true,
    t: tMin,
    point: { x: hitX, y: hitY },
    normal: { x: worldNx, y: worldNy },
  };
}

export function segmentIntersectsCircle(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cx: number,
  cy: number,
  radius: number
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) {
    const distSq = (x1 - cx) * (x1 - cx) + (y1 - cy) * (y1 - cy);
    return distSq <= radius * radius;
  }
  const t = clamp(((cx - x1) * dx + (cy - y1) * dy) / lenSq, 0, 1);
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  const distSq = (projX - cx) * (projX - cx) + (projY - cy) * (projY - cy);
  return distSq <= radius * radius;
}

export function distancePointToPoint(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}
