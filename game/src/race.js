// The race itself: countdown, the field of cars, lap and position bookkeeping, the
// finish, and the visual effects (skid marks, dust, boost sparks) that make speed
// readable. No drawing here — the renderer reads this state — and no input here: the
// caller supplies the player's control each step.

import { BOOST_PADS, LAPS, PLAYER_CARS, STEP, TRACK_POINTS } from './config.js';
import { buildTrack } from './track.js';
import { collide, createCar, stepCar, updateLap } from './car.js';
import { autopilotControl, createOpponents, stepOpponent } from './opponents.js';

export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_FINISHED = 'finished';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_BOOST = 4;

const COUNTDOWN_SECONDS = 3.2;
const MAX_SKIDS = 420;
const MAX_PUFFS = 160;

function formatMs(ms) {
  if (!ms && ms !== 0) return '--:--.---';
  const total = Math.max(0, Math.floor(ms));
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const rem = total % 1000;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(rem).padStart(3, '0')}`;
}

export { formatMs };

export function createRace(seedRandom, carIndex) {
  const track = buildTrack(TRACK_POINTS);
  const def = PLAYER_CARS[carIndex] ?? PLAYER_CARS[0];
  const player = createCar(track, def, 0, -44, 'Kamu');
  player.isPlayer = true;
  const opponents = createOpponents(track, seedRandom);
  const cars = [player, ...opponents];
  return {
    track,
    player,
    opponents,
    cars,
    carIndex,
    phase: PHASE_COUNTDOWN,
    countdown: COUNTDOWN_SECONDS,
    timeMs: 0,
    time: 0,
    message: '',
    messageUntil: 0,
    skids: [],
    puffs: [],
    lapFlash: 0,
    finalPosition: 0,
    results: [],
    seedRandom,
  };
}

/** Race positions, best first, by unwrapped progress (finish time breaks ties). */
export function positions(race) {
  return [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

export function playerPosition(race) {
  return positions(race).indexOf(race.player) + 1;
}

function addSkid(race, car) {
  race.skids.push({ x: car.x, y: car.y, angle: car.angle, life: 1 });
  if (race.skids.length > MAX_SKIDS) race.skids.splice(0, race.skids.length - MAX_SKIDS);
}

function addPuff(race, x, y, color, big) {
  race.puffs.push({ x, y, vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40, life: 1, color, big: !!big });
  if (race.puffs.length > MAX_PUFFS) race.puffs.splice(0, race.puffs.length - MAX_PUFFS);
}

function showMessage(race, text, seconds) {
  race.message = text;
  race.messageUntil = race.time + seconds;
}

/** One fixed step of the whole race. `control` is the player's input (ignored until GO). */
export function stepRace(race, control, dt) {
  let events = 0;
  if (race.phase === PHASE_COUNTDOWN) {
    race.countdown -= dt;
    race.time += dt;
    if (race.countdown <= 0) {
      race.phase = PHASE_RACE;
      race.timeMs = 0;
      race.time = 0;
      for (const car of race.cars) {
        car.lapStartTime = 0;
      }
      showMessage(race, 'GO!', 1.2);
    }
    return events;
  }
  if (race.phase === PHASE_FINISHED) return events;

  race.time += dt;
  race.timeMs = Math.round(race.time * 1000);
  if (race.lapFlash > 0) race.lapFlash -= dt;
  if (race.time > race.messageUntil) race.message = '';

  // Player.
  const fx = stepCar(race.player, control, dt, race.track);
  if (fx.drifting) {
    addSkid(race, race.player);
    if (Math.random() < 0.4) addPuff(race, race.player.x, race.player.y, '#cfd4c8', false);
  }
  if (fx.offTrack && race.player.speed > 120 && Math.random() < 0.5) {
    addPuff(race, race.player.x, race.player.y, '#8a6b42', false);
  }
  if (fx.boosting && Math.random() < 0.7) {
    addPuff(race, race.player.x, race.player.y, '#37c8ff', true);
  }

  // Rivals.
  for (const ai of race.opponents) {
    if (ai.finished) continue;
    const afx = stepOpponent(ai, race.track, dt, race.player.progress, race.time);
    if (afx.drifting) addSkid(race, ai);
  }

  // Car-to-car contact.
  for (let i = 0; i < race.cars.length; i += 1) {
    for (let j = i + 1; j < race.cars.length; j += 1) {
      collide(race.cars[i], race.cars[j]);
    }
  }

  // Laps, finish, and the "FINAL LAP" call.
  for (const car of race.cars) {
    if (car.finished) continue;
    const result = updateLap(car, race.track, race.timeMs);
    if (result === 'lap' && car.isPlayer) {
      events |= EVENT_LAP;
      race.lapFlash = 1.6;
      if (car.lap === LAPS) showMessage(race, 'FINAL LAP!', 2.2);
      else showMessage(race, `LAP ${car.lap}/${LAPS}`, 1.6);
    }
    if (result === 'finished') {
      events |= EVENT_FINISH;
      if (car.isPlayer) finishRace(race);
    }
  }

  // Fade old effects.
  for (let i = race.skids.length - 1; i >= 0; i -= 1) {
    race.skids[i].life -= dt * 0.12;
    if (race.skids[i].life <= 0) race.skids.splice(i, 1);
  }
  for (let i = race.puffs.length - 1; i >= 0; i -= 1) {
    const p = race.puffs[i];
    p.life -= dt * 1.6;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.life <= 0) race.puffs.splice(i, 1);
  }
  return events;
}

/** The player crossed the line: lock the result table and stop the race. */
function finishRace(race) {
  race.phase = PHASE_FINISHED;
  const order = positions(race);
  race.finalPosition = order.indexOf(race.player) + 1;
  race.results = order.map((car, i) => ({
    pos: i + 1,
    name: car.isPlayer ? `Kamu (${PLAYER_CARS[race.carIndex].name})` : car.name,
    color: car.color,
    timeMs: car.finished ? car.finishTime : 0,
    bestLapMs: car.bestLapMs,
    isPlayer: !!car.isPlayer,
  }));
  showMessage(race, race.finalPosition === 1 ? 'MENANG!' : `FINISH — P${race.finalPosition}`, 999);
}

/**
 * Drive the race forward with the autopilot (screenshot staging and the title
 * backdrop). Returns after `seconds` of simulated race time, or when the player
 * finishes, whichever comes first.
 */
export function simulateRace(race, seconds) {
  // Skip the countdown: the staged race starts at GO.
  race.phase = PHASE_RACE;
  race.countdown = 0;
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const control = autopilotControl(race.player, race.track, STEP, race.time);
    stepRace(race, control, STEP);
    if (race.phase === PHASE_FINISHED) break;
  }
  return race;
}

/** Boost pad rectangles, in lap-progress terms, for the renderer. */
export function boostPadSpans(track) {
  return BOOST_PADS.map((pad) => ({ start: pad.at * track.length, end: (pad.at * track.length) + pad.length }));
}
