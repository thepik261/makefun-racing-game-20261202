// Sunset Ridge Grand Prix — shared constants.
// One file, one job: every tunable number for the track, the cars, the
// race format and the feel of the game lives here and nowhere else.

export const VIEW_W = 1280;
export const VIEW_H = 800;

// Crescent Coast Circuit: control points of the closed loop, in world
// pixels. The loop runs clockwise: a long start straight along the
// bottom, a hairpin on the west side, S-curves across the north, then a
// long sweeping coastal bend down the east side back to the start.
// v1.1.0: the west hairpin is pinched tighter (the cars dive to x=380
// then snap back east onto the start straight), the northern S-curves
// swing further, and the eastern sweeper carries a kink — three places
// where braking early is clearly faster than carrying speed in.
export const TRACK_CONTROL_POINTS = [
  { x: 620, y: 1980 },
  { x: 1250, y: 2030 },
  { x: 1950, y: 2000 },
  { x: 2560, y: 1850 },
  { x: 3100, y: 1480 },
  { x: 3200, y: 1000 },
  { x: 3120, y: 660 },
  { x: 2720, y: 420 },
  { x: 2140, y: 400 },
  { x: 1820, y: 640 },
  { x: 1480, y: 340 },
  { x: 1040, y: 500 },
  { x: 700, y: 620 },
  { x: 440, y: 990 },
  { x: 380, y: 1420 },
  { x: 540, y: 1820 },
];

export const TRACK_HALF_WIDTH = 96;
export const TRACK_SAMPLES_PER_SEGMENT = 26;

// Race format.
export const TOTAL_LAPS = 3;
export const RACER_COUNT = 6;
export const COUNTDOWN_MS = 3000;

// Speeds are px/s. Displayed km/h multiplies speed by KMH_PER_PXS.
export const KMH_PER_PXS = 0.36;
// Grass is a real penalty now: off the road the car can barely hold a
// third of its top speed, and it drags hard while it is out there.
export const GRASS_MAX_FACTOR = 0.3;
export const GRASS_DRAG = 0.9;
export const WALL_SCRAPE_FACTOR = 0.8;
// The field stays close: a car 300 px ahead eases off, one 300 px
// behind finds extra pace. Races are decided in the last corners.
export const RUBBER_BAND_AHEAD = 300;
export const RUBBER_BAND_BEHIND = 300;
export const RUBBER_BAND_AHEAD_FACTOR = 0.94;
export const RUBBER_BAND_BEHIND_FACTOR = 1.08;

// Brake warning: show BRAKE! when a corner this sharp lies ahead and
// the player is still carrying this much speed.
export const BRAKE_WARN_TURN = 0.28;
export const BRAKE_WARN_SPEED = 360;
// A corner counts as sharp (a BRAKE zone is painted for it) past this peak turn.
export const HAIRPIN_PEAK = 0.45;

// Particles and feel.
export const DRIFT_SMOKE_RATE = 0.8;
export const MAX_PARTICLES = 420;
export const SKID_MAX = 360;
export const SPEED_LINES_MIN = 0.7;
// Camera zoom at full speed: the frame pulls back so speed reads.
export const ZOOM_MIN = 0.86;

// Deterministic seed: the same seed always deals the same AI jitter and
// the same decorative speckles, so a screenshot can be reproduced.
export const WORLD_SEED = 20261202;
