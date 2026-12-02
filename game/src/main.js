// Boot and the one loop: input is read every frame, the race advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between title, countdown, race, paused and results screens.
//
// ?seed=N fixes the race. ?shot=start|play|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, PLAYER_CARS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createRace, EVENT_FINISH, EVENT_LAP, PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACE, stepRace } from './race.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

// Map a page-pixel pointer position into the 1280x720 logical space.
function toLogical(clientX, clientY) {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  const ox = (window.innerWidth - 1280 * scale) / 2;
  const oy = (window.innerHeight - 720 * scale) / 2;
  return { x: (clientX - ox) / scale, y: (clientY - oy) / scale };
}

function runShot(name) {
  const { race, screen, best } = stageShot(name, seed);
  let painted = 0;
  function paint() {
    renderer.draw(race, screen, { selectedCar: 0, bestMs: best });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let race = createRace(createRandom(seed), 0);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let selectedCar = 0;
  let accumulator = 0;
  let last = performance.now();
  let lastCountdownSecond = 4;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    audio.resume();
    race = createRace(createRandom(Math.floor(Math.random() * 4294967296)), selectedCar);
    accumulator = 0;
    screen = SCREEN_COUNTDOWN;
    lastCountdownSecond = 4;
    announce(`Balapan dimulai. ${PLAYER_CARS[selectedCar].name}. 3 lap.`);
  }

  function finishRace() {
    screen = SCREEN_OVER;
    audio.jingle(race.finalPosition === 1);
    if (race.player.finishTime > 0 && (best === 0 || race.player.finishTime < best)) {
      best = race.player.finishTime;
      saveBest(best);
    }
    announce(
      race.finalPosition === 1
        ? `Menang! Waktu ${race.player.finishTime} ms.`
        : `Finish posisi ${race.finalPosition}. Waktu ${race.player.finishTime} ms.`,
    );
  }

  function handleActions() {
    const actions = input.takeActions();
    const picked = input.takeCarSelect();
    if (picked >= 0 && screen === SCREEN_TITLE) {
      selectedCar = picked;
      audio.resume();
    }
    // Clicking a car card on the title screen picks that car.
    const pointer = input.pointer();
    if (pointer.down && screen === SCREEN_TITLE) {
      const logical = toLogical(pointer.x, pointer.y);
      const cardY = 720 / 2 + 190;
      PLAYER_CARS.forEach((car, i) => {
        const cx = 1280 / 2 + (i - 1) * 210;
        if (logical.x >= cx - 95 && logical.x <= cx + 95 && logical.y >= cardY && logical.y <= cardY + 56) {
          selectedCar = i;
        }
      });
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_OVER || screen === SCREEN_PAUSED || screen === SCREEN_COUNTDOWN)) {
      startRace();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startRace();
    } else if (actions & ACTION_PAUSE && (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN)) {
      screen = SCREEN_PAUSED;
      announce('Jeda.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Lanjut balapan.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) return;
    if (screen === SCREEN_COUNTDOWN) {
      const second = Math.ceil(race.countdown - 0.2);
      if (second !== lastCountdownSecond && second >= 1 && second <= 3) {
        audio.countdownTick(false);
        lastCountdownSecond = second;
      }
    }
    const events = stepRace(race, input.control(), STEP);
    if (events & EVENT_LAP) audio.lapDing();
    if (race.phase === PHASE_RACE && screen === SCREEN_COUNTDOWN) {
      screen = SCREEN_PLAY;
      audio.countdownTick(true);
      announce('GO!');
    }
    if (race.phase === PHASE_FINISHED && screen !== SCREEN_OVER) finishRace();
    audio.setEngine(Math.min(1, race.player.speed / 700), race.player.drifting);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE) {
      accumulator = 0;
    } else if (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN) {
      while (accumulator >= STEP && (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(race, screen, { selectedCar, bestMs: best });
  }

  // Leaving the tab pauses a running race rather than letting rivals drive unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN)) {
      screen = SCREEN_PAUSED;
      announce('Jeda.');
    }
  });

  // Debug hook for local testing (read-only state for the test driver).
  window.__ember = {
    get race() {
      return race;
    },
    get screen() {
      return screen;
    },
    get selectedCar() {
      return selectedCar;
    },
  };

  announce('Ember Circuit. Pilih mobil dengan tombol 1, 2 atau 3, lalu tekan Spasi untuk start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
