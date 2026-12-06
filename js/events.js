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
   */
  constructor({ canvas, eventBus, keyboardTarget = typeof window !== 'undefined' ? window : null }) {
    this.canvas = canvas;
    this.eventBus = eventBus;
    this.keyboardTarget = keyboardTarget;
    this.abortController = null;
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
   * Convert a pointer event's viewport coordinates into logical Canvas coordinates.
   * @param {PointerEvent} event
   * @returns {{ x: number, y: number } | null}
   */
  toCanvasCoordinates(event) {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;

    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  /**
   * Translate pointer down coordinates to Canvas logical space and emit.
   * @param {PointerEvent} event
   */
  handleCanvasPointerDown(event) {
    const coords = this.toCanvasCoordinates(event);
    if (!coords) return;

    this.eventBus.emit('input:canvasClick', { ...coords, button: event.button });
  }

  /**
   * Translate pointer move coordinates to Canvas logical space and emit.
   * @param {PointerEvent} event
   */
  handleCanvasPointerMove(event) {
    const coords = this.toCanvasCoordinates(event);
    if (!coords) return;

    this.eventBus.emit('input:canvasMove', coords);
  }

  /**
   * Normalize global keyboard shortcuts onto the EventBus.
   * @param {KeyboardEvent} event
   */
  handleKeyDown(event) {
    if (event.repeat) return;

    if (event.code === 'Escape' || event.code === 'KeyP') {
      this.eventBus.emit('input:pauseToggle');
    } else if (event.code === 'KeyR') {
      this.eventBus.emit('input:reset');
    } else if (event.code === 'Enter' || event.code === 'Space') {
      this.eventBus.emit('input:confirm');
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
  }
}
