// Sunset Ridge Grand Prix — car physics.
// One file, one job: move one car for one frame. Acceleration, braking,
// steering that scales with speed, grip that decides how much of the
// velocity follows the nose, grass that drags, walls that scrape. It
// knows nothing about rendering, input devices or the race rules.

import { GRASS_MAX_FACTOR, GRASS_DRAG, WALL_SCRAPE_FACTOR } from './config.js';

// Advance `car` by dt seconds. `track` supplies the road. Returns a small
// event bag the main loop turns into particles and sound.
export function stepCar(car, dt, track) {
  const events = { drift: false, scrape: false, offTrack: false, chime: false };
  const def = car;

  // --- Longitudinal: throttle, brake, reverse, drag ---------------------
  const top = def.topSpeed * (car.paceFactor || 1);
  if (car.throttle > 0 && car.speed < top) {
    car.speed += def.accel * car.throttle * dt;
  }
  if (car.braking) {
    if (car.speed > 0) {
      // Braking stops the car; it never rolls backwards on its own.
      car.speed = Math.max(0, car.speed - def.brake * dt);
    } else {
      // Holding brake at a standstill reverses, gently.
      car.speed = Math.max(-150, car.speed - def.brake * 0.4 * dt);
    }
  }
  if (car.throttle <= 0 && !car.braking) {
    // Engine braking and rolling drag.
    car.speed -= car.speed * 0.35 * dt;
    if (Math.abs(car.speed) < 4) car.speed = 0;
  }
  // Aerodynamic drag caps the top end softly.
  car.speed -= car.speed * Math.abs(car.speed) * 0.00012 * dt;

  // --- Steering: sharper at low speed, calmer at full speed ------------
  const speedFactor = Math.min(1, Math.abs(car.speed) / 260);
  const steerAuthority = def.steer * (1.15 - 0.55 * speedFactor);
  const direction = car.speed >= 0 ? 1 : -1;
  car.angle += car.steerInput * steerAuthority * speedFactor * direction * dt;

  // --- Velocity follows the nose, but only as far as grip allows --------
  const vx = Math.cos(car.angle) * car.speed;
  const vy = Math.sin(car.angle) * car.speed;
  // Keep the previous velocity direction: grip blends old and new.
  // The blend rate is grip itself, so a loose car (Falcon, grip 0.60)
  // takes ~0.22 s for its velocity to catch its nose and genuinely
  // slides through a hard corner, while a planted car (Badger, 1.00)
  // follows in ~0.09 s and barely slips. That slide is what the drift
  // smoke and skid marks below read.
  const px = car._vx ?? vx;
  const py = car._vy ?? vy;
  const blend = Math.min(1, Math.max(0.02, (def.grip * 16.4 - 5.3) * dt));
  const nvx = px + (vx - px) * blend;
  const nvy = py + (vy - py) * blend;
  car._vx = nvx;
  car._vy = nvy;
  car.x += nvx * dt;
  car.y += nvy * dt;

  // Slip: the angle between where the car points and where it travels.
  const velAngle = Math.atan2(nvy, nvx);
  let slip = velAngle - car.angle;
  while (slip > Math.PI) slip -= 2 * Math.PI;
  while (slip < -Math.PI) slip += 2 * Math.PI;
  car.slip = slip;
  const speedNow = Math.hypot(nvx, nvy);
  car.drifting = Math.abs(slip) > 0.16 && speedNow > 240 && car.speed > 0;

  // --- The road: grass drags, the wall scrapes --------------------------
  const near = track.nearest(car.x, car.y);
  car.offTrack = near.dist > track.halfWidth;
  if (car.offTrack) {
    events.offTrack = true;
    const grassTop = top * GRASS_MAX_FACTOR;
    if (speedNow > grassTop) {
      const k = grassTop / speedNow;
      car._vx *= k;
      car._vy *= k;
      car.speed *= k;
    }
    car.speed -= car.speed * GRASS_DRAG * dt;
  }
  const wallLimit = track.halfWidth + 14;
  if (near.dist > wallLimit) {
    // Push the car back onto the road edge and bleed speed off.
    const over = near.dist - wallLimit;
    const p = track.pointAt(near.along);
    const nx = Math.cos(p.angle + Math.PI / 2);
    const ny = Math.sin(p.angle + Math.PI / 2);
    const side = near.lateral >= 0 ? 1 : -1;
    // Moving by sign(lateral) along the left normal brings the car back
    // onto the road edge from either side.
    car.x += nx * side * over;
    car.y += ny * side * over;
    if (speedNow > 120) {
      events.scrape = true;
      car.scraping = true;
      car.speed *= WALL_SCRAPE_FACTOR;
      car._vx *= WALL_SCRAPE_FACTOR;
      car._vy *= WALL_SCRAPE_FACTOR;
    }
  } else {
    car.scraping = false;
  }

  // --- Lap progress: accumulate distance along the loop ------------------
  let delta = near.along - car.lastAlong;
  if (delta > track.length / 2) delta -= track.length;
  if (delta < -track.length / 2) delta += track.length;
  // Ignore the huge jump of the very first frame (lastAlong starts at 0).
  if (car._started) {
    car.progress += delta;
  } else {
    car._started = true;
  }
  car.lastAlong = near.along;

  events.drift = car.drifting;
  return events;
}

// Place a car on the grid: `back` px behind the start line, `side` px
// across the road (negative = left). Facing down the start straight.
export function placeOnGrid(car, track, back, side) {
  const p = track.pointAt(track.length - back);
  const nx = Math.cos(p.angle + Math.PI / 2);
  const ny = Math.sin(p.angle + Math.PI / 2);
  car.x = p.x + nx * side;
  car.y = p.y + ny * side;
  car.angle = p.angle;
  car.speed = 0;
  car._vx = 0;
  car._vy = 0;
  car.lastAlong = track.length - back;
  car.progress = -back;
  car._started = false;
  car.lap = 1;
}
