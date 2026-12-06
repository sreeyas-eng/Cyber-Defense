import { GAME_STATES } from './state.js';
import { FIREWALL_CONFIG } from './firewall.js';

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
 * Format elapsed seconds into MM:SS display string.
 * @param {number} totalSeconds
 * @returns {string}
 */
export function formatTime(totalSeconds) {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Connects game state to DOM HUD, bottom control panel, and overlay elements via EventBus.
 */
export class UI {
  /**
   * @param {object} [options]
   * @param {import('./events.js').EventBus | null} [options.eventBus=null]
   */
  constructor({ eventBus = null } = {}) {
    this.eventBus = eventBus;

    this.containerEl = document.getElementById('game-container');
    this.titleEl = document.getElementById('hud-title');
    this.scoreEl = document.getElementById('hud-score');
    this.defendedEl = document.getElementById('hud-defended');
    this.timerEl = document.getElementById('hud-timer');
    this.integrityEl = document.getElementById('hud-integrity');
    this.resourcesEl = document.getElementById('hud-resources');
    this.resourcesBarEl = document.getElementById('hud-resources-bar');
    this.levelEl = document.getElementById('hud-level');
    this.difficultyEl = document.getElementById('hud-difficulty');
    this.networkStatusEl = document.getElementById('hud-network-status');
    this.statusEl = document.getElementById('hud-status');
    this.selectedNodeEl = document.getElementById('hud-selected-node');
    this.deployBtnEl = document.getElementById('btn-deploy-firewall');
    this.removeBtnEl = document.getElementById('btn-remove-firewall');
    this.pauseBtnEl = document.getElementById('btn-pause');
    this.restartBtnEl = document.getElementById('btn-restart');
    this.overlayEl = document.getElementById('ui-overlay');

    this._abortController = null;
    this._feedbackTimerId = null;
    this._lastSelectedLabel = 'No Node Selected';
    this.bindEvents();
  }

  /**
   * Delegate clicks on any [data-action] button in the HUD, controls, or overlay to EventBus.
   */
  bindEvents() {
    this.destroy();
    const root = this.containerEl || this.overlayEl;
    if (!root) return;

    this._abortController = new AbortController();
    root.addEventListener(
      'click',
      (event) => {
        const button = event.target instanceof Element ? event.target.closest('[data-action]') : null;
        if (!button || button.disabled || !this.eventBus) return;
        const action = button.getAttribute('data-action');
        if (action) {
          this.eventBus.emit(action);
        }
      },
      { signal: this._abortController.signal }
    );
  }

  /**
   * Update only the timer display without rebuilding overlays.
   * @param {number} seconds
   */
  updateTimer(seconds) {
    if (this.timerEl) {
      this.timerEl.textContent = formatTime(seconds);
    }
  }

  /**
   * Sync HUD readouts, control panel buttons, and state overlay with game state.
   * @param {object} state
   */
  update({
    title,
    score,
    defendedAttacks = 0,
    integrity,
    resources,
    maxResources = 100,
    timerSeconds = 0,
    level,
    totalLevels = 3,
    levelName,
    difficulty,
    networkStatus,
    selectedNode = null,
    selectedFirewall = null,
    status,
  }) {
    if (this.titleEl && title) {
      this.titleEl.textContent = title.toUpperCase();
    }
    if (this.scoreEl) {
      this.scoreEl.textContent = String(score);
    }
    if (this.defendedEl) {
      this.defendedEl.textContent = String(defendedAttacks);
    }
    this.updateTimer(timerSeconds);

    if (this.integrityEl) {
      this.integrityEl.textContent = `${integrity}%`;
    }
    if (this.resourcesEl) {
      this.resourcesEl.textContent = `${resources} / ${maxResources}`;
    }
    if (this.resourcesBarEl) {
      const pct = maxResources > 0 ? Math.max(0, Math.min(100, (resources / maxResources) * 100)) : 0;
      this.resourcesBarEl.style.width = `${pct.toFixed(0)}%`;
      this.resourcesBarEl.dataset.low = resources < FIREWALL_CONFIG.deployCost ? 'true' : 'false';
    }
    if (this.levelEl) {
      this.levelEl.textContent = levelName
        ? `${level}/${totalLevels} · ${levelName}`
        : `${level}/${totalLevels}`;
    }
    if (this.difficultyEl && difficulty) {
      this.difficultyEl.textContent = difficulty.charAt(0).toUpperCase() + difficulty.slice(1);
    }
    if (this.networkStatusEl && networkStatus) {
      this.networkStatusEl.textContent = networkStatus.label;
      this.networkStatusEl.dataset.tone = networkStatus.tone || 'muted';
    }
    if (this.statusEl) {
      this.statusEl.textContent = status;
    }
    if (this.selectedNodeEl) {
      const defenseValue = selectedNode
        ? typeof selectedNode.getDefenseValue === 'function'
          ? selectedNode.getDefenseValue()
          : selectedNode.defense || 0
        : 0;
      const fwTag = selectedFirewall
        ? ` · FW Lv.${selectedFirewall.level} (DEF ${defenseValue}, ${selectedFirewall.dps} DPS)`
        : defenseValue > 0
          ? ` · DEF ${defenseValue}`
          : '';
      this._lastSelectedLabel = selectedNode
        ? `Node: ${selectedNode.label} (${selectedNode.health}/${selectedNode.maxHealth}${fwTag})`
        : 'No Node Selected';
      if (this._feedbackTimerId === null) {
        this.selectedNodeEl.textContent = this._lastSelectedLabel;
        this.selectedNodeEl.dataset.tone = selectedNode ? 'cyan' : 'muted';
      }
    }

    if (this.deployBtnEl) {
      const isPlaying = status === GAME_STATES.PLAYING;
      this.deployBtnEl.disabled = !isPlaying;

      if (selectedFirewall) {
        this.deployBtnEl.textContent = selectedFirewall.canUpgrade()
          ? `Upgrade FW Lv.${selectedFirewall.level + 1} (${FIREWALL_CONFIG.upgradeCost})`
          : 'Firewall Maxed';
      } else {
        this.deployBtnEl.textContent = `Deploy Firewall (${FIREWALL_CONFIG.deployCost})`;
      }
    }

    if (this.removeBtnEl) {
      const isPlaying = status === GAME_STATES.PLAYING;
      this.removeBtnEl.disabled = !isPlaying;
      this.removeBtnEl.textContent = selectedFirewall
        ? `Remove FW (+${selectedFirewall.getRefundAmount()})`
        : 'Remove FW';
    }

    if (this.pauseBtnEl) {
      const isPaused = status === GAME_STATES.PAUSED;
      const canTogglePause = status === GAME_STATES.PLAYING || isPaused;
      this.pauseBtnEl.textContent = isPaused ? 'Resume' : 'Pause';
      this.pauseBtnEl.disabled = !canTogglePause;
    }

    if (this.restartBtnEl) {
      this.restartBtnEl.disabled = status === GAME_STATES.MENU;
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
   * Temporarily display invalid-action or status feedback in the bottom node chip.
   * @param {string} message
   * @param {'danger' | 'cyan'} [tone='danger']
   * @param {number} [durationMs=1800]
   */
  showActionFeedback(message, tone = 'danger', durationMs = 1800) {
    if (!this.selectedNodeEl) return;

    if (this._feedbackTimerId !== null) {
      clearTimeout(this._feedbackTimerId);
    }

    this.selectedNodeEl.textContent = message;
    this.selectedNodeEl.dataset.tone = tone;

    this._feedbackTimerId = setTimeout(() => {
      this._feedbackTimerId = null;
      if (this.selectedNodeEl) {
        this.selectedNodeEl.textContent = this._lastSelectedLabel;
        this.selectedNodeEl.dataset.tone = this._lastSelectedLabel === 'No Node Selected' ? 'muted' : 'cyan';
      }
    }, durationMs);
  }

  /**
   * Clear any active feedback banner timer and restore normal selected-node label.
   */
  clearFeedback() {
    if (this._feedbackTimerId !== null) {
      clearTimeout(this._feedbackTimerId);
      this._feedbackTimerId = null;
    }
    if (this.selectedNodeEl) {
      this.selectedNodeEl.textContent = this._lastSelectedLabel;
      this.selectedNodeEl.dataset.tone = this._lastSelectedLabel === 'No Node Selected' ? 'muted' : 'cyan';
    }
  }

  /**
   * Clean up delegated DOM listeners and pending feedback timers.
   */
  destroy() {
    this.clearFeedback();
    if (this._abortController) {
      this._abortController.abort();
      this._abortController = null;
    }
  }
}
