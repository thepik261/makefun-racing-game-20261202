// Sunset Ridge Grand Prix — keyboard input.
// One file, one job: track which keys are held down and expose them as
// plain driving inputs. The main loop reads this; menus handle the mouse.

const KEYS = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  pause: ['KeyP', 'Escape'],
  restart: ['KeyR'],
  mute: ['KeyM'],
  direction: ['KeyV'],
};

export class Input {
  constructor() {
    this.held = new Set();
    this.pressed = new Set();
    this.onKeyDown = (event) => {
      if (KEYS.up.includes(event.code) || KEYS.down.includes(event.code)) {
        event.preventDefault();
      }
      if (!event.repeat) this.pressed.add(event.code);
      this.held.add(event.code);
    };
    this.onKeyUp = (event) => {
      this.held.delete(event.code);
    };
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  heldAny(codes) {
    return codes.some((c) => this.held.has(c));
  }

  // True once for a key pressed since the last call; edge-triggered.
  wasPressed(codes) {
    for (const c of codes) {
      if (this.pressed.has(c)) return true;
    }
    return false;
  }

  endFrame() {
    this.pressed.clear();
  }

  get throttle() {
    return this.heldAny(KEYS.up) ? 1 : 0;
  }

  get braking() {
    return this.heldAny(KEYS.down);
  }

  get steer() {
    const left = this.heldAny(KEYS.left) ? 1 : 0;
    const right = this.heldAny(KEYS.right) ? 1 : 0;
    return right - left;
  }

  get pausePressed() {
    return this.wasPressed(KEYS.pause);
  }

  get restartPressed() {
    return this.wasPressed(KEYS.restart);
  }

  get mutePressed() {
    return this.wasPressed(KEYS.mute);
  }

  get directionPressed() {
    return this.wasPressed(KEYS.direction);
  }
}
