// The circuit: a closed Catmull-Rom spline through the control points, sampled into a
// dense centreline. Everything about position on track — lap progress, curvature ahead,
// how far off the asphalt a car is — is answered from these samples, never from the
// control points directly.

import { ROAD_HALF } from './config.js';

/** Samples per spline segment: the centreline ends up a few hundred points long. */
const SAMPLES_PER_SEGMENT = 26;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(points) {
  const n = points.length;
  const samples = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      const [x, y] = catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT);
      samples.push({ x, y, angle: 0, dist: 0 });
    }
  }
  // Cumulative distance along the loop, then the heading of each sample.
  let length = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    a.dist = length;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  for (let i = 0; i < samples.length; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  return { samples, length, count: samples.length };
}

/**
 * The centreline sample nearest to (x, y), searching a window around `hint` (the car's
 * last sample) so the lookup stays cheap and never jumps across the track. Returns the
 * sample index, the distance to the centreline, and the signed lateral offset
 * (positive = left of the driving direction).
 */
export function nearestSample(track, x, y, hint) {
  const { samples, count } = track;
  const WINDOW = 60;
  let best = hint;
  let bestD2 = Infinity;
  for (let k = -WINDOW; k <= WINDOW; k += 1) {
    const i = (((hint + k) % count) + count) % count;
    const s = samples[i];
    const dx = x - s.x;
    const dy = y - s.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  // A car that went far off-track (or spun) may have left the window: fall back to a
  // full scan, but only when the window's best is implausibly far away.
  if (bestD2 > (ROAD_HALF + 260) * (ROAD_HALF + 260)) {
    for (let i = 0; i < count; i += 1) {
      const s = samples[i];
      const dx = x - s.x;
      const dy = y - s.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
  }
  const s = samples[best];
  const nx = Math.cos(s.angle);
  const ny = Math.sin(s.angle);
  const lateral = -(x - s.x) * ny + (y - s.y) * nx;
  return { index: best, dist: Math.sqrt(bestD2), lateral };
}

/** The centreline point `ahead` world units past sample `index` (wraps around the loop). */
export function pointAhead(track, index, ahead) {
  const { samples, length, count } = track;
  let dist = samples[index].dist + ahead;
  dist = ((dist % length) + length) % length;
  // Binary search would be neater; the table is small and this runs once per car per step.
  let lo = 0;
  let hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].dist <= dist) lo = mid;
    else hi = mid - 1;
  }
  return samples[lo];
}

/**
 * How sharply the track turns `ahead` units past `index`: the heading change over a
 * short chord, in radians. Near 0 on a straight, large before a hairpin — the AI
 * brakes on this number.
 */
export function curvatureAhead(track, index, ahead) {
  const a = pointAhead(track, index, ahead).angle;
  const b = pointAhead(track, index, ahead + 120).angle;
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

/** True when (x, y) is on the asphalt (within the road half-width of the centreline). */
export function onRoad(track, x, y, hint) {
  const near = nearestSample(track, x, y, hint);
  return { on: near.dist <= ROAD_HALF, near };
}
