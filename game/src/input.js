// Keyboard and mouse. Keys are tracked as held (for walking) and freshly pressed (for one-shot actions),
// and the mouse position is mapped from the scaled page onto the 1280x800 canvas.
import { VIEW_H, VIEW_W } from './config.js';

const BLOCK_DEFAULT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab']);

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const mouse = { x: VIEW_W / 2, y: VIEW_H / 2, down: false, clicked: false, rightClicked: false };

  window.addEventListener('keydown', (e) => {
    if (BLOCK_DEFAULT.has(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    held.add(e.code);
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => {
    held.clear();
    mouse.down = false;
  });

  const toCanvas = (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * VIEW_W;
    mouse.y = ((e.clientY - rect.top) / rect.height) * VIEW_H;
  };
  canvas.addEventListener('mousemove', toCanvas);
  canvas.addEventListener('mousedown', (e) => {
    toCanvas(e);
    if (e.button === 0) {
      mouse.down = true;
      mouse.clicked = true;
    } else if (e.button === 2) {
      mouse.rightClicked = true;
    }
    e.preventDefault();
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) mouse.down = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    held,
    mouse,
    /** True once per key press, then forgotten. */
    took(code) {
      if (!pressed.has(code)) return false;
      pressed.delete(code);
      return true;
    },
    anyKey() {
      return pressed.size > 0;
    },
    /** The walking direction from WASD and the arrow keys. */
    moveAxis() {
      const x = (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) - (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0);
      const y = (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0) - (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0);
      return { x, y };
    },
    endFrame() {
      pressed.clear();
      mouse.clicked = false;
      mouse.rightClicked = false;
    },
  };
}
