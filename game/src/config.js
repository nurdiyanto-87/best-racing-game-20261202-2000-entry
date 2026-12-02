// Every tuning number, colour, car and track definition in one place.
// Ember Circuit is a top-down circuit racer: the playfield is the world the camera
// moves over (3600 x 2600), the renderer scales it to the window, so no rule below
// depends on the screen size.

export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps that make a race. */
export const LAPS = 3;

/** Half the asphalt width, in world units. */
export const ROAD_HALF = 88;

/** How many world units a car may stray past the asphalt edge before it is off-track. */
export const OFFTRACK_MARGIN = 26;

/** Pixels per second shown as one km/h on the speedometer. */
export const KMH_PER_PX = 0.42;

/**
 * The circuit, as control points for a closed Catmull-Rom spline. Start/finish sits
 * on the long bottom straight (point 0), then a fast right-hander, a hairpin up the
 * right side, an S through the top, and a long left-hand sweeper home. The shape is
 * original: no real-world circuit is copied.
 */
export const TRACK_POINTS = [
  [620, 2050], [1400, 2120], [2200, 2080], [2900, 1950], [3300, 1650],
  [3380, 1100], [3100, 700], [2500, 620], [2050, 850], [1650, 560],
  [1050, 480], [520, 640], [330, 1100], [380, 1650],
];

/** Boost pads: progress fractions along the lap where chevron pads give a burst. */
export const BOOST_PADS = [
  { at: 0.16, length: 300 },
  { at: 0.52, length: 300 },
  { at: 0.86, length: 300 },
];

/** The three cars the player can pick on the title screen (keys 1, 2, 3). */
export const PLAYER_CARS = [
  {
    name: 'Komet',
    tag: 'Seimbang — mudah dikendalikan di semua tikungan',
    color: '#ff5a3c',
    accent: '#ffd23c',
    topSpeed: 640,
    accel: 430,
    grip: 0.90,
    steer: 2.7,
  },
  {
    name: 'Rajawali',
    tag: 'Top speed tertinggi, licin di tikungan tajam',
    color: '#3ca9ff',
    accent: '#e8f6ff',
    topSpeed: 700,
    accel: 390,
    grip: 0.82,
    steer: 2.45,
  },
  {
    name: 'Badak',
    tag: 'Cengkeraman kuat, rem dan drift paling stabil',
    color: '#37d67a',
    accent: '#12351f',
    topSpeed: 600,
    accel: 470,
    grip: 0.96,
    steer: 3.0,
  },
];

/** The four AI rivals: same physics, different brains, so the field feels alive. */
export const AI_PROFILES = [
  {
    name: 'Vexa', color: '#ffb02e', accent: '#3a2500',
    topSpeed: 648, accel: 425, lookahead: 300, offset: -34,
    cornerBrake: 0.62, aggression: 1.0, wobble: 0.10,
    style: 'Agresif — menyerang di setiap lurusan',
  },
  {
    name: 'Miro', color: '#b678ff', accent: '#241040',
    topSpeed: 632, accel: 440, lookahead: 380, offset: 30,
    cornerBrake: 0.72, aggression: 0.96, wobble: 0.06,
    style: 'Halus — menjaga garis balap yang rapi',
  },
  {
    name: 'Kala', color: '#ff7ad9', accent: '#3d0a2c',
    topSpeed: 660, accel: 400, lookahead: 250, offset: 0,
    cornerBrake: 0.55, aggression: 1.04, wobble: 0.14,
    style: 'Late-braker — mengerem paling akhir',
  },
  {
    name: 'Ondo', color: '#8be9e2', accent: '#0a2e2b',
    topSpeed: 618, accel: 455, lookahead: 340, offset: 52,
    cornerBrake: 0.78, aggression: 0.92, wobble: 0.08,
    style: 'Stabil — jarang membuat kesalahan',
  },
];

export const PALETTE = {
  backdrop: '#101a12',
  grass: '#1d5c2e',
  grassDark: '#174a25',
  grassLight: '#257539',
  asphalt: '#33373d',
  asphaltEdge: '#23262b',
  kerbRed: '#d8402e',
  kerbWhite: '#f2ede2',
  line: '#f5f0dc',
  dirt: '#8a6b42',
  player: '#ff5a3c',
  text: '#f4f1e6',
  muted: '#b9c4b2',
  panel: '#10160f',
  panelEdge: '#3d5a40',
  gold: '#ffd23c',
  red: '#ff4d3d',
  green: '#3ddc74',
  boost: '#37c8ff',
  smoke: '#cfd4c8',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best race time is kept between visits (this browser only). */
export const BEST_KEY = 'ember-circuit.best-ms';
