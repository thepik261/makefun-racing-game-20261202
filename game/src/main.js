// Sunset Ridge Grand Prix — game loop and state.
// One file, one job: own the screens (menu, countdown, racing, paused,
// results), run the frame loop, wire the menu buttons, and keep the lap
// and finish rules. Physics lives in physics.js, opponents in ai.js,
// drawing in render.js, the HUD in hud.js.

import {
  VIEW_W,
  VIEW_H,
  TOTAL_LAPS,
  COUNTDOWN_MS,
  DRIFT_SMOKE_RATE,
  MAX_PARTICLES,
  SKID_MAX,
  WORLD_SEED,
} from './config.js';
import { Track, mulberry32 } from './track.js';
import { PLAYER_CARS, AI_DRIVERS, makeRacer } from './cars.js';
import { stepCar, placeOnGrid } from './physics.js';
import { updateAI, applyRubberBand, steerTowardLine } from './ai.js';
import { Input } from './input.js';
import { GameAudio } from './audio.js';
import { Renderer } from './render.js';
import { Hud } from './hud.js';

const rand = mulberry32(WORLD_SEED + 7);

export class Game {
  constructor() {
    // Direction first: the track is built from it, and the toggle
    // rebuilds it. Forward runs the hairpin onto the start straight;
    // reverse runs the same road backwards, a second race on one map.
    this.reversed = false;
    this.track = new Track(this.reversed);
    this.canvas = document.getElementById('game');
    this.canvas.width = VIEW_W;
    this.canvas.height = VIEW_H;
    this.renderer = new Renderer(this.canvas);
    this.hud = new Hud(this.track);
    this.input = new Input();
    this.audio = new GameAudio();
    this.phase = 'menu';
    this.time = 0;
    this.raceTimeMs = 0;
    this.countdownMs = 0;
    this.lastLight = -1;
    this.selectedCar = 0;
    this.racers = [];
    this.player = null;
    this.particles = [];
    this.skids = [];
    this.raceOverAt = 0;
    this._lastFrame = 0;
    this._raf = 0;
    this._resultsShown = false;
    this.buildMenu();
    this.bindMenu();
    this.bindOverlays();
    this._raf = requestAnimationFrame((t) => this.loop(t));
  }

  // --- Menu ---------------------------------------------------------------
  buildMenu() {
    const wrap = document.getElementById('car-cards');
    wrap.innerHTML = '';
    PLAYER_CARS.forEach((car, i) => {
      const card = document.createElement('button');
      card.className = 'car-card' + (i === this.selectedCar ? ' selected' : '');
      card.type = 'button';
      card.dataset.car = String(i);
      const bars = (value, max) =>
        `<span class="stat"><span class="stat-label">${value.label}</span><span class="bar"><span style="width:${Math.round((value.v / max) * 100)}%;background:${car.body}"></span></span></span>`;
      card.innerHTML = `
        <span class="car-swatch" style="background:${car.body}">
          <span class="car-shape ${car.silhouette}"></span>
        </span>
        <span class="car-name">${car.name}</span>
        <span class="car-tag">${car.tagline}</span>
        <span class="car-stats">
          ${bars({ label: 'SPEED', v: car.topSpeed }, 760)}
          ${bars({ label: 'GRIP', v: car.grip }, 1)}
          ${bars({ label: 'ACCEL', v: car.accel }, 560)}
          ${bars({ label: 'BRAKE', v: car.brake }, 1000)}
        </span>
        <span class="car-blurb">${car.blurb}</span>`;
      card.addEventListener('click', () => {
        this.audio.ensure();
        this.selectedCar = i;
        this.buildMenu();
      });
      wrap.appendChild(card);
    });
  }

  bindMenu() {
    document.getElementById('start-btn').addEventListener('click', () => {
      this.audio.ensure();
      this.startRace();
    });
    document.getElementById('dir-btn').addEventListener('click', () => {
      this.audio.ensure();
      this.toggleDirection();
    });
    document.getElementById('mute-btn').addEventListener('click', () => {
      this.toggleMute();
    });
  }

  // Flip the circuit: same road, opposite direction, corners arriving
  // in reverse order. The track, the HUD minimap and the menu all
  // follow the new direction at once.
  toggleDirection() {
    this.reversed = !this.reversed;
    this.track = new Track(this.reversed);
    this.hud.track = this.track;
    document.getElementById('dir-btn').textContent = this.reversed
      ? '↻ Direction: REVERSE — same road, backwards'
      : '↻ Direction: FORWARD — Crescent Coast';
    document.getElementById('menu-subtitle').textContent = this.reversed
      ? 'Crescent Coast Circuit · REVERSE · 3 laps · 6 racers · the hairpin is now the first corner'
      : 'Crescent Coast Circuit · 3 laps · 6 racers · a hairpin that punishes late braking, S-curves and a coastal sweeper';
  }

  bindOverlays() {
    document.getElementById('resume-btn').addEventListener('click', () => {
      this.phase = 'racing';
      this.showOverlay(null);
    });
    document.getElementById('restart-btn').addEventListener('click', () => {
      this.showOverlay(null);
      this.startRace();
    });
    document.getElementById('again-btn').addEventListener('click', () => {
      this.showOverlay(null);
      this.startRace();
    });
    document.getElementById('change-car-btn').addEventListener('click', () => {
      this.showOverlay(null);
      this.phase = 'menu';
      document.getElementById('menu').classList.remove('hidden');
      document.getElementById('hud').classList.add('hidden');
      this.audio.stopEngine();
    });
  }

  toggleMute() {
    this.audio.ensure();
    this.audio.setMuted(!this.audio.muted);
    document.getElementById('mute-btn').textContent = this.audio.muted ? '🔇 Sound off' : '🔊 Sound on';
  }

  showOverlay(id) {
    for (const name of ['pause', 'results']) {
      document.getElementById(`${name}-overlay`).classList.toggle('hidden', name !== id);
    }
  }

  // --- Race setup -----------------------------------------------------------
  startRace() {
    document.getElementById('menu').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    this.showOverlay(null);
    const playerDef = PLAYER_CARS[this.selectedCar];
    this.racers = [];
    const grid = [
      { back: 30, side: -48 },
      { back: 30, side: 48 },
      { back: 130, side: -48 },
      { back: 130, side: 48 },
      { back: 230, side: -48 },
      { back: 230, side: 48 },
    ];
    // The player starts at the back of the grid: a climb through the field.
    const order = [...AI_DRIVERS, playerDef];
    order.forEach((def, i) => {
      const isPlayer = i === AI_DRIVERS.length;
      const racer = makeRacer(def, isPlayer, i);
      placeOnGrid(racer, this.track, grid[i].back, grid[i].side);
      this.racers.push(racer);
    });
    this.player = this.racers[this.racers.length - 1];
    this.particles = [];
    this.skids = [];
    this.raceTimeMs = 0;
    this.countdownMs = 0;
    this.lastLight = -1;
    this.phase = 'countdown';
    this._resultsShown = false;
    this.renderer.camera.x = this.player.x - VIEW_W / 2;
    this.renderer.camera.y = this.player.y - VIEW_H / 2;
    this.updateLights(0);
    const countNum = document.getElementById('count-num');
    countNum.textContent = '3';
    countNum.classList.remove('hidden');
    document.getElementById('lights').classList.remove('hidden');
  }

  updateLights(step) {
    const lights = document.querySelectorAll('#lights .light');
    lights.forEach((el, i) => {
      el.classList.toggle('on', i < step);
      el.classList.toggle('go', step === 4 && i < 4);
    });
    if (step === 4) {
      document.getElementById('lights').classList.add('go');
    } else {
      document.getElementById('lights').classList.remove('go');
    }
  }

  // --- Frame loop -----------------------------------------------------------
  loop(timestamp) {
    const dt = Math.min(0.05, (timestamp - (this._lastFrame || timestamp)) / 1000 || 0.016);
    this._lastFrame = timestamp;
    this.time += dt;
    if (this.input.mutePressed) this.toggleMute();
    if (this.phase === 'menu' && this.input.directionPressed) this.toggleDirection();
    if (this.phase === 'countdown') this.tickCountdown(dt);
    if (this.phase === 'racing') this.tickRace(dt);
    if (this.phase === 'paused' && this.input.pausePressed) {
      this.phase = 'racing';
      this.showOverlay(null);
    }
    if (this.phase === 'racing' && this.input.pausePressed) {
      this.phase = 'paused';
      this.audio.stopEngine();
      this.showOverlay('pause');
    }
    if (this.phase === 'racing' && this.input.restartPressed) this.startRace();
    this.updateParticles(dt);
    this.render();
    this.input.endFrame();
    this._raf = requestAnimationFrame((t) => this.loop(t));
  }

  tickCountdown(dt) {
    this.countdownMs += dt * 1000;
    const step = Math.min(3, Math.floor(this.countdownMs / 1000));
    if (step !== this.lastLight && step < 3) {
      this.audio.countdownBeep(false);
      this.lastLight = step;
    }
    this.updateLights(step + 1);
    // The big number sells the start: 3, 2, 1, then GO! with a shake.
    document.getElementById('count-num').textContent = String(3 - step);
    if (this.countdownMs >= COUNTDOWN_MS) {
      this.phase = 'racing';
      this.updateLights(4);
      this.audio.countdownBeep(true);
      this.renderer.shake = 7;
      document.getElementById('count-num').textContent = 'GO!';
      setTimeout(() => {
        document.getElementById('lights').classList.add('hidden');
        document.getElementById('count-num').classList.add('hidden');
      }, 700);
      for (const car of this.racers) car.lapStartTime = 0;
      this.hud.showMessage('GO!', 900);
    }
  }

  tickRace(dt) {
    this.raceTimeMs += dt * 1000;
    const player = this.player;

    // Player input. During a screenshot drive the game steers itself so
    // the frame holds speed and the racing line.
    if (this._shotDrive) {
      player.throttle = 1;
      player.braking = false;
      const ahead = this.track.pointAt(player.lastAlong + 200);
      const desired = Math.atan2(ahead.y - player.y, ahead.x - player.x);
      let diff = desired - player.angle;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      player.steerInput = Math.max(-1, Math.min(1, diff * 2.4));
    } else {
      player.throttle = this.phase === 'racing' ? this.input.throttle : 0;
      player.braking = this.input.braking;
      player.steerInput = this.input.steer;
    }

    for (const car of this.racers) {
      if (car.finished) {
        // Finished cars cruise on, steering down the line, and roll to a
        // stop on engine braking alone — never reversing.
        car.throttle = 0;
        car.braking = false;
        steerTowardLine(car, this.track, rand);
      } else if (!car.isPlayer) {
        applyRubberBand(car, player.progress);
        updateAI(car, this.track, player.progress, dt, rand);
      }
      const before = car.progress;
      const events = stepCar(car, dt, this.track);
      this.handleCarEvents(car, events, dt);
      // A drifting car leaves skid marks: two rear-wheel trails that
      // fade over a couple of seconds. The drift reads without sound.
      if (car.drifting && !car.finished) this.addSkids(car);
      // Lap bookkeeping: a lap ends when progress crosses a whole loop.
      // Progress starts negative (the grid sits behind the line), so the
      // lap is clamped to 1 until the first full loop is done.
      const lapNow = Math.max(1, Math.floor(car.progress / this.track.length) + 1);
      if (lapNow !== car.lap && car.progress > before) {
        const lapTime = this.raceTimeMs - car.lapStartTime;
        car.lastLapTime = lapTime;
        if (car.bestLapTime == null || lapTime < car.bestLapTime) car.bestLapTime = lapTime;
        car.lapStartTime = this.raceTimeMs;
        car.lap = lapNow;
        if (car.isPlayer) this.onPlayerLap(car, lapTime);
      }
      if (car.lap > TOTAL_LAPS && !car.finished) {
        car.finished = true;
        car.finishTime = this.raceTimeMs;
        if (car.isPlayer) this.onPlayerFinish();
      }
    }

    // Engine and skid sound follow the player.
    this.audio.updateEngine(player.speed, player.drifting || player.scraping);

    // AI cars that finished keep cruising slowly to the line.
    if (player.finished && this.time - this.raceOverAt > 1.2 && !this._resultsShown) {
      this.showResults();
    }
  }

  onPlayerLap(car, lapTime) {
    if (car.lap <= TOTAL_LAPS) {
      this.audio.lapChime();
      this.hud.showMessage(`LAP ${car.lap}/${TOTAL_LAPS} — ${Hud.formatTime(lapTime)}`);
    }
  }

  onPlayerFinish() {
    this.raceOverAt = this.time;
    this.audio.lapChime();
    this.hud.showMessage('FINISH!', 2000);
  }

  handleCarEvents(car, events, dt) {
    if (events.drift && rand() < DRIFT_SMOKE_RATE) {
      this.spawnSmoke(car);
    }
    if (events.scrape) {
      this.spawnSparks(car);
      if (car.isPlayer) this.audio.scrapeThud();
    }
    if (events.offTrack && car.isPlayer && rand() < 0.4) {
      this.spawnDust(car);
    }
    void dt;
  }

  // --- Particles ------------------------------------------------------------
  addParticle(p) {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    this.particles.push(p);
  }

  spawnSmoke(car) {
    const back = 24;
    const bx = car.x - Math.cos(car.angle) * back + (rand() - 0.5) * 10;
    const by = car.y - Math.sin(car.angle) * back + (rand() - 0.5) * 10;
    this.addParticle({
      kind: 'smoke',
      x: bx,
      y: by,
      vx: (rand() - 0.5) * 20,
      vy: (rand() - 0.5) * 20,
      size: 8 + rand() * 10,
      life: 0.9,
      maxLife: 0.9,
    });
  }

  spawnSparks(car) {
    for (let i = 0; i < 5; i++) {
      this.addParticle({
        kind: 'spark',
        x: car.x + (rand() - 0.5) * 30,
        y: car.y + (rand() - 0.5) * 30,
        vx: (rand() - 0.5) * 260,
        vy: (rand() - 0.5) * 260,
        size: 2 + rand() * 2,
        life: 0.35,
        maxLife: 0.35,
      });
    }
  }

  addSkids(car) {
    const back = 20;
    const bx = car.x - Math.cos(car.angle) * back;
    const by = car.y - Math.sin(car.angle) * back;
    const nx = Math.cos(car.angle + Math.PI / 2);
    const ny = Math.sin(car.angle + Math.PI / 2);
    for (const side of [-9, 9]) {
      if (this.skids.length >= SKID_MAX) this.skids.shift();
      this.skids.push({ x: bx + nx * side, y: by + ny * side, life: 1.4, maxLife: 1.4 });
    }
  }

  spawnDust(car) {
    this.addParticle({
      kind: 'dust',
      x: car.x + (rand() - 0.5) * 20,
      y: car.y + (rand() - 0.5) * 20,
      vx: (rand() - 0.5) * 30,
      vy: (rand() - 0.5) * 30,
      size: 5 + rand() * 6,
      life: 0.7,
      maxLife: 0.7,
    });
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const s of this.skids) s.life -= dt;
    this.skids = this.skids.filter((s) => s.life > 0);
  }

  // --- Results --------------------------------------------------------------
  showResults() {
    this._resultsShown = true;
    this.phase = 'finished';
    this.audio.stopEngine();
    const rows = this.hud.standings(this.racers);
    const pos = rows.indexOf(this.player) + 1;
    document.getElementById('results-title').textContent =
      pos === 1 ? '🏆 YOU WIN THE SUNSET RIDGE GRAND PRIX!' : `Race over — you finished ${Hud.ordinal(pos)}`;
    document.getElementById('results-sub').textContent =
      `Crescent Coast Circuit · ${this.reversed ? 'Reverse' : 'Forward'} · 3 laps · ${Hud.formatTime(this.player.finishTime ?? this.raceTimeMs)} · Best lap ${Hud.formatTime(this.player.bestLapTime)}`;
    const list = document.getElementById('results-list');
    list.innerHTML = '';
    rows.forEach((car, i) => {
      const row = document.createElement('div');
      row.className = 'result-row' + (car.isPlayer ? ' me' : '');
      const time = car.finished
        ? Hud.formatTime(car.finishTime)
        : `LAP ${Math.min(TOTAL_LAPS, car.lap)}/${TOTAL_LAPS}`;
      const label = car.isPlayer ? `YOU (${PLAYER_CARS[this.selectedCar].name})` : car.name;
      row.innerHTML = `
        <span class="result-pos">${Hud.ordinal(i + 1)}</span>
        <span class="result-dot" style="background:${car.body}"></span>
        <span class="result-name">${label}</span>
        <span class="result-time">${time}</span>`;
      list.appendChild(row);
    });
    this.showOverlay('results');
  }

  // --- Render ---------------------------------------------------------------
  render() {
    if (this.phase === 'menu') {
      // The menu sits over a slow cinematic pan of the track.
      const pan = this.track.pointAt((this.time * 120) % this.track.length);
      const ghost = this.player ?? { x: pan.x, y: pan.y, angle: pan.angle, speed: 200, topSpeed: 640 };
      this.renderer.draw({
        track: this.track,
        racers: this.racers.length ? this.racers : [this.ghostCar(pan)],
        particles: this.particles,
        skids: this.skids,
        player: ghost,
        phase: 'menu',
        time: this.time,
      });
      return;
    }
    this.renderer.draw({
      track: this.track,
      racers: this.racers,
      particles: this.particles,
      skids: this.skids,
      player: this.player,
      phase: this.phase,
      time: this.time,
    });
    if (this.phase !== 'menu') this.hud.update(this);
  }

  ghostCar(p) {
    return {
      x: p.x,
      y: p.y,
      angle: p.angle,
      speed: 200,
      topSpeed: 640,
      progress: 0,
      body: '#ffcf3d',
      trim: '#1c2733',
      silhouette: 'dart',
      isPlayer: true,
    };
  }
}

// --- Screenshot and playtest hooks ------------------------------------------
// The game itself renders every shot: these hooks only steer the same
// state machine a player would reach by driving. They exist so the
// screenshots are reproducible frames of real gameplay.
function applyShot(shot) {
  const game = window.__sr.game;
  if (!game) return;
  if (shot === 'start') {
    game.startRace();
    // All three red lights on: the grid, waiting for green.
    game.countdownMs = 2100;
    game.lastLight = 1;
    game.updateLights(3);
  } else if (shot === 'corner') {
    game.startRace();
    game.phase = 'racing';
    game._shotDrive = true;
    document.getElementById('lights').classList.add('hidden');
    document.getElementById('count-num').classList.add('hidden');
    // Lap 2, entering the hairpin, sliding: speed high, steering hard.
    const d = game.track.corners[0] ? game.track.corners[0].start - 60 : 3000;
    const p = game.track.pointAt(d);
    game.player.x = p.x;
    game.player.y = p.y;
    game.player.angle = p.angle + 0.35;
    game.player.speed = 560;
    game.player._vx = Math.cos(game.player.angle) * 560;
    game.player._vy = Math.sin(game.player.angle) * 560;
    game.player.progress = d + game.track.length;
    game.player.lastAlong = d;
    game.player.lap = 2;
    game.player.lapStartTime = 0;
    game.raceTimeMs = 51234;
    game.player.bestLapTime = 24110;
    for (let i = 0; i < 14; i++) game.spawnSmoke(game.player);
    // A rival right on the player's tail.
    const rival = game.racers[0];
    const rp = game.track.pointAt(d - 90);
    rival.x = rp.x;
    rival.y = rp.y;
    rival.angle = rp.angle;
    rival.speed = 540;
    rival.progress = d - 90 + game.track.length;
    rival.lastAlong = d - 90;
    rival.lap = 2;
  } else if (shot === 'finish') {
    game.startRace();
    game.phase = 'racing';
    document.getElementById('lights').classList.add('hidden');
    document.getElementById('count-num').classList.add('hidden');
    // Final lap, wheels on the checkered line.
    const p = game.track.pointAt(game.track.length - 26);
    game.player.x = p.x;
    game.player.y = p.y;
    game.player.angle = p.angle;
    game.player.speed = 610;
    game.player._vx = Math.cos(p.angle) * 610;
    game.player._vy = Math.sin(p.angle) * 610;
    game.player.progress = game.track.length * 2 + (game.track.length - 26);
    game.player.lastAlong = game.track.length - 26;
    game.player.lap = 3;
    game.player.lapStartTime = 0;
    game.raceTimeMs = 74210;
    game.player.bestLapTime = 23880;
    const rival = game.racers[0];
    const rp = game.track.pointAt(game.track.length - 120);
    rival.x = rp.x;
    rival.y = rp.y;
    rival.angle = rp.angle;
    rival.speed = 590;
    rival.progress = game.track.length * 2 + (game.track.length - 120);
    rival.lastAlong = game.track.length - 120;
    rival.lap = 3;
  } else if (shot === 'results') {
    game.startRace();
    game.phase = 'racing';
    document.getElementById('lights').classList.add('hidden');
    document.getElementById('count-num').classList.add('hidden');
    game.player.lap = 3;
    game.player.progress = game.track.length * 3 + 10;
    game.player.finished = true;
    game.player.finishTime = 75320;
    game.player.bestLapTime = 23880;
    game.player.lastLapTime = 24100;
    game.raceTimeMs = 75320;
    game.racers[0].finished = true;
    game.racers[0].finishTime = 76100;
    game.racers[1].finished = true;
    game.racers[1].finishTime = 77450;
    game.showResults();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const game = new Game();
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  window.__sr = {
    game,
    state() {
      return {
        phase: game.phase,
        lap: game.player ? game.player.lap : null,
        progress: game.player ? game.player.progress : null,
        position: game.player ? game.hud.positionOf(game.player, game.racers) : null,
        speed: game.player ? game.player.speed : null,
        raceTimeMs: game.raceTimeMs,
        finished: game.player ? game.player.finished : false,
      };
    },
    // Warp the player just before the finish line on the final lap, so a
    // playtest can cross it for real without driving three whole laps.
    warpToFinish() {
      const p = game.track.pointAt(game.track.length - 120);
      game.player.x = p.x;
      game.player.y = p.y;
      game.player.angle = p.angle;
      game.player.speed = 600;
      game.player._vx = Math.cos(p.angle) * 600;
      game.player._vy = Math.sin(p.angle) * 600;
      game.player.progress = game.track.length * 2 + (game.track.length - 120);
      game.player.lastAlong = game.track.length - 120;
      game.player.lap = 3;
      game.player.lapStartTime = 0;
      game.raceTimeMs = 74000;
    },
  };
  if (shot) {
    // Let one frame run so the canvas is painted before the shot state.
    requestAnimationFrame(() => {
      applyShot(shot);
      window.__sr.shotReady = true;
    });
  }
});
