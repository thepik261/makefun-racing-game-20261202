// Sunset Ridge Grand Prix — the cars.
// One file, one job: what each car is. Three player cars with genuinely
// different handling, and the five AI drivers with their own colours,
// skill and temperament. No code here moves a car; that is physics.js
// and ai.js.
//
// v1.1.0: the three profiles are pulled far apart so each one races a
// different race. Falcon is the fastest car on the grid and the
// loosest — it slides through every corner and only wins if you brake
// early and trust the drift. Badger is the slowest on the straight and
// the quickest everywhere else: full grip, the strongest brakes, the
// best launch. Comet sits between them. Pick wrong for the hairpin and
// you feel it for three laps.

export const PLAYER_CARS = [
  {
    id: 'comet',
    name: 'Comet',
    tagline: 'Balanced all-rounder',
    body: '#ffcf3d',
    trim: '#1c2733',
    topSpeed: 640,
    accel: 430,
    brake: 780,
    grip: 0.88,
    steer: 2.55,
    silhouette: 'dart',
    blurb: 'Even temper, even speed. Forgiving in the S-curves, quick enough everywhere.',
  },
  {
    id: 'falcon',
    name: 'Falcon',
    tagline: 'Top speed, loose tail',
    body: '#e8483f',
    trim: '#ffd9d4',
    topSpeed: 735,
    accel: 400,
    brake: 680,
    grip: 0.6,
    steer: 3.0,
    silhouette: 'wedge',
    blurb: 'Fastest on the coastal straight by a clear margin — and it slides everywhere. Brake early, trust the drift, or the hairpin eats you.',
  },
  {
    id: 'badger',
    name: 'Badger',
    tagline: 'Grip first, speed second',
    body: '#3fae6a',
    trim: '#e8f7ee',
    topSpeed: 565,
    accel: 520,
    brake: 920,
    grip: 1.0,
    steer: 2.3,
    silhouette: 'box',
    blurb: 'Planted through the hairpin and the S-curves, and it out-brakes everyone into every corner. Gives it all back on the long straight.',
  },
];

// The AI field races the same three archetypes: Kaito in a Falcon, Sofia
// in a Badger, the rest in Comets. Skill is bunched tight on purpose —
// nobody walks away, and the rubber band keeps the pack together.
export const AI_DRIVERS = [
  { name: 'Mira', body: '#7a5cff', trim: '#efeaff', skill: 0.99, aggression: 0.55, silhouette: 'dart', topSpeed: 640, accel: 430, brake: 780, grip: 0.88, steer: 2.55 },
  { name: 'Kaito', body: '#2fa8ff', trim: '#e2f3ff', skill: 0.97, aggression: 0.8, silhouette: 'wedge', topSpeed: 705, accel: 400, brake: 680, grip: 0.62, steer: 3.0 },
  { name: 'Sofia', body: '#ff7ab8', trim: '#ffe9f3', skill: 0.96, aggression: 0.45, silhouette: 'box', topSpeed: 580, accel: 500, brake: 900, grip: 1.0, steer: 2.35 },
  { name: 'Ravi', body: '#ff8a2a', trim: '#fff1e2', skill: 0.945, aggression: 0.7, silhouette: 'dart', topSpeed: 628, accel: 425, brake: 760, grip: 0.86, steer: 2.6 },
  { name: 'Lena', body: '#9b6bff', trim: '#f0eaff', skill: 0.93, aggression: 0.35, silhouette: 'box', topSpeed: 600, accel: 450, brake: 800, grip: 0.94, steer: 2.4 },
];

// A racer at runtime: position, heading, speed and race progress. The
// physics step owns these fields; nothing else writes them directly.
export function makeRacer(def, isPlayer, gridSlot) {
  return {
    name: def.name,
    isPlayer,
    body: def.body,
    trim: def.trim,
    topSpeed: def.topSpeed,
    accel: def.accel,
    brake: def.brake,
    grip: def.grip,
    steer: def.steer,
    silhouette: def.silhouette,
    skill: def.skill ?? 1,
    aggression: def.aggression ?? 0.5,
    gridSlot,
    x: 0,
    y: 0,
    angle: 0,
    speed: 0,
    // Race progress in px along the loop, accumulated across laps.
    progress: 0,
    lastAlong: 0,
    lap: 1,
    lapStartTime: 0,
    lastLapTime: null,
    bestLapTime: null,
    finished: false,
    finishTime: null,
    offTrack: false,
    drifting: false,
    scraping: false,
    // Steering/speed inputs, set by the player or the AI each frame.
    throttle: 0,
    braking: false,
    steerInput: 0,
    // Slip angle between heading and velocity, for drift smoke.
    slip: 0,
    // Rubber-band nudge applied by ai.js; 1 means no nudge.
    paceFactor: 1,
  };
}
