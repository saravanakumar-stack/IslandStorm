/**
 * Modular keyboard & pointer input controller for IslandStorm.
 * Handles movement axes, held gather actions, single-press hotkeys,
 * and automatic key-state reset on window blur.
 */

const PREVENT_DEFAULT_CODES = new Set([
  'Space',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'F1',
  'F2',
  'F3',
  'F4',
  'F5',
  'F6',
  'F7',
  'F8'
]);

export class InputController {
  constructor(options = {}) {
    this.keys = new Set();
    this.dpadDirs = new Set();
    this.touchMove = { x: 0, y: 0 };
    this.holdGather = false;
    this.isGameplayActive = options.isGameplayActive || (() => true);
    this.onAction = options.onAction || (() => {});
    this.targetWindow = options.window || (typeof window !== 'undefined' ? window : null);

    this._onKeyDown = (e) => this.handleKeyDown(e);
    this._onKeyUp = (e) => this.handleKeyUp(e);
    this._onBlur = () => this.reset();
    this._onPointerUp = () => {
      this.holdGather = false;
    };
  }

  attach() {
    if (!this.targetWindow) return;
    this.targetWindow.addEventListener('keydown', this._onKeyDown);
    this.targetWindow.addEventListener('keyup', this._onKeyUp);
    this.targetWindow.addEventListener('blur', this._onBlur);
    this.targetWindow.addEventListener('pointerup', this._onPointerUp);
  }

  detach() {
    if (!this.targetWindow) return;
    this.targetWindow.removeEventListener('keydown', this._onKeyDown);
    this.targetWindow.removeEventListener('keyup', this._onKeyUp);
    this.targetWindow.removeEventListener('blur', this._onBlur);
    this.targetWindow.removeEventListener('pointerup', this._onPointerUp);
  }

  setGatherHeld(held) {
    this.holdGather = Boolean(held);
  }

  setTouchMove(x = 0, y = 0) {
    const mag = Math.hypot(x, y);
    if (mag > 1) {
      this.touchMove.x = x / mag;
      this.touchMove.y = y / mag;
    } else {
      this.touchMove.x = Number(x) || 0;
      this.touchMove.y = Number(y) || 0;
    }
  }

  setDirectionHeld(dir, held) {
    if (held) this.dpadDirs.add(dir);
    else this.dpadDirs.delete(dir);
  }

  reset() {
    this.keys.clear();
    this.dpadDirs.clear();
    this.touchMove.x = 0;
    this.touchMove.y = 0;
    this.holdGather = false;
  }

  handleKeyDown(e) {
    const tag = e.target?.tagName;
    const onInteractiveControl = tag === 'BUTTON' || tag === 'INPUT' || tag === 'SELECT';
    if (PREVENT_DEFAULT_CODES.has(e.code) && this.isGameplayActive() && !onInteractiveControl) {
      e.preventDefault?.();
    }
    if (onInteractiveControl && e.code === 'Space') {
      return;
    }
    this.keys.add(e.code);

    if (!e.repeat && this.isGameplayActive()) {
      this.onAction(e.code);
    }
  }

  handleKeyUp(e) {
    this.keys.delete(e.code);
  }

  getMovementVector() {
    let moveX =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.dpadDirs.has('right') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.dpadDirs.has('left') ? 1 : 0);
    let moveY =
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.dpadDirs.has('down') ? 1 : 0) -
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.dpadDirs.has('up') ? 1 : 0);

    moveX += this.touchMove.x;
    moveY += this.touchMove.y;

    const mag = Math.hypot(moveX, moveY);
    if (mag > 1) {
      moveX /= mag;
      moveY /= mag;
    }
    return { moveX, moveY };
  }

  isGatherHeld() {
    return this.keys.has('Space') || this.keys.has('KeyF') || this.holdGather;
  }
}

