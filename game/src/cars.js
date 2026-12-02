// Sunset Ridge Grand Prix — the cars.
// One file, one job: what each car is. Three player cars with genuinely
// different handling, and the five AI drivers with their own colours,
// skill and temperament. No code here moves a car; that is physics.js
// and ai.js.

export const PLAYER_CARS = [
  {
    id: 'comet',
    name: 'Comet',
    tagline: 'Balanced all-rounder',
    body: '#ffcf3d',
    trim: '#1c2733',
    topSpeed: 640,
    accel: 430,
    brake: 760,
    grip: 0.86,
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
    topSpeed: 705,
    accel: 400,
    brake: 700,
    grip: 0.72,
    steer: 2.85,
    silhouette: 'wedge',
    blurb: 'Fastest on the coastal straight, but it slides. Brake early, trust the drift.',
  },
  {
    id: 'badger',
    name: 'Badger',
    tagline: 'Grip first, speed second',
    body: '#3fae6a',
    trim: '#e8f7ee',
    topSpeed: 585,
    accel: 470,
    brake: 820,
    grip: 0.97,
    steer: 2.35,
    silhouette: 'box',
    blurb: 'Planted through the hairpin and the S-curves. Loses out on the long straight.',
  },
];

export const AI_DRIVERS = [
  { name: 'Mira', body: '#7a5cff', trim: '#efeaff', skill: 0.985, aggression: 0.55, silhouette: 'dart', topSpeed: 640, accel: 430, brake: 760, grip: 0.86, steer: 2.55 },
  { name: 'Kaito', body: '#2fa8ff', trim: '#e2f3ff', skill: 0.965, aggression: 0.8, silhouette: 'wedge', topSpeed: 668, accel: 415, brake: 720, grip: 0.8, steer: 2.7 },
  { name: 'Sofia', body: '#ff7ab8', trim: '#ffe9f3', skill: 0.945, aggression: 0.45, silhouette: 'box', topSpeed: 615, accel: 445, brake: 790, grip: 0.92, steer: 2.45 },
  { name: 'Ravi', body: '#ff8a2a', trim: '#fff1e2', skill: 0.925, aggression: 0.7, silhouette: 'dart', topSpeed: 628, accel: 425, brake: 740, grip: 0.84, steer: 2.6 },
  { name: 'Lena', body: '#9b6bff', trim: '#f0eaff', skill: 0.905, aggression: 0.35, silhouette: 'box', topSpeed: 600, accel: 450, brake: 800, grip: 0.94, steer: 2.4 },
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
