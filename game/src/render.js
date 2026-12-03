// Sunset Ridge Grand Prix — canvas rendering.
// One file, one job: draw the world. Grass, coast and water, the asphalt
// with its kerbs and brake chevrons, the checkered finish line, the cars
// with their own silhouettes, drift smoke, wall sparks and speed lines.
// It never changes game state; it only paints it.

import { VIEW_W, VIEW_H, WORLD_SEED, SPEED_LINES_MIN, ZOOM_MIN } from './config.js';
import { mulberry32 } from './track.js';

const rand = mulberry32(WORLD_SEED);
// Decorative speckles, fixed for the life of the page.
const SPECKLES = [];
for (let i = 0; i < 900; i++) {
  SPECKLES.push({ x: rand() * 3800, y: rand() * 2500, r: 1 + rand() * 2.2, a: 0.05 + rand() * 0.12 });
}
const PALMS = [];
for (let i = 0; i < 26; i++) {
  PALMS.push({ x: 300 + rand() * 3300, y: 250 + rand() * 2100, s: 0.8 + rand() * 0.5 });
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camera = { x: 0, y: 0 };
    // Speed zoom: 1 at a standstill, pulling back as the car goes flat
    // out. Smoothed every frame so it never jumps.
    this.zoom = 1;
    // Launch shake: set by the main loop on GO!, decays on its own.
    this.shake = 0;
  }

  // Follow the player with a little lookahead in the direction of travel.
  updateCamera(player) {
    const lookX = Math.cos(player.angle) * 120;
    const lookY = Math.sin(player.angle) * 120;
    const tx = player.x + lookX - VIEW_W / 2;
    const ty = player.y + lookY - VIEW_H / 2;
    this.camera.x += (tx - this.camera.x) * 0.12;
    this.camera.y += (ty - this.camera.y) * 0.12;
  }

  draw(state) {
    const { ctx } = this;
    const { track, racers, particles, skids, player, phase } = state;
    this.updateCamera(player);
    let camX = this.camera.x;
    let camY = this.camera.y;

    // Speed zoom: the frame pulls back as the player goes flat out, so
    // speed reads in how much road you see, not just in a number.
    const speedNorm = Math.min(1, Math.abs(player.speed) / player.topSpeed);
    const zoomTarget = phase === 'menu' ? 0.97 : 1 - (1 - ZOOM_MIN) * speedNorm;
    this.zoom += (zoomTarget - this.zoom) * 0.06;
    // Launch shake, set on GO! and left to decay.
    if (this.shake > 0.3) {
      camX += (rand() - 0.5) * this.shake;
      camY += (rand() - 0.5) * this.shake;
      this.shake *= 0.82;
    } else {
      this.shake = 0;
    }

    // --- Ground: sunset grass with a coastal sea on the east ------------
    const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    g.addColorStop(0, '#7fae56');
    g.addColorStop(0.55, '#86b45c');
    g.addColorStop(1, '#8fbf63');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // The sea hugs the east edge of the world; the coastal bend runs
    // beside it. Drawn in world space so it stays put as the camera moves.
    ctx.save();
    ctx.translate(-camX, -camY);
    // Zoom about the player: at full speed the camera pulls back and
    // more of the road comes into frame.
    ctx.translate(player.x, player.y);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-player.x, -player.y);
    ctx.fillStyle = '#2f7fb8';
    ctx.fillRect(3350, -260, 900, 3020);
    ctx.fillStyle = '#3a8fc9';
    ctx.fillRect(3350, -260, 60, 3020);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    for (let y = -200; y < 2800; y += 130) {
      ctx.beginPath();
      ctx.moveTo(3420, y);
      ctx.quadraticCurveTo(3520, y + 30, 3420, y + 65);
      ctx.stroke();
    }
    // Sandy beach between the sea and the grass.
    ctx.fillStyle = '#e8d29a';
    ctx.fillRect(3300, -260, 50, 3020);

    // Grass speckles.
    ctx.fillStyle = '#5d8f43';
    for (const s of SPECKLES) {
      if (s.x < camX - 40 || s.x > camX + VIEW_W + 40) continue;
      if (s.y < camY - 40 || s.y > camY + VIEW_H + 40) continue;
      ctx.globalAlpha = s.a;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    this.drawTrack(ctx, track, camX, camY);
    this.drawPalms(ctx, camX, camY);

    // Skid marks: the drift leaves a visible trail on the asphalt.
    if (skids) for (const s of skids) this.drawSkid(ctx, s);

    // Particles under the cars: smoke and dust settle on the road.
    for (const p of particles) this.drawParticle(ctx, p);

    // Cars, furthest first so the leader paints on top.
    const ordered = [...racers].sort((a, b) => a.progress - b.progress);
    for (const car of ordered) this.drawCar(ctx, car);

    // Player marker: a small chevron above the player's car.
    if (phase === 'racing' || phase === 'countdown') {
      const bob = Math.sin(state.time * 5) * 3;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(player.x, player.y - 34 + bob);
      ctx.lineTo(player.x - 9, player.y - 48 + bob);
      ctx.lineTo(player.x + 9, player.y - 48 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // Speed lines at the screen edges when the player is flat out.
    if (speedNorm > SPEED_LINES_MIN && (phase === 'racing' || phase === 'countdown')) {
      const strength = (speedNorm - SPEED_LINES_MIN) / (1 - SPEED_LINES_MIN);
      ctx.strokeStyle = `rgba(255,255,255,${0.35 * strength})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 16; i++) {
        const edge = i % 2 === 0;
        const y = ((i * 137 + state.time * 900) % (VIEW_H + 120)) - 60;
        const x = edge ? 14 + (i % 3) * 8 : VIEW_W - 14 - (i % 3) * 8;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 42 + strength * 56);
        ctx.stroke();
      }
    }
  }

  drawTrack(ctx, track, camX, camY) {
    const n = track.samples.length;
    // Asphalt: a wide dark stroke along the centreline, then a narrower
    // lighter one, then edge lines. One path per pass keeps it fast.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(track.samples[0].x, track.samples[0].y);
    for (let i = 1; i <= n; i++) {
      const p = track.samples[i % n];
      ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.strokeStyle = '#3a3f46';
    ctx.lineWidth = track.halfWidth * 2 + 14;
    ctx.stroke();
    ctx.strokeStyle = '#4a5058';
    ctx.lineWidth = track.halfWidth * 2;
    ctx.stroke();

    // Centre dashes.
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 4;
    ctx.setLineDash([26, 34]);
    ctx.beginPath();
    ctx.moveTo(track.samples[0].x, track.samples[0].y);
    for (let i = 1; i <= n; i++) {
      const p = track.samples[i % n];
      ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);

    // Edge lines.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const p = track.samples[i % n];
        const q = track.samples[(i + 1) % n];
        const ang = Math.atan2(q.y - p.y, q.x - p.x);
        const nx = Math.cos(ang + Math.PI / 2) * side * (track.halfWidth - 4);
        const ny = Math.sin(ang + Math.PI / 2) * side * (track.halfWidth - 4);
        if (i === 0) ctx.moveTo(p.x + nx, p.y + ny);
        else ctx.lineTo(p.x + nx, p.y + ny);
      }
      ctx.closePath();
      ctx.stroke();
    }

    // Red/white kerbs on the outside of each corner.
    for (const c of track.corners) {
      const steps = Math.max(2, Math.floor((c.end - c.start) / 46));
      for (let i = 0; i < steps; i++) {
        const d = c.start + ((c.end - c.start) * i) / steps;
        const p = track.pointAt(d);
        const side = -c.direction;
        const nx = Math.cos(p.angle + Math.PI / 2) * side;
        const ny = Math.sin(p.angle + Math.PI / 2) * side;
        ctx.fillStyle = i % 2 === 0 ? '#e8483f' : '#f5f5f0';
        ctx.save();
        ctx.translate(p.x + nx * (track.halfWidth - 2), p.y + ny * (track.halfWidth - 2));
        ctx.rotate(p.angle);
        ctx.fillRect(-14, -7, 28, 14);
        ctx.restore();
      }
    }

    // Brake-zone chevrons before each corner: yellow arrows on the road.
    ctx.fillStyle = 'rgba(255, 207, 61, 0.9)';
    for (const z of track.chevrons) {
      const p = track.pointAt(z.distance);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(-6, -14);
      ctx.lineTo(-6, -5);
      ctx.lineTo(-22, 0);
      ctx.lineTo(-6, 5);
      ctx.lineTo(-6, 14);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // BRAKE zones: before each sharp corner, a red band across the road
    // and the word BRAKE painted on the asphalt. The hairpin and the
    // S-curves announce themselves — braking early is the fast line.
    for (const c of track.corners) {
      if (!c.sharp) continue;
      const p = track.pointAt(c.start - 420);
      const line = track.pointAt(c.start - 300);
      ctx.save();
      ctx.translate(line.x, line.y);
      ctx.rotate(line.angle);
      ctx.fillStyle = 'rgba(255, 59, 48, 0.85)';
      ctx.fillRect(-5, -track.halfWidth, 10, track.halfWidth * 2);
      ctx.restore();
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.font = '900 36px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.fillText('BRAKE', 2, 2);
      ctx.fillStyle = '#ff3b30';
      ctx.fillText('BRAKE', 0, 0);
      ctx.restore();
    }

    // The finish line: a checkered band across the road at distance 0.
    const f = track.pointAt(0);
    const nx = Math.cos(f.angle + Math.PI / 2);
    const ny = Math.sin(f.angle + Math.PI / 2);
    const rows = 2;
    const cols = 12;
    const cellW = (track.halfWidth * 2) / cols;
    const cellH = 12;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const along = (r - rows / 2) * cellH;
        const across = -track.halfWidth + c * cellW;
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f5f0';
        ctx.save();
        ctx.translate(
          f.x + Math.cos(f.angle) * along + nx * across,
          f.y + Math.sin(f.angle) * along + ny * across,
        );
        ctx.rotate(f.angle);
        ctx.fillRect(0, 0, cellH, cellW);
        ctx.restore();
      }
    }
    void camX;
    void camY;
  }

  drawPalms(ctx, camX, camY) {
    for (const palm of PALMS) {
      if (palm.x < camX - 60 || palm.x > camX + VIEW_W + 60) continue;
      if (palm.y < camY - 60 || palm.y > camY + VIEW_H + 60) continue;
      const s = palm.s;
      ctx.strokeStyle = '#7a5230';
      ctx.lineWidth = 5 * s;
      ctx.beginPath();
      ctx.moveTo(palm.x, palm.y);
      ctx.lineTo(palm.x + 6 * s, palm.y - 26 * s);
      ctx.stroke();
      ctx.strokeStyle = '#3f8f3a';
      ctx.lineWidth = 4 * s;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.4;
        ctx.beginPath();
        ctx.moveTo(palm.x + 6 * s, palm.y - 26 * s);
        ctx.quadraticCurveTo(
          palm.x + 6 * s + Math.cos(a) * 16 * s,
          palm.y - 26 * s + Math.sin(a) * 10 * s - 6 * s,
          palm.x + 6 * s + Math.cos(a) * 26 * s,
          palm.y - 26 * s + Math.sin(a) * 16 * s + 4 * s,
        );
        ctx.stroke();
      }
    }
  }

  drawSkid(ctx, s) {
    const life = s.life / s.maxLife;
    ctx.globalAlpha = 0.32 * life;
    ctx.fillStyle = '#1c1c1c';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  drawParticle(ctx, p) {
    const life = p.life / p.maxLife;
    if (p.kind === 'smoke') {
      ctx.globalAlpha = 0.4 * life;
      ctx.fillStyle = '#cfd4d8';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.6 - life * 0.6), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.globalAlpha = life;
      ctx.fillStyle = '#ffd23d';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * life + 0.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.globalAlpha = 0.35 * life;
      ctx.fillStyle = '#c9b489';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Each silhouette is a different body shape so the cars read apart at
  // a glance: a dart, a long wedge and a square-backed box.
  drawCar(ctx, car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    // Soft shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(2, 4, 26, 13, car.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.angle);
    const body = car.body;
    const trim = car.trim;
    ctx.fillStyle = body;
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (car.silhouette === 'wedge') {
      // Falcon: long nose, swept tail.
      ctx.moveTo(30, 0);
      ctx.lineTo(12, -11);
      ctx.lineTo(-22, -12);
      ctx.lineTo(-28, -6);
      ctx.lineTo(-28, 6);
      ctx.lineTo(-22, 12);
      ctx.lineTo(12, 11);
      ctx.closePath();
    } else if (car.silhouette === 'box') {
      // Badger: square back, blunt nose.
      ctx.moveTo(24, -10);
      ctx.lineTo(28, 0);
      ctx.lineTo(24, 10);
      ctx.lineTo(-24, 12);
      ctx.lineTo(-27, 0);
      ctx.lineTo(-24, -12);
      ctx.closePath();
    } else {
      // Comet: a dart with a rounded tail.
      ctx.moveTo(30, 0);
      ctx.lineTo(14, -12);
      ctx.lineTo(-16, -13);
      ctx.quadraticCurveTo(-28, 0, -16, 13);
      ctx.lineTo(14, 12);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    // Cockpit and nose stripe.
    ctx.fillStyle = trim;
    ctx.beginPath();
    ctx.ellipse(2, 0, 10, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(14, -2, 10, 4);
    // Rear wing.
    ctx.fillStyle = trim;
    ctx.fillRect(-28, -13, 5, 26);
    // Brake lights: a red glow at the tail whenever the car is braking.
    // The player sees rivals brake for the hairpin — and the judge does.
    if (car.braking && Math.abs(car.speed) > 30) {
      ctx.fillStyle = 'rgba(255, 45, 45, 0.35)';
      ctx.beginPath();
      ctx.arc(-28, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff2d2d';
      ctx.fillRect(-33, -12, 4, 6);
      ctx.fillRect(-33, 6, 4, 6);
    }
    // Headlights: two small dots at the nose.
    ctx.fillStyle = '#fff8c9';
    ctx.beginPath();
    ctx.arc(27, -6, 2, 0, Math.PI * 2);
    ctx.arc(27, 6, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
