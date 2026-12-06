import { GAME_STATES } from './state.js';

const STATE_OVERLAY_COPY = Object.freeze({
  [GAME_STATES.MENU]: {
    heading: 'CYBER DEFENSE',
    message: 'Allocate firewall resources across network nodes to stop incoming cyber threats.',
    actions: [{ label: 'Start Defense', action: 'ui:start', primary: true }],
  },
  [GAME_STATES.PAUSED]: {
    heading: 'SIMULATION PAUSED',
    message: 'Network defense operations are suspended.',
    actions: [
      { label: 'Resume', action: 'ui:resume', primary: true },
      { label: 'Restart', action: 'ui:reset', primary: false },
      { label: 'Main Menu', action: 'ui:menu', primary: false },
    ],
  },
  [GAME_STATES.LEVEL_COMPLETE]: {
    heading: 'SECTOR SECURED',
    message: 'All threat waves in this sector have been neutralized.',
    actions: [
      { label: 'Next Sector', action: 'ui:nextLevel', primary: true },
      { label: 'Main Menu', action: 'ui:menu', primary: false },
    ],
  },
  [GAME_STATES.GAME_OVER]: {
    heading: 'CORE COMPROMISED',
    message: 'Network integrity dropped to zero. Reinitialize defenses to try again.',
    actions: [
      { label: 'Retry', action: 'ui:reset', primary: true },
      { label: 'Main Menu', action: 'ui:menu', primary: false },
    ],
  },
  [GAME_STATES.VICTORY]: {
    heading: 'NETWORK SECURED',
    message: 'All three sectors defended successfully. Systems are operating normally.',
    actions: [
      { label: 'Play Again', action: 'ui:reset', primary: true },
      { label: 'Main Menu', action: 'ui:menu', primary: false },
    ],
  },
});

/**
 * Connects game state to DOM HUD and overlay elements via centralized EventBus actions.
 */
export class UI {
  /**
   * @param {object} [options]
   * @param {import('./events.js').EventBus | null} [options.eventBus=null]
   */
  constructor({ eventBus = null } = {}) {
    this.eventBus = eventBus;

    this.titleEl = document.getElementById('hud-title');
    this.scoreEl = document.getElementById('hud-score');
    this.integrityEl = document.getElementById('hud-integrity');
    this.resourcesEl = document.getElementById('hud-resources');
    this.levelEl = document.getElementById('hud-level');
    this.difficultyEl = document.getElementById('hud-difficulty');
    this.statusEl = document.getElementById('hud-status');
    this.overlayEl = document.getElementById('ui-overlay');

    this._abortController = null;
    this.bindEvents();
  }

  /**
   * Delegate overlay button clicks to the centralized EventBus.
   */
  bindEvents() {
    this.destroy();
    if (!this.overlayEl) return;

    this._abortController = new AbortController();
    this.overlayEl.addEventListener(
      'click',
      (event) => {
        const button = event.target instanceof Element ? event.target.closest('[data-action]') : null;
        if (!button || !this.eventBus) return;
        const action = button.getAttribute('data-action');
        if (action) {
          this.eventBus.emit(action);
        }
      },
      { signal: this._abortController.signal }
    );
  }

  /**
   * Sync HUD readouts and state overlay with the latest game state.
   * @param {{ title?: string, score: number, integrity: number, resources: number, level: number, levelName?: string, difficulty: string, status: string }} state
   */
  update({ title, score, integrity, resources, level, levelName, difficulty, status }) {
    if (this.titleEl && title) {
      this.titleEl.textContent = title.toUpperCase();
    }
    if (this.scoreEl) {
      this.scoreEl.textContent = String(score);
    }
    if (this.integrityEl) {
      this.integrityEl.textContent = `${integrity}%`;
    }
    if (this.resourcesEl) {
      this.resourcesEl.textContent = String(resources);
    }
    if (this.levelEl) {
      this.levelEl.textContent = levelName ? `${level} (${levelName})` : String(level);
    }
    if (this.difficultyEl && difficulty) {
      this.difficultyEl.textContent = difficulty.charAt(0).toUpperCase() + difficulty.slice(1);
    }
    if (this.statusEl) {
      this.statusEl.textContent = status;
    }

    this.renderOverlay(status);
  }

  /**
   * Render state-specific interactive overlay or hide overlay during active play.
   * @param {string} state
   */
  renderOverlay(state) {
    if (!this.overlayEl) return;

    const template = STATE_OVERLAY_COPY[state];
    if (!template) {
      this.overlayEl.replaceChildren();
      return;
    }

    const card = document.createElement('div');
    card.className = 'overlay-card';
    card.dataset.state = state;

    const heading = document.createElement('h2');
    heading.textContent = template.heading;

    const message = document.createElement('p');
    message.textContent = template.message;

    const actions = document.createElement('div');
    actions.className = 'overlay-actions';

    for (const item of template.actions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = item.primary ? 'btn' : 'btn btn-secondary';
      btn.dataset.action = item.action;
      btn.textContent = item.label;
      actions.appendChild(btn);
    }

    card.append(heading, message, actions);
    this.overlayEl.replaceChildren(card);
  }

  /**
   * Clean up delegated DOM listeners.
   */
  destroy() {
    if (this._abortController) {
      this._abortController.abort();
      this._abortController = null;
    }
  }
}
