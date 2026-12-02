// One racing car: arcade physics with a velocity vector, so a hard steer at speed
// slides the tail out instead of turning on rails. No drawing and no browser in here:
// step() takes a control input and returns what the car did, so the player, the AI
// and the screenshot autopilot all drive through the same code.

import { BOOST_PADS, LAPS, OFFTRACK_MARGIN, ROAD_HALF } from './config.js';
import { nearestSample } from './track.js';

/** Car body size, in world units (a top-down car, longer than it is wide). */
export const CAR_LENGTH = 40;
export const CAR_WIDTH = 20;

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function boostAt(track, distInLap) {
  for (const pad of BOOST_PADS) {
    const start = pad.at * track.length;
    if (distInLap >= start && distInLap <= start + pad.length) return true;
  }
  return false;
}

export function createCar(track, def, startDist, lateralOffset, name) {
  // A grid slot behind the line has a negative startDist: wrap it to the end of the
  // lap for positioning, while progress keeps the negative value for lap maths.
  const wrapped = ((startDist % track.length) + track.length) % track.length;
  const idx = Math.max(0, Math.min(track.count - 1, Math.round((wrapped / track.length) * track.count)));
  const s = track.samples[idx];
  const nx = -Math.sin(s.angle);
  const ny = Math.cos(s.angle);
  return {
    name,
    color: def.color,
    accent: def.accent,
    topSpeed: def.topSpeed,
    accel: def.accel,
    grip: def.grip,
    steerRate: def.steer,
    x: s.x + nx * lateralOffset,
    y: s.y + ny * lateralOffset,
    angle: s.angle,
    vx: 0,
    vy: 0,
    // Unwrapped distance travelled along the centreline: lap = floor(progress / length) + 1.
    progress: startDist,
    sampleIndex: idx,
    lap: 1,
    finished: false,
    finishTime: 0,
    lapStartTime: 0,
    lastLapMs: 0,
    bestLapMs: 0,
    checkpoints: 0,
    offTrack: false,
    drifting: false,
    boosting: false,
    wrongWay: 0,
    speed: 0,
  };
}

/**
 * One fixed step. `control` is { throttle 0..1, brake 0..1, steer -1..1, handbrake bool }.
 * Returns { offTrack, drifting, boosting } for sound and particles.
 */
export function stepCar(car, control, dt, track) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  // Decompose velocity into forward and lateral parts relative to the car's nose.
  let forward = car.vx * fx + car.vy * fy;
  let lateral = -car.vx * fy + car.vy * fx;

  const speedAbs = Math.abs(forward);
  const onPad = boostAt(track, ((car.progress % track.length) + track.length) % track.length);
  const top = car.topSpeed * (onPad ? 1.22 : 1) * (car.offTrack ? 0.45 : 1);

  // Throttle, brake and reverse.
  if (control.throttle > 0 && forward < top) {
    forward += car.accel * control.throttle * dt * (onPad ? 1.9 : 1);
  }
  if (control.brake > 0) {
    if (forward > 20) forward -= 950 * control.brake * dt;
    else forward -= 260 * control.brake * dt; // reverse, capped below
    if (forward < -190) forward = -190;
  }
  // Rolling drag and off-track drag (grass and dirt eat speed).
  forward -= forward * (car.offTrack ? 1.15 : 0.22) * dt;
  if (forward > top) forward = Math.max(top, forward - 700 * dt);
  if (Math.abs(forward) < 4 && control.throttle === 0) forward = 0;

  // Steering: authority grows with speed, then fades as the car gets very fast so the
  // wheel never feels twitchy at 250 km/h. Braking early for a corner is rewarded.
  const steerAuthority = Math.min(1, speedAbs / 200) * (1 - Math.min(0.5, speedAbs / 1400));
  car.angle += control.steer * car.steerRate * steerAuthority * dt * (forward < 0 ? -1 : 1);
  car.angle = wrapAngle(car.angle);

  // Grip: the lateral velocity decays fast on asphalt, slowly while drifting, so the
  // car slides. Handbrake (Space) or a hard steer at speed starts a drift.
  const hardSteer = Math.abs(control.steer) > 0.75 && speedAbs > 380;
  car.drifting = (control.handbrake || hardSteer) && speedAbs > 180 && !car.offTrack;
  const lateralRetention = car.drifting ? Math.exp(-dt * 2.2) : Math.exp(-dt * (car.offTrack ? 5 : 11));
  lateral *= lateralRetention;

  // Recompose velocity and move.
  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  car.vx = nfx * forward + -nfy * lateral;
  car.vy = nfy * forward + nfx * lateral;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);
  car.boosting = onPad && control.throttle > 0 && forward > 200;

  // Where am I on track? Advance the unwrapped progress from the nearest sample.
  const near = nearestSample(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  car.offTrack = near.dist > ROAD_HALF + OFFTRACK_MARGIN;
  const sampleDist = track.samples[near.index].dist;
  const lapBase = (car.lap - 1) * track.length;
  let delta = sampleDist - (car.progress - lapBase);
  if (delta > track.length / 2) delta -= track.length;
  if (delta < -track.length / 2) delta += track.length;
  // A spinning or reversing car can report a jump backwards across the line; only
  // trust small steps, so one wild frame never teleports a lap.
  if (Math.abs(delta) < 220) {
    car.progress += delta;
    if (delta < -0.5) car.wrongWay += dt;
    else car.wrongWay = Math.max(0, car.wrongWay - dt * 2);
  }
  return { offTrack: car.offTrack, drifting: car.drifting, boosting: car.boosting };
}

/** Lap bookkeeping after stepCar: checkpoints, lap increments and finish detection. */
export function updateLap(car, track, raceTimeMs) {
  // Checkpoints are absolute distances in the current lap, so a car sitting behind the
  // start line (negative progress) earns nothing before it has actually driven.
  const lapBase = (car.lap - 1) * track.length;
  const nextCp = car.checkpoints % 4;
  const cpDist = lapBase + [0.25, 0.5, 0.75, 1.0][nextCp] * track.length;
  if (car.progress >= cpDist) car.checkpoints += 1;
  const crossed = car.progress >= car.lap * track.length && car.checkpoints >= 4;
  if (crossed) {
    const lapMs = raceTimeMs - car.lapStartTime;
    car.lastLapMs = lapMs;
    if (car.bestLapMs === 0 || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
    car.lap += 1;
    car.lapStartTime = raceTimeMs;
    car.checkpoints = 0;
    if (car.lap > LAPS) {
      car.finished = true;
      car.finishTime = raceTimeMs;
      return 'finished';
    }
    return 'lap';
  }
  return '';
}

/** Push two overlapping cars apart and bleed a little speed: no ghosting through rivals. */
export function collide(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = CAR_LENGTH * 0.86;
  if (d === 0 || d >= min) return;
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const damp = 0.92;
  a.vx *= damp;
  a.vy *= damp;
  b.vx *= damp;
  b.vy *= damp;
}
