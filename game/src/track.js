// Sunset Ridge Grand Prix — the Crescent Coast Circuit.
// One file, one job: turn the control points into a smooth closed loop,
// answer "where on the track is this point?" and "where is the racing
// line ahead?", and find the corners so the game can warn about them.

import { TRACK_CONTROL_POINTS, TRACK_HALF_WIDTH, TRACK_SAMPLES_PER_SEGMENT } from './config.js';

// A small seeded generator so decorative details are stable between runs.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

export class Track {
  // `reversed` runs the same circuit backwards: the hairpin, the
  // S-curves and the coastal sweeper all arrive in the opposite order,
  // so the same road plays like a second track. The samples are simply
  // walked the other way round; every lookup derives from them.
  constructor(reversed = false) {
    this.reversed = reversed;
    const pts = TRACK_CONTROL_POINTS;
    const n = pts.length;
    this.samples = [];
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      for (let s = 0; s < TRACK_SAMPLES_PER_SEGMENT; s++) {
        this.samples.push(catmullRom(p0, p1, p2, p3, s / TRACK_SAMPLES_PER_SEGMENT));
      }
    }
    if (reversed) this.samples.reverse();
    // Cumulative distance along the loop, plus a tangent per sample.
    this.cum = [0];
    for (let i = 1; i <= this.samples.length; i++) {
      const a = this.samples[i - 1];
      const b = this.samples[i % this.samples.length];
      this.cum.push(this.cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
    }
    this.length = this.cum[this.samples.length];
    this.halfWidth = TRACK_HALF_WIDTH;
    this.bounds = this.computeBounds();
    this.corners = this.findCorners();
    this.chevrons = this.findChevronZones();
  }

  computeBounds() {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of this.samples) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
    return { minX: minX - 260, minY: minY - 260, maxX: maxX + 260, maxY: maxY + 260 };
  }

  // Distance -> point on the centreline, with heading in radians.
  pointAt(distance) {
    const d = ((distance % this.length) + this.length) % this.length;
    let lo = 0;
    let hi = this.samples.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.cum[mid + 1] < d) lo = mid + 1;
      else hi = mid;
    }
    const i = lo % this.samples.length;
    const j = (i + 1) % this.samples.length;
    const segLen = this.cum[i + 1] - this.cum[i] || 1;
    const t = (d - this.cum[i]) / segLen;
    const a = this.samples[i];
    const b = this.samples[j];
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      angle: Math.atan2(b.y - a.y, b.x - a.x),
      index: i,
    };
  }

  // Nearest sample to a world point; returns distance along the loop and
  // the lateral distance from the centreline (negative = left of travel).
  nearest(x, y, hintIndex = 0) {
    const n = this.samples.length;
    let best = -1;
    let bestD2 = Infinity;
    // A full scan is cheap at this sample count and never loses the car.
    for (let i = 0; i < n; i++) {
      const p = this.samples[i];
      const dx = p.x - x;
      const dy = p.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    void hintIndex;
    const a = this.samples[best];
    const b = this.samples[(best + 1) % n];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const segLen2 = abx * abx + aby * aby || 1;
    let t = ((x - a.x) * abx + (y - a.y) * aby) / segLen2;
    t = Math.max(0, Math.min(1, t));
    const px = a.x + abx * t;
    const py = a.y + aby * t;
    const along = this.cum[best] + Math.hypot(px - a.x, py - a.y);
    // Signed lateral offset: cross product of tangent and offset vector.
    const segLen = Math.sqrt(segLen2);
    const lateral = ((x - px) * aby - (y - py) * abx) / segLen;
    return { along, lateral, dist: Math.hypot(x - px, y - py), index: best };
  }

  // How sharply the road turns `ahead` px in front of a distance.
  curvatureAhead(distance, ahead) {
    const a = this.pointAt(distance + ahead * 0.4);
    const b = this.pointAt(distance + ahead);
    let turn = b.angle - a.angle;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    return turn;
  }

  // Corners: stretches where the heading changes fast. Each corner records
  // where it starts so the renderer can paint brake-zone chevrons ahead.
  findCorners() {
    const corners = [];
    const step = 40;
    let inCorner = false;
    let start = 0;
    let peak = 0;
    let direction = 0;
    for (let d = 0; d < this.length; d += step) {
      const turn = this.curvatureAhead(d, 120);
      const sharp = Math.abs(turn) > 0.16;
      if (sharp && !inCorner) {
        inCorner = true;
        start = d;
        peak = turn;
        direction = Math.sign(turn);
      } else if (sharp && inCorner) {
        if (Math.abs(turn) > Math.abs(peak)) peak = turn;
      } else if (!sharp && inCorner) {
        corners.push({ start, end: d, peak, direction, sharp: Math.abs(peak) > 0.45 });
        inCorner = false;
      }
    }
    if (inCorner) corners.push({ start, end: this.length, peak, direction, sharp: Math.abs(peak) > 0.45 });
    return corners;
  }

  // Three chevron rows before each corner, on the racing line.
  findChevronZones() {
    const zones = [];
    for (const c of this.corners) {
      for (const back of [260, 190, 120]) {
        zones.push({ distance: c.start - back, direction: c.direction });
      }
    }
    return zones;
  }
}
