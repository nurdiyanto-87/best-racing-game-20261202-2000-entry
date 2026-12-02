// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh race with the autopilot driving the player's car, so the frame
// is what a real race looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { createRace, simulateRace, PHASE_FINISHED } from './race.js';
import { createRandom } from './random.js';
import { SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/**
 * Build the staged race for `name` and return the screen to draw over it. The race
 * object itself is returned too, so the caller can hand it to the renderer.
 */
export function stageShot(name, seed) {
  const random = createRandom(seed);
  const race = createRace(random, 0);
  if (name !== 'play' && name !== 'end') {
    // Title screen: the field sits on the grid behind the panel, countdown not started.
    race.countdown = 2.6;
    return { race, screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    // Drive until the player is mid-race on lap 2 and carrying speed, so the cover
    // shows the track, the car, the lap counter, the speed and the pack at once.
    for (let t = 0; t < 110; t += 2) {
      simulateRace(race, 2);
      if (race.phase === PHASE_FINISHED) break;
      const inLap = race.player.progress - (race.player.lap - 1) * race.track.length;
      if (race.player.lap >= 2 && inLap > 500 && race.player.speed > 380) break;
    }
    return { race, screen: race.phase === PHASE_FINISHED ? SCREEN_OVER : SCREEN_PLAY, best: 0 };
  }
  // End: drive until the player crosses the finish line and the results show.
  for (let t = 0; t < 300; t += 2) {
    simulateRace(race, 2);
    if (race.phase === PHASE_FINISHED) break;
  }
  return { race, screen: SCREEN_OVER, best: race.player.bestLapMs };
}

export { STEP };
