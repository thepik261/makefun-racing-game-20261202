// Sunset Ridge Grand Prix — the HUD.
// One file, one job: the interface that stays off the road. Lap counter,
// position, speed, race timer, best lap and the minimap. It reads the
// race state and writes DOM nodes; it never moves a car.

import { KMH_PER_PXS, TOTAL_LAPS, BRAKE_WARN_TURN, BRAKE_WARN_SPEED } from './config.js';

export class Hud {
  constructor(track) {
    this.track = track;
    this.lapEl = document.getElementById('hud-lap');
    this.posEl = document.getElementById('hud-pos');
    this.speedEl = document.getElementById('hud-speed');
    this.timeEl = document.getElementById('hud-time');
    this.bestEl = document.getElementById('hud-best');
    this.msgEl = document.getElementById('hud-message');
    this.brakeEl = document.getElementById('brake-warn');
    this.dirEl = document.getElementById('hud-dir');
    this.mapCanvas = document.getElementById('minimap');
    this.mapCtx = this.mapCanvas.getContext('2d');
    this.lastMessage = '';
  }

  static formatTime(ms) {
    if (ms == null) return '--:--.---';
    const total = Math.max(0, ms);
    const minutes = Math.floor(total / 60000);
    const seconds = Math.floor((total % 60000) / 1000);
    const millis = Math.floor(total % 1000);
    return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
  }

  static ordinal(n) {
    if (n === 1) return '1st';
    if (n === 2) return '2nd';
    if (n === 3) return '3rd';
    return `${n}th`;
  }

  update(state) {
    const { player, racers, raceTimeMs } = state;
    const lap = Math.min(TOTAL_LAPS, player.lap);
    this.lapEl.textContent = `LAP ${lap}/${TOTAL_LAPS}`;
    const position = this.positionOf(player, racers);
    this.posEl.textContent = `${Hud.ordinal(position)}/${racers.length}`;
    this.speedEl.textContent = `${Math.round(Math.abs(player.speed) * KMH_PER_PXS)}`;
    this.timeEl.textContent = Hud.formatTime(raceTimeMs);
    this.bestEl.textContent = `BEST ${Hud.formatTime(player.bestLapTime)}`;
    if (this.dirEl) this.dirEl.textContent = this.track.reversed ? 'REVERSE ↺' : 'FORWARD ↻';
    // BRAKE! warning: a sharp corner lies ahead and the player is still
    // carrying too much speed for it. Braking early is the fast line.
    if (this.brakeEl) {
      const turn = this.track.curvatureAhead(player.lastAlong, 300);
      const warn =
        state.phase === 'racing' &&
        Math.abs(turn) > BRAKE_WARN_TURN &&
        Math.abs(player.speed) > BRAKE_WARN_SPEED;
      this.brakeEl.classList.toggle('show', warn);
    }
    this.drawMinimap(state);
  }

  positionOf(player, racers) {
    const ordered = [...racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    return ordered.indexOf(player) + 1;
  }

  standings(racers) {
    return [...racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
  }

  showMessage(text, ms = 1600) {
    this.msgEl.textContent = text;
    this.msgEl.classList.add('show');
    this.lastMessage = text;
    clearTimeout(this._msgTimer);
    this._msgTimer = setTimeout(() => this.msgEl.classList.remove('show'), ms);
  }

  drawMinimap(state) {
    const ctx = this.mapCtx;
    const w = this.mapCanvas.width;
    const h = this.mapCanvas.height;
    const b = this.track.bounds;
    const sx = w / (b.maxX - b.minX);
    const sy = h / (b.maxY - b.minY);
    const s = Math.min(sx, sy) * 0.94;
    const ox = (w - (b.maxX - b.minX) * s) / 2;
    const oy = (h - (b.maxY - b.minY) * s) / 2;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(10, 20, 14, 0.55)';
    ctx.fillRect(0, 0, w, h);
    // Track outline.
    ctx.beginPath();
    for (let i = 0; i <= this.track.samples.length; i++) {
      const p = this.track.samples[i % this.track.samples.length];
      const x = ox + (p.x - b.minX) * s;
      const y = oy + (p.y - b.minY) * s;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 5;
    ctx.stroke();
    // Start line tick.
    const f = this.track.pointAt(0);
    ctx.fillStyle = '#ffcf3d';
    ctx.fillRect(ox + (f.x - b.minX) * s - 3, oy + (f.y - b.minY) * s - 3, 6, 6);
    // Racer dots: the player is white and bigger.
    for (const car of state.racers) {
      const x = ox + (car.x - b.minX) * s;
      const y = oy + (car.y - b.minY) * s;
      ctx.fillStyle = car.isPlayer ? '#ffffff' : car.body;
      ctx.beginPath();
      ctx.arc(x, y, car.isPlayer ? 4.5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }
}
