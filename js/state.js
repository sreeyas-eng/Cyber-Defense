/**
 * Canonical Cyber Defense game states.
 */
export const GAME_STATES = Object.freeze({
  MENU: 'MENU',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  LEVEL_COMPLETE: 'LEVEL_COMPLETE',
  GAME_OVER: 'GAME_OVER',
  VICTORY: 'VICTORY',
});

/**
 * Allowed state transitions between game states.
 */
export const VALID_TRANSITIONS = Object.freeze({
  [GAME_STATES.MENU]: Object.freeze([GAME_STATES.PLAYING]),
  [GAME_STATES.PLAYING]: Object.freeze([
    GAME_STATES.PAUSED,
    GAME_STATES.LEVEL_COMPLETE,
    GAME_STATES.GAME_OVER,
    GAME_STATES.VICTORY,
    GAME_STATES.MENU,
  ]),
  [GAME_STATES.PAUSED]: Object.freeze([GAME_STATES.PLAYING, GAME_STATES.MENU]),
  [GAME_STATES.LEVEL_COMPLETE]: Object.freeze([
    GAME_STATES.PLAYING,
    GAME_STATES.VICTORY,
    GAME_STATES.MENU,
  ]),
  [GAME_STATES.GAME_OVER]: Object.freeze([GAME_STATES.PLAYING, GAME_STATES.MENU]),
  [GAME_STATES.VICTORY]: Object.freeze([GAME_STATES.PLAYING, GAME_STATES.MENU]),
});

const ALL_STATES = new Set(Object.values(GAME_STATES));

/**
 * Centralized state manager enforcing valid state transitions and notifying listeners.
 */
export class GameStateManager {
  /**
   * @param {object} [options]
   * @param {string} [options.initialState=GAME_STATES.MENU]
   * @param {import('./events.js').EventBus | null} [options.eventBus=null]
   */
  constructor({ initialState = GAME_STATES.MENU, eventBus = null } = {}) {
    if (!ALL_STATES.has(initialState)) {
      throw new Error(`Invalid initial game state: "${initialState}"`);
    }

    this.currentState = initialState;
    this.previousState = null;
    this.eventBus = eventBus;
  }

  /**
   * Get the active game state.
   * @returns {string}
   */
  getState() {
    return this.currentState;
  }

  /**
   * Check whether the manager is currently in the given state.
   * @param {string} state
   * @returns {boolean}
   */
  is(state) {
    return this.currentState === state;
  }

  /**
   * Determine if transitioning from the current state to nextState is allowed.
   * @param {string} nextState
   * @returns {boolean}
   */
  canTransition(nextState) {
    if (!ALL_STATES.has(nextState)) {
      return false;
    }
    const allowed = VALID_TRANSITIONS[this.currentState] || [];
    return allowed.includes(nextState);
  }

  /**
   * Transition to nextState if valid and emit a 'state:changed' event.
   * @param {string} nextState
   * @param {object} [payload]
   * @returns {boolean} True if transition succeeded, false otherwise.
   */
  setState(nextState, payload = {}) {
    if (nextState === this.currentState || !this.canTransition(nextState)) {
      return false;
    }

    const from = this.currentState;
    this.previousState = from;
    this.currentState = nextState;

    if (this.eventBus) {
      this.eventBus.emit('state:changed', { from, to: nextState, payload });
    }

    return true;
  }

  /**
   * Reset state directly to a valid state (defaults to MENU).
   * @param {string} [targetState=GAME_STATES.MENU]
   */
  reset(targetState = GAME_STATES.MENU) {
    if (!ALL_STATES.has(targetState)) {
      throw new Error(`Invalid reset state: "${targetState}"`);
    }

    const from = this.currentState;
    this.previousState = null;
    this.currentState = targetState;

    if (this.eventBus && from !== targetState) {
      this.eventBus.emit('state:changed', { from, to: targetState, payload: { reset: true } });
    }
  }
}
