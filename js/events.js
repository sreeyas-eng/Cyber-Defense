/**
 * Lightweight decoupled publish/subscribe event bus for inter-module communication.
 */
export class EventBus {
  constructor() {
    /** @type {Map<string, Set<Function>>} */
    this.listeners = new Map();
  }

  /**
   * Subscribe to an event and receive an unsubscribe callback.
   * @param {string} eventName
   * @param {Function} handler
   * @returns {() => void}
   */
  on(eventName, handler) {
    if (typeof handler !== 'function') {
      throw new TypeError('Event handler must be a function.');
    }
    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, new Set());
    }
    this.listeners.get(eventName).add(handler);

    return () => this.off(eventName, handler);
  }

  /**
   * Subscribe to an event for a single invocation.
   * @param {string} eventName
   * @param {Function} handler
   * @returns {() => void}
   */
  once(eventName, handler) {
    const unsubscribe = this.on(eventName, (payload) => {
      unsubscribe();
      handler(payload);
    });
    return unsubscribe;
  }

  /**
   * Unsubscribe a specific handler from an event.
   * @param {string} eventName
   * @param {Function} handler
   */
  off(eventName, handler) {
    const set = this.listeners.get(eventName);
    if (!set) return;
    set.delete(handler);
    if (set.size === 0) {
      this.listeners.delete(eventName);
    }
  }

  /**
   * Emit an event with an optional payload to all current subscribers.
   * @param {string} eventName
   * @param {any} [payload]
   */
  emit(eventName, payload) {
    const set = this.listeners.get(eventName);
    if (!set) return;

    for (const handler of [...set]) {
      handler(payload);
    }
  }

  /**
   * Remove all registered listeners.
   */
  clear() {
    this.listeners.clear();
  }
}

/**
 * Centralizes DOM, Canvas pointer, and keyboard event binding and forwards
 * normalized input events onto the EventBus.
 */
export class InputEventManager {
  /**
   * @param {object} options
   * @param {HTMLCanvasElement} options.canvas
   * @param {EventBus} options.eventBus
   * @param {EventTarget} [options.keyboardTarget=window]
   * @param {number} [options.clickDebounceMs=45]
   * @param {number} [options.logicalWidth]
   * @param {number} [options.logicalHeight]
   */
  constructor({
    canvas,
    eventBus,
    keyboardTarget = typeof window !== 'undefined' ? window : null,
    clickDebounceMs = 45,
    logicalWidth = null,
    logicalHeight = null,
  }) {
    this.canvas = canvas;
    this.eventBus = eventBus;
    this.keyboardTarget = keyboardTarget;
    this.clickDebounceMs = clickDebounceMs;
    this.logicalWidth = logicalWidth;
    this.logicalHeight = logicalHeight;
    this.abortController = null;
    this._lastClickTimestamp = -Infinity;
  }

  /**
   * Update logical game-world dimensions used when mapping pointer input from resized Canvas CSS pixels.
   * @param {number} width
   * @param {number} height
   */
  setLogicalSize(width, height) {
    if (Number.isFinite(width) && width > 0) {
      this.logicalWidth = width;
    }
    if (Number.isFinite(height) && height > 0) {
      this.logicalHeight = height;
    }
  }

  /**
   * Attach centralized DOM event listeners.
   */
  bind() {
    this.destroy();
    this.abortController = new AbortController();
    const { signal } = this.abortController;

    if (this.canvas) {
      this.canvas.addEventListener(
        'pointerdown',
        (event) => this.handleCanvasPointerDown(event),
        { signal }
      );
      this.canvas.addEventListener(
        'pointermove',
        (event) => this.handleCanvasPointerMove(event),
        { signal }
      );
      this.canvas.addEventListener(
        'pointerleave',
        () => this.eventBus.emit('input:canvasLeave'),
        { signal }
      );
    }

    if (this.keyboardTarget) {
      this.keyboardTarget.addEventListener(
        'keydown',
        (event) => this.handleKeyDown(event),
        { signal }
      );
    }
  }

  /**
   * Convert viewport pointer coordinates into logical Canvas coordinates (0..logicalWidth, 0..logicalHeight),
   * accounting for CSS scaling, HiDPI backing store, and element borders.
   * @param {PointerEvent} event
   * @returns {{ x: number, y: number } | null}
   */
  toCanvasCoordinates(event) {
    if (!this.canvas) return null;

    const rect = this.canvas.getBoundingClientRect();
    const clientWidth = this.canvas.clientWidth || rect.width;
    const clientHeight = this.canvas.clientHeight || rect.height;
    if (clientWidth <= 0 || clientHeight <= 0) return null;

    const targetWidth =
      this.logicalWidth ||
      Number(this.canvas.dataset?.logicalWidth) ||
      this.canvas.width;
    const targetHeight =
      this.logicalHeight ||
      Number(this.canvas.dataset?.logicalHeight) ||
      this.canvas.height;

    const offsetLeft = rect.left + (this.canvas.clientLeft || 0);
    const offsetTop = rect.top + (this.canvas.clientTop || 0);
    const scaleX = targetWidth / clientWidth;
    const scaleY = targetHeight / clientHeight;

    const x = (event.clientX - offsetLeft) * scaleX;
    const y = (event.clientY - offsetTop) * scaleY;

    if (x < 0 || y < 0 || x > targetWidth || y > targetHeight) {
      return null;
    }

    return { x, y };
  }

  /**
   * Translate primary pointer down events to Canvas logical space and emit.
   * Guards against non-primary pointers, secondary mouse buttons, and rapid bounce.
   * @param {PointerEvent} event
   */
  handleCanvasPointerDown(event) {
    if (event.isPrimary === false || event.button !== 0) {
      return;
    }

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this._lastClickTimestamp < this.clickDebounceMs) {
      return;
    }
    this._lastClickTimestamp = now;

    const coords = this.toCanvasCoordinates(event);
    if (!coords) return;

    this.eventBus.emit('input:canvasClick', { ...coords, button: event.button });
  }

  /**
   * Translate primary pointer move coordinates to Canvas logical space and emit.
   * @param {PointerEvent} event
   */
  handleCanvasPointerMove(event) {
    if (event.isPrimary === false) {
      return;
    }

    const coords = this.toCanvasCoordinates(event);
    if (!coords) {
      this.eventBus.emit('input:canvasLeave');
      return;
    }

    this.eventBus.emit('input:canvasMove', coords);
  }

  /**
   * Check whether keyboard focus is inside a text-entry control.
   * @param {EventTarget | null} target
   * @returns {boolean}
   */
  isEditableTarget(target) {
    if (!(target instanceof Element)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  /**
   * Normalize global keyboard shortcuts onto the EventBus.
   * @param {KeyboardEvent} event
   */
  handleKeyDown(event) {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    if (this.isEditableTarget(event.target)) {
      return;
    }

    switch (event.code) {
      case 'Escape':
      case 'KeyP':
        this.eventBus.emit('input:pauseToggle');
        break;
      case 'KeyR':
        this.eventBus.emit('input:reset');
        break;
      case 'Enter':
      case 'Space':
        if (!(event.target instanceof HTMLButtonElement)) {
          event.preventDefault();
          this.eventBus.emit('input:confirm');
        }
        break;
      case 'ArrowRight':
      case 'ArrowDown':
        event.preventDefault();
        this.eventBus.emit('input:selectNextNode');
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        event.preventDefault();
        this.eventBus.emit('input:selectPrevNode');
        break;
      case 'Backspace':
      case 'KeyC':
        this.eventBus.emit('input:deselectNode');
        break;
      case 'KeyF':
      case 'Equal':
      case 'NumpadAdd':
        this.eventBus.emit('input:increaseAllocation');
        break;
      case 'KeyX':
      case 'Delete':
      case 'Minus':
      case 'NumpadSubtract':
        this.eventBus.emit('input:decreaseAllocation');
        break;
      default:
        if (/^Digit[1-9]$/.test(event.code)) {
          this.eventBus.emit('input:selectNodeIndex', {
            index: Number(event.code.slice(5)) - 1,
          });
        }
        break;
    }
  }

  /**
   * Remove all attached DOM event listeners.
   */
  destroy() {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this._lastClickTimestamp = -Infinity;
  }
}
