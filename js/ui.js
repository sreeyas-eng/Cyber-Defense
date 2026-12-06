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
    message: 'Network defense operations and timers are suspended.',
    actions: [
      { label: 'Resume', action: 'ui:resume', primary: true },
      { label: 'Restart', action: 'ui:reset', primary: false },
      { label: 'Main Menu', action: 'ui:menu', primary: false },
    ],
  },
  [GAME_STATES.LEVEL_COMPLETE]: {
    heading: 'SECTOR SECURED',
    message: 'All threat waves neutralized while critical network nodes survived.',
    actions: [
      { label: 'Continue', action: 'ui:nextLevel', primary: true },
      { label: 'Restart', action: 'ui:reset', primary: false },
      { label: 'Main Menu', action: 'ui:menu', primary: false },
    ],
  },
  [GAME_STATES.GAME_OVER]: {
    heading: 'GAME OVER',
    message: 'Network integrity dropped to zero. Restart defenses to try again.',
    actions: [
      { label: 'Restart', action: 'ui:reset', primary: true },
      { label: 'Main Menu', action: 'ui:menu', primary: false },
    ],
  },
  [GAME_STATES.VICTORY]: {
    heading: 'VICTORY — NETWORK SECURED',
    message: 'All three sectors defended successfully with critical infrastructure intact.',
    actions: [
      { label: 'Play Again', action: 'ui:playAgain', primary: true },
      { label: 'Return to Main Menu', action: 'ui:menu', primary: false },
    ],
  },
});

const DEFAULT_ALLOC_FEEDBACK = 'Select a node to allocate or redistribute firewall units.';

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
 * Format remaining seconds for timed levels (ceiling whole seconds while > 0).
 * Returns "No Limit" when level has no time limit.
 * @param {number | null | undefined} remainingSeconds
 * @returns {string}
 */
export function formatRemainingTime(remainingSeconds) {
  if (remainingSeconds === null || remainingSeconds === undefined || !Number.isFinite(remainingSeconds)) {
    return 'No Limit';
  }
  const safeSeconds = Math.max(0, Math.ceil(remainingSeconds));
  return formatTime(safeSeconds);
}

/**
 * Connects game state to DOM HUD, allocation interface, control buttons, and overlays.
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
    this.levelScoreEl = document.getElementById('hud-level-score');
    this.defendedEl = document.getElementById('hud-defended');
    this.timerEl = document.getElementById('hud-timer');
    this.remainingTimeEl = document.getElementById('hud-remaining-time');
    this.activeNodesEl = document.getElementById('hud-active-nodes');
    this.threatsEl = document.getElementById('hud-threats');
    this.objectiveEl = document.getElementById('hud-objective');
    this.integrityEl = document.getElementById('hud-integrity');
    this.resourcesEl = document.getElementById('hud-resources');
    this.resourcesBarEl = document.getElementById('hud-resources-bar');
    this.levelEl = document.getElementById('hud-level');
    this.difficultyEl = document.getElementById('hud-difficulty');
    this.networkStatusEl = document.getElementById('hud-network-status');
    this.statusEl = document.getElementById('hud-status');

    // Allocation interface elements
    this.allocNodeNameEl = document.getElementById('alloc-node-name');
    this.allocNodeDetailsEl = document.getElementById('alloc-node-details');
    this.allocCurrentMaxEl = document.getElementById('alloc-current-max');
    this.allocRemainingEl = document.getElementById('alloc-remaining');
    this.allocFeedbackEl = document.getElementById('alloc-feedback');
    this.increaseBtnEl = document.getElementById('btn-alloc-increase');
    this.decreaseBtnEl = document.getElementById('btn-alloc-decrease');

    // Control bar & overlay elements
    this.launchWaveBtnEl = document.getElementById('btn-launch-wave');
    this.pauseBtnEl = document.getElementById('btn-pause');
    this.restartBtnEl = document.getElementById('btn-restart');
    this.muteBtnEl = document.getElementById('btn-mute');
    this.volumeSliderEl = document.getElementById('audio-volume-slider');
    this.volumeLabelEl = document.getElementById('audio-volume-label');
    this.overlayEl = document.getElementById('ui-overlay');

    this._abortController = null;
    this._feedbackTimerId = null;
    this._defaultFeedbackMessage = DEFAULT_ALLOC_FEEDBACK;
    this._lastOverlaySignature = '';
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
          if (action !== 'ui:muteToggle') {
            this.eventBus.emit('ui:buttonClick', { action });
          }
          const payload = {};
          if (button.dataset.levelIndex !== undefined) {
            payload.levelIndex = Number(button.dataset.levelIndex);
          }
          this.eventBus.emit(action, payload);
        }
      },
      { signal: this._abortController.signal }
    );

    root.addEventListener(
      'input',
      (event) => {
        const target = event.target;
        if (target instanceof HTMLInputElement && target.id === 'audio-volume-slider' && this.eventBus) {
          this.eventBus.emit('ui:volumeChange', { volume: Number(target.value) / 100 });
        }
      },
      { signal: this._abortController.signal }
    );
  }

  /**
   * Update elapsed and remaining countdown timers without rebuilding overlays.
   * @param {number} elapsedSeconds
   * @param {number | null} [remainingSeconds=null]
   */
  updateTimers(elapsedSeconds, remainingSeconds = null) {
    if (this.timerEl) {
      this.timerEl.textContent = formatTime(elapsedSeconds);
    }
    if (this.remainingTimeEl) {
      if (remainingSeconds === null || remainingSeconds === undefined || !Number.isFinite(remainingSeconds)) {
        this.remainingTimeEl.textContent = 'No Limit';
        this.remainingTimeEl.dataset.urgency = 'muted';
      } else {
        const ceilSeconds = Math.max(0, Math.ceil(remainingSeconds));
        this.remainingTimeEl.textContent = formatRemainingTime(remainingSeconds);
        this.remainingTimeEl.dataset.urgency =
          ceilSeconds <= 10 ? 'danger' : ceilSeconds <= 25 ? 'warning' : 'normal';
      }
    }
  }

  /**
   * Backward-compatible alias updating elapsed timer readout.
   * @param {number} seconds
   */
  updateTimer(seconds) {
    this.updateTimers(seconds, null);
  }

  /**
   * Sync HUD readouts, allocation panel, control buttons, and state overlay with game state.
   * @param {object} state
   */
  update({
    title,
    score,
    levelScore = 0,
    scoreBreakdown = [],
    defendedAttacks = 0,
    integrity,
    resources,
    maxResources = 100,
    timerSeconds = 0,
    remainingSeconds = null,
    activeNodesCount = 0,
    totalNodesCount = 0,
    incomingThreats = null,
    objectiveProgress = null,
    level,
    totalLevels = 3,
    levelName,
    difficulty,
    networkStatus,
    selectedNode = null,
    selectedFirewall = null,
    awaitingLevelIntro = false,
    levelIntro = null,
    introMeta = null,
    progressionSummaries = [],
    unlockedMaxLevel = 1,
    campaignStats = null,
    awaitingWaveLaunch = false,
    audioMuted = false,
    audioVolume = 0.7,
    gameOverReason = null,
    status,
  }) {
    if (this.titleEl && title) {
      this.titleEl.textContent = title.toUpperCase();
    }
    if (this.scoreEl) {
      this.scoreEl.textContent = String(score);
    }
    if (this.levelScoreEl) {
      this.levelScoreEl.textContent = `(S${level}: ${levelScore})`;
    }
    if (this.defendedEl) {
      this.defendedEl.textContent = String(defendedAttacks);
    }
    this.updateTimers(timerSeconds, remainingSeconds);

    if (this.activeNodesEl) {
      this.activeNodesEl.textContent = `${activeNodesCount} / ${totalNodesCount}`;
      this.activeNodesEl.dataset.degraded = activeNodesCount < totalNodesCount ? 'true' : 'false';
    }

    if (this.threatsEl && incomingThreats) {
      const { active = 0, total = 0 } = incomingThreats;
      this.threatsEl.textContent = total > 0 ? `${total} (${active} live)` : '0';
      this.threatsEl.dataset.active = active > 0 ? 'true' : 'false';
    }

    if (this.objectiveEl && objectiveProgress) {
      if (status === GAME_STATES.LEVEL_COMPLETE || status === GAME_STATES.VICTORY) {
        this.objectiveEl.textContent = `Secured (${objectiveProgress.totalThreats}/${objectiveProgress.totalThreats})`;
      } else if (status === GAME_STATES.GAME_OVER) {
        this.objectiveEl.textContent =
          gameOverReason === 'timer_expired' ? 'Timeout' : 'Breached';
      } else if (objectiveProgress.awaitingLaunch) {
        this.objectiveEl.textContent = `Prep · 0/${objectiveProgress.totalThreats}`;
      } else {
        this.objectiveEl.textContent = `W${objectiveProgress.currentWave}/${objectiveProgress.totalWaves} · ${objectiveProgress.clearedThreats}/${objectiveProgress.totalThreats}`;
      }
    }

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

    this.updateAllocationPanel({
      resources,
      maxResources,
      selectedNode,
      selectedFirewall,
      awaitingLevelIntro,
      awaitingWaveLaunch,
      status,
    });

    if (this.launchWaveBtnEl) {
      const canLaunch = status === GAME_STATES.PLAYING && !awaitingLevelIntro && awaitingWaveLaunch;
      this.launchWaveBtnEl.disabled = !canLaunch;
      this.launchWaveBtnEl.textContent = awaitingWaveLaunch
        ? 'Launch Wave'
        : status === GAME_STATES.PLAYING
          ? 'Waves Active'
          : 'Launch Wave';
    }

    if (this.pauseBtnEl) {
      const isPaused = status === GAME_STATES.PAUSED;
      const canTogglePause =
        !awaitingLevelIntro && (status === GAME_STATES.PLAYING || isPaused);
      this.pauseBtnEl.textContent = isPaused ? 'Resume' : 'Pause';
      this.pauseBtnEl.disabled = !canTogglePause;
    }

    if (this.restartBtnEl) {
      this.restartBtnEl.disabled = status === GAME_STATES.MENU;
    }

    if (this.muteBtnEl) {
      this.muteBtnEl.setAttribute('aria-pressed', audioMuted ? 'true' : 'false');
      this.muteBtnEl.textContent = audioMuted ? 'Muted' : 'Audio: On';
    }

    const volumePct = Math.round(Math.max(0, Math.min(1, audioVolume)) * 100);
    if (this.volumeSliderEl && Number(this.volumeSliderEl.value) !== volumePct) {
      this.volumeSliderEl.value = String(volumePct);
    }
    if (this.volumeLabelEl) {
      this.volumeLabelEl.textContent = audioMuted ? 'Muted' : `${volumePct}%`;
    }

    this.renderOverlay(status, {
      level,
      levelName,
      score,
      levelScore,
      scoreBreakdown,
      gameOverReason,
      awaitingLevelIntro,
      levelIntro,
      introMeta,
      progressionSummaries,
      unlockedMaxLevel,
      campaignStats,
      timerSeconds,
    });
  }

  /**
   * Update the beginner-friendly firewall allocation & redistribution panel.
   * @param {object} params
   */
  updateAllocationPanel({
    resources,
    maxResources,
    selectedNode,
    selectedFirewall,
    awaitingLevelIntro,
    awaitingWaveLaunch,
    status,
  }) {
    const canEditAllocation = status === GAME_STATES.PLAYING && !awaitingLevelIntro;

    if (this.allocNodeNameEl && this.allocNodeDetailsEl) {
      if (selectedNode) {
        const typeLabel = selectedNode.type.charAt(0).toUpperCase() + selectedNode.type.slice(1);
        const nodeState = selectedNode.getState().replace('_', ' ').toUpperCase();
        const defenseValue =
          typeof selectedNode.getDefenseValue === 'function'
            ? selectedNode.getDefenseValue()
            : selectedNode.defense || 0;
        const dpsText = selectedFirewall ? ` · DPS ${selectedFirewall.dps}` : '';

        this.allocNodeNameEl.textContent = `${selectedNode.label} (${typeLabel} Node)`;
        this.allocNodeDetailsEl.textContent = `HP: ${selectedNode.health}/${selectedNode.maxHealth} · DEF: ${defenseValue}${dpsText} · State: ${nodeState}`;
      } else {
        this.allocNodeNameEl.textContent = 'No Node Selected';
        this.allocNodeDetailsEl.textContent =
          'Click any active node on the map to inspect health, defense, and allocate units.';
      }
    }

    const fwLevel = selectedFirewall ? selectedFirewall.level : 0;
    const fwUnits = selectedFirewall ? selectedFirewall.investedUnits : 0;

    if (this.allocCurrentMaxEl) {
      this.allocCurrentMaxEl.textContent = `Allocation: Lv. ${fwLevel} / ${FIREWALL_CONFIG.maxLevel} (${fwUnits} / ${FIREWALL_CONFIG.maxInvestedUnits} units)`;
    }

    if (this.allocRemainingEl) {
      this.allocRemainingEl.textContent = `Remaining: ${resources} / ${maxResources}`;
      this.allocRemainingEl.dataset.low = resources < FIREWALL_CONFIG.deployCost ? 'true' : 'false';
    }

    if (this.increaseBtnEl) {
      this.increaseBtnEl.disabled = !canEditAllocation;
      if (selectedFirewall) {
        this.increaseBtnEl.textContent = selectedFirewall.canUpgrade()
          ? `+ Upgrade (${FIREWALL_CONFIG.upgradeCost})`
          : 'Max Level (3/3)';
      } else {
        this.increaseBtnEl.textContent = `+ Allocate (${FIREWALL_CONFIG.deployCost})`;
      }
    }

    if (this.decreaseBtnEl) {
      this.decreaseBtnEl.disabled = !canEditAllocation;
      if (!selectedFirewall) {
        this.decreaseBtnEl.textContent = '- Decrease';
      } else if (selectedFirewall.level > 1) {
        this.decreaseBtnEl.textContent = `- Decrease (+${FIREWALL_CONFIG.upgradeCost})`;
      } else {
        this.decreaseBtnEl.textContent = `- Remove (+${selectedFirewall.investedUnits})`;
      }
    }

    this._defaultFeedbackMessage = awaitingWaveLaunch
      ? 'Prep Phase: Allocate and redistribute firewalls calmly, then click Launch Wave.'
      : DEFAULT_ALLOC_FEEDBACK;

    if (this.allocFeedbackEl && this._feedbackTimerId === null) {
      this.allocFeedbackEl.textContent = this._defaultFeedbackMessage;
      this.allocFeedbackEl.dataset.tone = 'muted';
    }
  }

  /**
   * Render state-specific interactive overlay or hide overlay during active play.
   * @param {string} state
   * @param {{ level?: number, score?: number, levelScore?: number, scoreBreakdown?: Array<object> }} [scoreSummary]
   */
  renderOverlay(state, scoreSummary = {}) {
    if (!this.overlayEl) return;

    const breakdownKey = Array.isArray(scoreSummary.scoreBreakdown)
      ? scoreSummary.scoreBreakdown.map((r) => `${r.levelId}:${r.score}:${r.completed ? 1 : 0}`).join(',')
      : '';
    const menuKey =
      state === GAME_STATES.MENU && Array.isArray(scoreSummary.progressionSummaries)
        ? scoreSummary.progressionSummaries
            .map((p) => `${p.id}:${p.unlocked ? 1 : 0}:${p.completed ? 1 : 0}:${p.bestScore}`)
            .join(',')
        : '';
    const stats = scoreSummary.campaignStats || {};
    const signature = [
      state,
      scoreSummary.awaitingLevelIntro ? 1 : 0,
      scoreSummary.level ?? '',
      scoreSummary.score ?? 0,
      scoreSummary.levelScore ?? 0,
      scoreSummary.gameOverReason ?? '',
      scoreSummary.unlockedMaxLevel ?? 1,
      stats.persistentCompletedCount ?? '',
      stats.campaignCompletions ?? '',
      stats.bestRank ?? '',
      stats.nodesSurvived ?? '',
      menuKey,
      breakdownKey,
    ].join('|');

    if (signature === this._lastOverlaySignature) {
      return;
    }
    this._lastOverlaySignature = signature;

    // Level selection & progression hub in MENU state
    if (
      state === GAME_STATES.MENU &&
      Array.isArray(scoreSummary.progressionSummaries) &&
      scoreSummary.progressionSummaries.length > 0
    ) {
      const summaries = scoreSummary.progressionSummaries;
      const unlockedCount = summaries.filter((item) => item.unlocked).length;
      const completedCount = summaries.filter((item) => item.completed).length;

      // Dedicated Final Victory Completion Screen after Level 3
    if (state === GAME_STATES.VICTORY) {
      const stats = scoreSummary.campaignStats || {};
      const rating = stats.rating || {
        rank: 'B',
        title: 'SYSTEM DEFENDER',
        description: 'All campaign threat waves contained.',
        tone: 'cyan',
      };

      const card = document.createElement('div');
      card.className = 'overlay-card';
      card.dataset.state = GAME_STATES.VICTORY;

      const kicker = document.createElement('span');
      kicker.className = 'victory-kicker';
      kicker.textContent = 'OPERATION COMPLETE // ALL SECTORS SECURED';

      const heading = document.createElement('h2');
      heading.textContent = template.heading;

      const message = document.createElement('p');
      message.textContent = template.message;

      const ratingBanner = document.createElement('div');
      ratingBanner.className = 'victory-rating-banner';
      ratingBanner.dataset.tone = rating.tone || 'cyan';

      const rankBadge = document.createElement('div');
      rankBadge.className = 'victory-rank-badge';
      rankBadge.textContent = rating.rank;

      const ratingText = document.createElement('div');
      ratingText.className = 'victory-rating-text';
      const ratingTitle = document.createElement('strong');
      ratingTitle.textContent = `RATING ${rating.rank} · ${rating.title}`;
      const ratingDesc = document.createElement('span');
      ratingDesc.textContent = rating.description;
      ratingText.append(ratingTitle, ratingDesc);
      ratingBanner.append(rankBadge, ratingText);

      const grid = document.createElement('div');
      grid.className = 'victory-stats-grid';

      const addStatTile = (label, value) => {
        const tile = document.createElement('div');
        tile.className = 'victory-stat-tile';
        const lbl = document.createElement('span');
        lbl.textContent = label;
        const val = document.createElement('strong');
        val.textContent = String(value);
        tile.append(lbl, val);
        grid.appendChild(tile);
      };

      addStatTile(
        'Total Campaign Score',
        `${scoreSummary.score ?? 0} pts (Best: ${stats.bestCampaignScore ?? scoreSummary.score ?? 0})`
      );
      addStatTile('Total Completion Time', formatTime(scoreSummary.timerSeconds ?? 0));
      addStatTile(
        'Levels Completed',
        `${stats.persistentCompletedCount ?? 3} / ${stats.totalLevels ?? 3}`
      );
      addStatTile(
        'Network Node Survival',
        `${stats.nodesSurvived ?? 0} / ${stats.nodesTotal ?? 0} (${stats.nodeSurvivalPercent ?? 100}%)`
      );
      addStatTile(
        'Critical Nodes Intact',
        `${stats.criticalSurvived ?? 0} / ${stats.criticalTotal ?? 0}`
      );
      addStatTile(
        'Threats Neutralized / Integrity',
        `${stats.threatsNeutralized ?? 0} blocked · ${stats.averageIntegrity ?? 100}%`
      );

      card.append(kicker, heading, message, ratingBanner, grid);

      if (Array.isArray(scoreSummary.scoreBreakdown) && scoreSummary.scoreBreakdown.length > 0) {
        const sectorsBox = document.createElement('div');
        sectorsBox.className = 'overlay-score-summary';
        const sectorsRow = document.createElement('div');
        sectorsRow.className = 'score-sectors';
        for (const item of scoreSummary.scoreBreakdown) {
          const chip = document.createElement('span');
          chip.textContent = `Level ${item.levelId}: ${item.score} pts`;
          sectorsRow.appendChild(chip);
        }
        sectorsBox.appendChild(sectorsRow);
        card.appendChild(sectorsBox);
      }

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
      card.appendChild(actions);
      this.overlayEl.replaceChildren(card);
      return;
    }

    const card = document.createElement('div');
      card.className = 'overlay-card';
      card.dataset.state = GAME_STATES.MENU;

      const heading = document.createElement('h2');
      heading.textContent = 'CYBER DEFENSE';

      const subtitle = document.createElement('p');
      subtitle.textContent =
        'Select an operational sector to deploy firewall defenses. Complete each level to unlock the next tier.';

      const summaryBar = document.createElement('div');
      summaryBar.className = 'progression-summary-bar';

      const unlockedPill = document.createElement('span');
      unlockedPill.textContent = `Unlocked: ${unlockedCount} / ${summaries.length}`;
      const completedPill = document.createElement('span');
      completedPill.textContent = `Completed: ${completedCount} / ${summaries.length}`;
      const scorePill = document.createElement('span');
      scorePill.textContent = `Campaign Score: ${scoreSummary.score ?? 0}`;
      summaryBar.append(unlockedPill, completedPill, scorePill);

      if (scoreSummary.campaignStats && scoreSummary.campaignStats.campaignCompletions > 0) {
        const achPill = document.createElement('span');
        achPill.textContent = `Clears: ${scoreSummary.campaignStats.campaignCompletions} · Best Rank: ${scoreSummary.campaignStats.bestRank}`;
        summaryBar.appendChild(achPill);
      }

      const grid = document.createElement('div');
      grid.className = 'level-select-grid';

      for (const item of summaries) {
        const levelBtn = document.createElement('button');
        levelBtn.type = 'button';
        levelBtn.className = 'level-card';
        levelBtn.dataset.action = 'ui:selectLevel';
        levelBtn.dataset.levelIndex = String(item.index);
        levelBtn.dataset.unlocked = item.unlocked ? 'true' : 'false';
        levelBtn.dataset.completed = item.completed ? 'true' : 'false';
        if (!item.unlocked) {
          levelBtn.setAttribute('aria-disabled', 'true');
        }

        const header = document.createElement('div');
        header.className = 'level-card-header';

        const sectorEl = document.createElement('span');
        sectorEl.className = 'level-card-sector';
        sectorEl.textContent = `LEVEL ${item.id}`;

        const diffEl = document.createElement('span');
        diffEl.className = 'level-difficulty-badge';
        diffEl.dataset.difficulty = item.difficulty.toLowerCase();
        diffEl.textContent = item.difficulty;

        header.append(sectorEl, diffEl);

        const titleEl = document.createElement('div');
        titleEl.className = 'level-card-title';
        titleEl.textContent = item.name;

        const descEl = document.createElement('p');
        descEl.className = 'level-card-desc';
        descEl.textContent = item.unlocked
          ? item.description
          : `Locked — complete Level ${item.id - 1} to unlock this sector.`;

        const footer = document.createElement('div');
        footer.className = 'level-card-footer';

        const statusEl = document.createElement('span');
        statusEl.className = 'level-status-pill';
        if (item.completed) {
          statusEl.dataset.status = 'completed';
          statusEl.textContent = '✓ COMPLETED';
        } else if (item.unlocked) {
          statusEl.dataset.status = 'unlocked';
          statusEl.textContent = 'UNLOCKED';
        } else {
          statusEl.dataset.status = 'locked';
          statusEl.textContent = 'LOCKED';
        }

        const metaRight = document.createElement('span');
        metaRight.textContent =
          item.bestScore > 0
            ? `Best: ${item.bestScore}`
            : item.unlocked
              ? item.timeLimitSeconds
                ? `Timer: ${item.timeLimitSeconds}s`
                : 'No Timer'
              : `Req: L${item.id - 1}`;

        footer.append(statusEl, metaRight);
        levelBtn.append(header, titleEl, descEl, footer);
        grid.appendChild(levelBtn);
      }

      const actions = document.createElement('div');
      actions.className = 'overlay-actions';

      const frontierIndex = Math.max(0, Math.min(summaries.length - 1, (scoreSummary.unlockedMaxLevel ?? 1) - 1));
      const playBtn = document.createElement('button');
      playBtn.type = 'button';
      playBtn.className = 'btn';
      playBtn.dataset.action = 'ui:selectLevel';
      playBtn.dataset.levelIndex = String(frontierIndex);
      playBtn.textContent =
        frontierIndex > 0 ? `Play Level ${frontierIndex + 1}` : 'Start Level 1';

      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'btn btn-secondary';
      resetBtn.dataset.action = 'ui:resetProgression';
      resetBtn.textContent = 'Reset Progress';
      resetBtn.disabled = unlockedCount <= 1 && completedCount === 0;

      actions.append(playBtn, resetBtn);
      card.append(heading, subtitle, summaryBar, grid, actions);
      this.overlayEl.replaceChildren(card);
      return;
    }

    // Show interactive Level Introduction modal before active level play begins
    if (state === GAME_STATES.PLAYING && scoreSummary.awaitingLevelIntro && scoreSummary.levelIntro) {
      const { levelIntro, introMeta } = scoreSummary;
      const card = document.createElement('div');
      card.className = 'overlay-card';
      card.dataset.state = 'LEVEL_INTRO';

      const heading = document.createElement('h2');
      heading.textContent =
        levelIntro.heading || `LEVEL ${scoreSummary.level}: ${(scoreSummary.levelName || '').toUpperCase()}`;
      card.appendChild(heading);

      if (Array.isArray(introMeta) && introMeta.length > 0) {
        const chips = document.createElement('div');
        chips.className = 'intro-meta-chips';
        for (const text of introMeta) {
          const chip = document.createElement('span');
          chip.className = 'intro-chip';
          chip.textContent = text;
          chips.appendChild(chip);
        }
        card.appendChild(chips);
      }

      if (levelIntro.objective) {
        const objectiveBox = document.createElement('div');
        objectiveBox.className = 'intro-objective';
        objectiveBox.textContent = `Objective: ${levelIntro.objective}`;
        card.appendChild(objectiveBox);
      }

      if (Array.isArray(levelIntro.highlights) && levelIntro.highlights.length > 0) {
        const list = document.createElement('ul');
        list.className = 'intro-highlights';
        for (const line of levelIntro.highlights) {
          const item = document.createElement('li');
          item.textContent = line;
          list.appendChild(item);
        }
        card.appendChild(list);
      }

      const actions = document.createElement('div');
      actions.className = 'overlay-actions';

      const startBtn = document.createElement('button');
      startBtn.type = 'button';
      startBtn.className = 'btn';
      startBtn.dataset.action = 'ui:startLevel';
      startBtn.textContent = 'Start Level';

      const menuBtn = document.createElement('button');
      menuBtn.type = 'button';
      menuBtn.className = 'btn btn-secondary';
      menuBtn.dataset.action = 'ui:menu';
      menuBtn.textContent = 'Main Menu';

      actions.append(startBtn, menuBtn);
      card.appendChild(actions);
      this.overlayEl.replaceChildren(card);
      return;
    }

    const template = STATE_OVERLAY_COPY[state];
    if (!template) {
      if (this.overlayEl.childElementCount > 0) {
        this.overlayEl.replaceChildren();
      }
      return;
    }

    // Dedicated Final Victory Completion Screen after Level 3
    if (state === GAME_STATES.VICTORY) {
      const stats = scoreSummary.campaignStats || {};
      const rating = stats.rating || {
        rank: 'B',
        title: 'SYSTEM DEFENDER',
        description: 'All campaign threat waves contained.',
        tone: 'cyan',
      };

      const card = document.createElement('div');
      card.className = 'overlay-card';
      card.dataset.state = GAME_STATES.VICTORY;

      const kicker = document.createElement('span');
      kicker.className = 'victory-kicker';
      kicker.textContent = 'OPERATION COMPLETE // ALL SECTORS SECURED';

      const heading = document.createElement('h2');
      heading.textContent = template.heading;

      const message = document.createElement('p');
      message.textContent = template.message;

      const ratingBanner = document.createElement('div');
      ratingBanner.className = 'victory-rating-banner';
      ratingBanner.dataset.tone = rating.tone || 'cyan';

      const rankBadge = document.createElement('div');
      rankBadge.className = 'victory-rank-badge';
      rankBadge.textContent = rating.rank;

      const ratingText = document.createElement('div');
      ratingText.className = 'victory-rating-text';
      const ratingTitle = document.createElement('strong');
      ratingTitle.textContent = `RATING ${rating.rank} · ${rating.title}`;
      const ratingDesc = document.createElement('span');
      ratingDesc.textContent = rating.description;
      ratingText.append(ratingTitle, ratingDesc);
      ratingBanner.append(rankBadge, ratingText);

      const grid = document.createElement('div');
      grid.className = 'victory-stats-grid';

      const addStatTile = (label, value) => {
        const tile = document.createElement('div');
        tile.className = 'victory-stat-tile';
        const lbl = document.createElement('span');
        lbl.textContent = label;
        const val = document.createElement('strong');
        val.textContent = String(value);
        tile.append(lbl, val);
        grid.appendChild(tile);
      };

      addStatTile(
        'Total Campaign Score',
        `${scoreSummary.score ?? 0} pts (Best: ${stats.bestCampaignScore ?? scoreSummary.score ?? 0})`
      );
      addStatTile('Total Completion Time', formatTime(scoreSummary.timerSeconds ?? 0));
      addStatTile(
        'Levels Completed',
        `${stats.persistentCompletedCount ?? 3} / ${stats.totalLevels ?? 3}`
      );
      addStatTile(
        'Network Node Survival',
        `${stats.nodesSurvived ?? 0} / ${stats.nodesTotal ?? 0} (${stats.nodeSurvivalPercent ?? 100}%)`
      );
      addStatTile(
        'Critical Nodes Intact',
        `${stats.criticalSurvived ?? 0} / ${stats.criticalTotal ?? 0}`
      );
      addStatTile(
        'Threats Neutralized / Integrity',
        `${stats.threatsNeutralized ?? 0} blocked · ${stats.averageIntegrity ?? 100}%`
      );

      card.append(kicker, heading, message, ratingBanner, grid);

      if (Array.isArray(scoreSummary.scoreBreakdown) && scoreSummary.scoreBreakdown.length > 0) {
        const sectorsBox = document.createElement('div');
        sectorsBox.className = 'overlay-score-summary';
        const sectorsRow = document.createElement('div');
        sectorsRow.className = 'score-sectors';
        for (const item of scoreSummary.scoreBreakdown) {
          const chip = document.createElement('span');
          chip.textContent = `Level ${item.levelId}: ${item.score} pts`;
          sectorsRow.appendChild(chip);
        }
        sectorsBox.appendChild(sectorsRow);
        card.appendChild(sectorsBox);
      }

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
      card.appendChild(actions);
      this.overlayEl.replaceChildren(card);
      return;
    }

    const card = document.createElement('div');
    card.className = 'overlay-card';
    card.dataset.state = state;

    const heading = document.createElement('h2');
    heading.textContent = template.heading;

    const message = document.createElement('p');
    if (state === GAME_STATES.GAME_OVER && scoreSummary.gameOverReason === 'timer_expired') {
      message.textContent = 'Containment timer expired before all cyber threats were neutralized.';
    } else if (
      state === GAME_STATES.GAME_OVER &&
      scoreSummary.gameOverReason === 'critical_nodes_destroyed'
    ) {
      message.textContent = 'All critical network nodes were destroyed. Restart to defend again.';
    } else if (state === GAME_STATES.LEVEL_COMPLETE && scoreSummary.level === 1) {
      message.textContent =
        'Level 1: Network Training complete! You successfully defended Core-Vault against all Basic Threats. Press Continue to advance.';
    } else if (state === GAME_STATES.LEVEL_COMPLETE && scoreSummary.level) {
      message.textContent = `Sector ${scoreSummary.level} cleared with critical nodes intact. Continue to the next sector.`;
    } else {
      message.textContent = template.message;
    }

    card.append(heading, message);

    const showBreakdown =
      state === GAME_STATES.LEVEL_COMPLETE ||
      state === GAME_STATES.VICTORY ||
      state === GAME_STATES.GAME_OVER;

    if (showBreakdown && Array.isArray(scoreSummary.scoreBreakdown) && scoreSummary.scoreBreakdown.length > 0) {
      const summaryBox = document.createElement('div');
      summaryBox.className = 'overlay-score-summary';

      const activeRecord =
        scoreSummary.scoreBreakdown.find((item) => item.levelId === scoreSummary.level) ||
        scoreSummary.scoreBreakdown[0];

      const addRow = (label, value, { isTotal = false, tone = '' } = {}) => {
        const row = document.createElement('div');
        row.className = isTotal ? 'score-row score-total' : 'score-row';
        if (tone) row.dataset.tone = tone;

        const nameEl = document.createElement('span');
        nameEl.textContent = label;
        const valEl = document.createElement('strong');
        valEl.textContent = String(value);

        row.append(nameEl, valEl);
        summaryBox.appendChild(row);
      };

      if (activeRecord) {
        addRow('Threats Prevented', `+${activeRecord.attackPreventedPoints}`);
        addRow('Nodes Defended', `+${activeRecord.nodeDefensePoints}`);
        if (activeRecord.completed) {
          addRow('Node Health Bonus', `+${activeRecord.nodeHealthBonus}`);
          addRow('Sector Clear Bonus', `+${activeRecord.levelCompletionBonus}`);
          addRow('Unused Firewall Bonus', `+${activeRecord.unusedResourceBonus}`);
        }
        if (activeRecord.penalties > 0) {
          addRow('Breach / Loss Penalties', `-${activeRecord.penalties}`, { tone: 'danger' });
        }
        addRow(`Sector ${activeRecord.levelId} Score`, activeRecord.score);
      }

      const sectorsRow = document.createElement('div');
      sectorsRow.className = 'score-sectors';
      for (const item of scoreSummary.scoreBreakdown) {
        const chip = document.createElement('span');
        chip.textContent = `S${item.levelId}: ${item.score}`;
        sectorsRow.appendChild(chip);
      }
      summaryBox.appendChild(sectorsRow);

      addRow('Total Score', scoreSummary.score ?? 0, { isTotal: true });
      card.appendChild(summaryBox);
    }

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

    card.appendChild(actions);
    this.overlayEl.replaceChildren(card);
  }

  /**
   * Temporarily display allocation confirmation or invalid-action feedback in the panel.
   * @param {string} message
   * @param {'danger' | 'cyan'} [tone='danger']
   * @param {number} [durationMs=1800]
   */
  showActionFeedback(message, tone = 'danger', durationMs = 1800) {
    if (!this.allocFeedbackEl) return;

    if (this._feedbackTimerId !== null) {
      clearTimeout(this._feedbackTimerId);
    }

    this.allocFeedbackEl.textContent = message;
    this.allocFeedbackEl.dataset.tone = tone;

    this._feedbackTimerId = setTimeout(() => {
      this._feedbackTimerId = null;
      if (this.allocFeedbackEl) {
        this.allocFeedbackEl.textContent = this._defaultFeedbackMessage;
        this.allocFeedbackEl.dataset.tone = 'muted';
      }
    }, durationMs);
  }

  /**
   * Clear any active feedback banner timer and restore default prompt.
   */
  clearFeedback() {
    if (this._feedbackTimerId !== null) {
      clearTimeout(this._feedbackTimerId);
      this._feedbackTimerId = null;
    }
    if (this.allocFeedbackEl) {
      this.allocFeedbackEl.textContent = this._defaultFeedbackMessage;
      this.allocFeedbackEl.dataset.tone = 'muted';
    }
  }

  /**
   * Clean up delegated DOM listeners and pending feedback timers.
   */
  destroy() {
    this.clearFeedback();
    this._lastOverlaySignature = '';
    if (this._abortController) {
      this._abortController.abort();
      this._abortController = null;
    }
  }
}
