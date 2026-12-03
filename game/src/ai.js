// Sunset Ridge Grand Prix — AI opponents.
// One file, one job: decide the throttle, brake and steering of every
// non-player car. Each driver follows the racing line, brakes for the
// corner ahead, and rubber-bands gently so the field stays close.

import {
  RUBBER_BAND_AHEAD,
  RUBBER_BAND_BEHIND,
  RUBBER_BAND_AHEAD_FACTOR,
  RUBBER_BAND_BEHIND_FACTOR,
} from './config.js';

// Steer a car toward a point `ahead` px up the racing line. Shared by
// the racing AI and by finished cars cruising past the line.
export function steerTowardLine(car, track, rand) {
  const lookAhead = 150 + Math.abs(car.speed) * 0.55;
  const target = track.pointAt(car.lastAlong + lookAhead);
  const wobble = (rand() - 0.5) * 0.1 * (1 - car.aggression * 0.5);
  const desired = Math.atan2(target.y - car.y, target.x - car.x) + wobble;
  let diff = desired - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  car.steerInput = Math.max(-1, Math.min(1, diff * 2.4));
}

// Steer an AI car toward a point `ahead` px up the racing line.
export function updateAI(car, track, playerProgress, dt, rand) {
  steerTowardLine(car, track, rand);

  // Brake for the corner ahead: the sharper the turn, the slower the
  // corner speed. Skilled drivers brake later and carry more speed.
  // v1.1.0: the hairpin and the S-curves are sharp enough that the
  // corner speed drops hard — an AI that brakes late runs wide onto
  // the grass, just like the player does.
  const turnAhead = track.curvatureAhead(car.lastAlong, 320);
  const cornerSpeed = 660 - Math.min(1, Math.abs(turnAhead) / 0.9) * 460;
  const skillTop = car.topSpeed * car.skill * (car.paceFactor || 1);
  const targetSpeed = Math.min(skillTop, cornerSpeed * (0.82 + car.skill * 0.18));

  if (car.speed < targetSpeed) {
    car.throttle = 1;
    car.braking = false;
  } else if (car.speed > targetSpeed + 40) {
    car.throttle = 0;
    car.braking = true;
  } else {
    car.throttle = 0.35;
    car.braking = false;
  }
  void dt;
}

// Rubber-banding: a car far ahead of the player eases off, one far
// behind finds a little extra pace. The field stays close for a whole
// race without ever feeling scripted. v1.1.0 tightened the window and
// strengthened the pull so the pack never strings out.
export function applyRubberBand(car, playerProgress) {
  const gap = car.progress - playerProgress;
  if (gap > RUBBER_BAND_AHEAD) {
    car.paceFactor = RUBBER_BAND_AHEAD_FACTOR;
  } else if (gap < -RUBBER_BAND_BEHIND) {
    car.paceFactor = RUBBER_BAND_BEHIND_FACTOR;
  } else {
    car.paceFactor = 1;
  }
}
