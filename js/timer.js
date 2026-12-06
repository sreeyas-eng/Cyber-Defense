/**
 * Tracks elapsed game time and per-level containment countdowns using delta time.
 * Supports pausing during PAUSED states and freezing cleanly on win/loss.
 */
export class GameTimer {
  /**
   * @param {object} [options]
   * @param {import('./events.js').EventBus | null} [options.eventBus=null]
   */
  constructor({ eventBus = null } = {}) {
    this.eventBus = eventBus;
    this.totalElapsed = 0;
    this.levelElapsed = 0;
    /** @type {number | null} */
    this.levelTimeLimit = null;
    /** @type {'idle' | 'running' | 'paused' | 'stopped'} */
    this.state = 'idle';
    this._expiredEmitted = false;
    this._lastWholeTotal = -1;
    this._lastWholeRemaining = -1;
  }

  /**
   * Reset both total run time and level timer for a fresh game or replay.
   * @param {object} [options]
   * @param {number | null} [options.timeLimit=null]
   * @param {boolean} [options.startRunning=false]
   */
  resetRun({ timeLimit = null, startRunning = false } = {}) {
    this.totalElapsed = 0;
    this._lastWholeTotal = 0;
    this.configureLevel({ timeLimit, startRunning });
  }

  /**
   * Configure timing rules for a level without erasing cumulative elapsed run time.
   * @param {object} [options]
   * @param {number | null} [options.timeLimit=null] - Null disables countdown pressure.
   * @param {boolean} [options.startRunning=false]
   */
  configureLevel({ timeLimit = null, startRunning = false } = {}) {
    this.levelElapsed = 0;
    this.levelTimeLimit = Number.isFinite(timeLimit) && timeLimit > 0 ? timeLimit : null;
    this._expiredEmitted = false;
    this._lastWholeRemaining = this.levelTimeLimit !== null ? Math.ceil(this.levelTimeLimit) : -1;
    this.state = startRunning ? 'running' : 'idle';
  }

  /**
   * Start or resume advancing the timer.
   */
  start() {
    this.state = 'running';
  }

  /**
   * Pause timer progression without discarding elapsed or remaining values.
   */
  pause() {
    if (this.state === 'running') {
      this.state = 'paused';
    }
  }

  /**
   * Freeze the timer upon level completion, victory, defeat, or return to menu.
   */
  stop() {
    this.state = 'stopped';
  }

  /**
   * Whether the timer is actively accumulating delta time.
   * @returns {boolean}
   */
  isRunning() {
    return this.state === 'running';
  }

  /**
   * Whether the active level has a countdown time limit.
   * @returns {boolean}
   */
  isTimed() {
    return this.levelTimeLimit !== null && this.levelTimeLimit > 0;
  }

  /**
   * Whether the countdown for a timed level has reached zero.
   * @returns {boolean}
   */
  isExpired() {
    return this.isTimed() && this.getRemainingTime() <= 0;
  }

  /**
   * Cumulative active gameplay elapsed seconds across the current run.
   * @returns {number}
   */
  getElapsedTime() {
    return this.totalElapsed;
  }

  /**
   * Elapsed gameplay seconds within the current level.
   * @returns {number}
   */
  getLevelElapsedTime() {
    return this.levelElapsed;
  }

  /**
   * Remaining seconds for timed levels, or null when untimed (e.g. Level 1).
   * @returns {number | null}
   */
  getRemainingTime() {
    if (!this.isTimed()) {
      return null;
    }
    return Math.max(0, this.levelTimeLimit - this.levelElapsed);
  }

  /**
   * Advance elapsed and countdown timers using frame delta time.
   * @param {number} dt
   * @returns {{ tickChanged: boolean, expired: boolean }}
   */
  update(dt) {
    if (this.state !== 'running' || !Number.isFinite(dt) || dt <= 0) {
      return { tickChanged: false, expired: false };
    }

    this.totalElapsed += dt;
    this.levelElapsed += dt;

    let expired = false;
    if (this.isTimed() && this.levelElapsed >= this.levelTimeLimit) {
      this.levelElapsed = this.levelTimeLimit;
      if (!this._expiredEmitted) {
        this._expiredEmitted = true;
        expired = true;
        if (this.eventBus) {
          this.eventBus.emit('timer:expired', {
            elapsed: this.totalElapsed,
            levelElapsed: this.levelElapsed,
            limit: this.levelTimeLimit,
          });
        }
      }
    }

    const wholeTotal = Math.floor(this.totalElapsed);
    const remaining = this.getRemainingTime();
    const wholeRemaining = remaining !== null ? Math.ceil(remaining) : -1;

    const tickChanged =
      wholeTotal !== this._lastWholeTotal || wholeRemaining !== this._lastWholeRemaining || expired;

    this._lastWholeTotal = wholeTotal;
    this._lastWholeRemaining = wholeRemaining;

    return { tickChanged, expired };
  }
}
