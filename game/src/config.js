// Sunset Ridge Grand Prix — shared constants.
// One file, one job: every tunable number for the track, the cars, the
// race format and the feel of the game lives here and nowhere else.

export const VIEW_W = 1280;
export const VIEW_H = 800;

// Crescent Coast Circuit: control points of the closed loop, in world
// pixels. The loop runs clockwise: a long start straight along the
// bottom, a hairpin on the west side, S-curves across the north, then a
// long sweeping coastal bend down the east side back to the start.
export const TRACK_CONTROL_POINTS = [
  { x: 620, y: 1980 },
  { x: 1250, y: 2030 },
  { x: 1950, y: 2000 },
  { x: 2560, y: 1850 },
  { x: 3050, y: 1520 },
  { x: 3220, y: 1080 },
  { x: 3120, y: 660 },
  { x: 2720, y: 420 },
  { x: 2140, y: 400 },
  { x: 1780, y: 560 },
  { x: 1520, y: 380 },
  { x: 1080, y: 420 },
  { x: 700, y: 620 },
  { x: 480, y: 1010 },
  { x: 430, y: 1420 },
  { x: 500, y: 1780 },
];

export const TRACK_HALF_WIDTH = 96;
export const TRACK_SAMPLES_PER_SEGMENT = 26;

// Race format.
export const TOTAL_LAPS = 3;
export const RACER_COUNT = 6;
export const COUNTDOWN_MS = 3000;

// Speeds are px/s. Displayed km/h multiplies speed by KMH_PER_PXS.
export const KMH_PER_PXS = 0.36;
export const GRASS_MAX_FACTOR = 0.42;
export const WALL_SCRAPE_FACTOR = 0.8;
export const RUBBER_BAND_AHEAD = 420;
export const RUBBER_BAND_BEHIND = 420;

// Particles and feel.
export const DRIFT_SMOKE_RATE = 0.55;
export const MAX_PARTICLES = 420;
export const SPEED_LINES_MIN = 0.78;

// Deterministic seed: the same seed always deals the same AI jitter and
// the same decorative speckles, so a screenshot can be reproduced.
export const WORLD_SEED = 20261202;
