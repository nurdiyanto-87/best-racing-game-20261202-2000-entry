// The AI rivals. Each one chases a point up the road (its own lookahead, its own
// offset from the centreline), brakes for corners by the curvature ahead, and gets a
// small rubber-band nudge so the race stays close to the player until the end: an AI
// far ahead eases off, one far behind pushes a little harder. Nobody is scripted to
// win or lose — the same physics as the player decides it.

import { AI_PROFILES } from './config.js';
import { createCar, stepCar } from './car.js';
import { curvatureAhead, pointAhead } from './track.js';

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function createOpponents(track, random) {
  return AI_PROFILES.map((profile, i) => {
    const def = {
      color: profile.color,
      accent: profile.accent,
      topSpeed: profile.topSpeed,
      accel: profile.accel,
      grip: 0.9,
      steer: 2.7,
    };
    // Grid slots behind the start line, alternating sides, AI ahead of the player.
    const slot = i + 1;
    const startDist = -46 - Math.floor(slot / 2) * 52;
    const lateral = slot % 2 === 0 ? -44 : 44;
    const car = createCar(track, def, startDist, lateral, profile.name);
    car.profile = profile;
    car.wobblePhase = random() * Math.PI * 2;
    return car;
  });
}

/**
 * One fixed step for one AI car. `playerProgress` is the player's unwrapped track
 * distance, used only for the rubber-band. Returns the same effect flags as stepCar.
 */
export function stepOpponent(car, track, dt, playerProgress, raceTime) {
  const profile = car.profile;
  const ahead = profile.lookahead + Math.max(0, car.speed) * 0.42;
  const target = pointAhead(track, car.sampleIndex, ahead);
  // The racing line: the car's own lateral offset, plus a slow wobble so rivals do
  // not drive in perfect lockstep.
  const wobble = Math.sin(raceTime * 0.9 + car.wobblePhase) * 14 * profile.wobble * 10;
  const lateral = profile.offset + wobble;
  const tx = target.x + -Math.sin(target.angle) * lateral;
  const ty = target.y + Math.cos(target.angle) * lateral;
  const desired = Math.atan2(ty - car.y, tx - car.x);
  const diff = wrapAngle(desired - car.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Corner speed: the sharper the turn ahead, the slower the target speed.
  const curve = curvatureAhead(track, car.sampleIndex, ahead * 0.8);
  const cornerFactor = 1 - Math.min(0.55, curve * profile.cornerBrake * 2.2);
  let targetSpeed = car.topSpeed * cornerFactor;

  // Rubber-band: keep the pack honest but close.
  const gap = car.progress - playerProgress;
  if (gap > 500) targetSpeed *= 0.94;
  else if (gap < -500) targetSpeed *= 1.05;
  if (gap > 1100) targetSpeed *= 0.92;

  const control = {
    throttle: car.speed < targetSpeed ? 1 : 0,
    brake: car.speed > targetSpeed + 60 ? 1 : 0,
    steer,
    handbrake: false,
  };
  return stepCar(car, control, dt, track);
}

/** The autopilot used for the screenshot scenes: drives the player car like a good AI. */
export function autopilotControl(car, track, dt, raceTime) {
  const ahead = 320 + Math.max(0, car.speed) * 0.42;
  const target = pointAhead(track, car.sampleIndex, ahead);
  const desired = Math.atan2(target.y - car.y, target.x - car.x);
  const diff = wrapAngle(desired - car.angle);
  const curve = curvatureAhead(track, car.sampleIndex, ahead * 0.8);
  const cornerFactor = 1 - Math.min(0.5, curve * 1.4);
  const targetSpeed = car.topSpeed * cornerFactor;
  return {
    throttle: car.speed < targetSpeed ? 1 : 0,
    brake: car.speed > targetSpeed + 60 ? 1 : 0,
    steer: Math.max(-1, Math.min(1, diff * 2.4)),
    handbrake: false,
  };
}
