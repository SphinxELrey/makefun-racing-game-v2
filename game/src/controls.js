// Keyboard input: a set of keys held down, plus a queue of keys pressed
// since the last frame so the game can catch taps like Enter or R even
// when they happen between updates. Arrow keys and Space never scroll
// the page while the game has focus.

const HANDLED = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];

export class Keys {
  constructor() {
    this.down = new Set();
    this.tapped = new Set();
    window.addEventListener('keydown', (e) => {
      if (HANDLED.includes(e.code)) e.preventDefault();
      if (!e.repeat) this.tapped.add(e.code);
      this.down.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.down.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.down.clear();
    });
  }

  isDown(code) {
    return this.down.has(code);
  }

  // True once per physical press; consuming it clears it.
  wasPressed(code) {
    if (!this.tapped.has(code)) return false;
    this.tapped.delete(code);
    return true;
  }

  endFrame() {
    this.tapped.clear();
  }
}

// The driving controls, read off the keyboard each frame.
export function readDrive(keys) {
  const up = keys.isDown('ArrowUp') || keys.isDown('KeyW');
  const down = keys.isDown('ArrowDown') || keys.isDown('KeyS');
  const left = keys.isDown('ArrowLeft') || keys.isDown('KeyA');
  const right = keys.isDown('ArrowRight') || keys.isDown('KeyD');
  return {
    up,
    down,
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    boost: keys.isDown('Space'),
  };
}
